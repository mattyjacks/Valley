#!/usr/bin/env python3
"""Mouth-patch geometry helper for Valley email videos (Dec 19, 2026).

Runs under the MuseTalk venv python on matt-pc (cv2 + numpy available):
  C:\\AI\\MuseTalk\\.venv\\Scripts\\python.exe mouth_patch.py \
      --image still.png --work workdir

Matt's rule: Valley talking, but ONLY the mouth/jaw region moves; the
rest of the frame stays a still image, and the file stays <= 1 MB.
This helper:
  1. Scales/crops the still to the exact 1280x720 canvas the composer
     uses (scale-to-cover + center crop) -> canvas.png
  2. Detects the face (OpenCV Haar, largest near-center face).
  3. Writes crop.png: square face crop (side = 2.2x face width)
     resized to 512x512 - this is what MuseTalk repaints.
  4. Writes mask.png: feathered alpha for the mouth/jaw patch, so the
     animated patch blends into the still with no visible seam.
  5. Writes geometry.json: face box, crop rect, patch rect in canvas
     coords and in 512-crop coords.

If no face is found it falls back to a centered-face heuristic and
says so (detected=false); the composer still works, MuseTalk does its
own detection inside the crop.
"""
from __future__ import annotations
import argparse, json
from pathlib import Path

import cv2
import numpy as np

W, H, CROP = 1280, 720, 512


def cover_canvas(img):
    h, w = img.shape[:2]
    scale = max(W / w, H / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LANCZOS4)
    x0, y0 = (nw - W) // 2, (nh - H) // 2
    return resized[y0:y0 + H, x0:x0 + W]


def detect_face(canvas):
    gray = cv2.cvtColor(canvas, cv2.COLOR_BGR2GRAY)
    gray = cv2.equalizeHist(gray)
    best = None
    for name in ("haarcascade_frontalface_default.xml",
                 "haarcascade_frontalface_alt2.xml"):
        path = cv2.data.haarcascades + name
        clf = cv2.CascadeClassifier(path)
        if clf.empty():
            continue
        for sf, mn in ((1.08, 5), (1.05, 4), (1.1, 3)):
            faces = clf.detectMultiScale(gray, sf, mn,
                                         minSize=(90, 90))
            for (x, y, w, h) in faces:
                cx, cy = x + w / 2, y + h / 2
                # Prefer large faces near frame center-upper area.
                dist = abs(cx - W / 2) / W + abs(cy - H * 0.42) / H
                score = w * (1.15 - dist)
                if best is None or score > best[0]:
                    best = (score, int(x), int(y), int(w), int(h))
            if best:
                break
        if best:
            break
    if best:
        _, x, y, w, h = best
        return x, y, w, h, True
    # Heuristic fallback: prompt asks for large centered front face.
    w = int(W * 0.30); h = int(w * 1.15)
    return (W - w) // 2, int(H * 0.16), w, h, False


def even(v):
    v = int(round(v))
    return v - (v % 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", required=True)
    ap.add_argument("--work", required=True)
    a = ap.parse_args()
    work = Path(a.work); work.mkdir(parents=True, exist_ok=True)
    img = cv2.imread(a.image)
    if img is None:
        raise SystemExit(f"cannot read image {a.image}")
    canvas = cover_canvas(img)
    cv2.imwrite(str(work / "canvas.png"), canvas)

    fx, fy, fw, fh, detected = detect_face(canvas)

    # Square crop around face for MuseTalk (512x512).
    side = int(min(max(fw * 2.2, 320), W, H * 1.0)) if fw * 2.2 <= H \
        else int(H)
    side = max(side, 256)
    cx, cy = fx + fw / 2, fy + fh / 2
    x0 = int(min(max(cx - side / 2, 0), W - side))
    y0 = int(min(max(cy - side * 0.46, 0), H - side))
    crop = canvas[y0:y0 + side, x0:x0 + side]
    crop512 = cv2.resize(crop, (CROP, CROP), interpolation=cv2.INTER_LANCZOS4)
    cv2.imwrite(str(work / "crop.png"), crop512)

    # Mouth/jaw patch in canvas coords: lower face, chin included.
    px = even(fx + fw * 0.06); pw = even(fw * 0.88)
    py = even(fy + fh * 0.50); ph = even(fh * 0.62)
    px = max(0, min(px, W - pw)); py = max(0, min(py, H - ph))

    # Same patch in 512-crop coords (what to cut from MuseTalk output).
    s = CROP / side
    cpx, cpy = even((px - x0) * s), even((py - y0) * s)
    cpw, cph = even(pw * s), even(ph * s)
    cpx = max(0, min(cpx, CROP - cpw)); cpy = max(0, min(cpy, CROP - cph))

    # Feathered mask at patch canvas size: filled ellipse, blurred edge.
    mask = np.zeros((ph, pw), np.uint8)
    cv2.ellipse(mask, (pw // 2, ph // 2),
                (int(pw * 0.50), int(ph * 0.50)), 0, 0, 360, 255, -1)
    k = max(15, (min(pw, ph) // 6) | 1)
    mask = cv2.GaussianBlur(mask, (k, k), 0)
    cv2.imwrite(str(work / "mask.png"), mask)

    geo = {"detected": detected,
           "face": {"x": fx, "y": fy, "w": fw, "h": fh},
           "crop_rect_canvas": {"x": x0, "y": y0, "side": side},
           "patch_canvas": {"x": px, "y": py, "w": pw, "h": ph},
           "patch_crop512": {"x": cpx, "y": cpy, "w": cpw, "h": cph},
           "canvas": {"w": W, "h": H}}
    (work / "geometry.json").write_text(json.dumps(geo, indent=2))
    print(json.dumps(geo))


if __name__ == "__main__":
    main()
