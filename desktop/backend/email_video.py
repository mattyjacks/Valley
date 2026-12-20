#!/usr/bin/env python3
"""Personalized talking-mouth email video, 100% local (Dec 19, 2026 v2).

Matt's rules:
- Fresh personalized video per person per NON-COLD email. Cold first
  emails: absolutely NO attachments ever - this module refuses cold.
- Valley TALKING, but only the mouth/jaw region moves; the rest of the
  frame is one still image (no full-frame animation weight).
- HARD CAP 1,000,000 bytes per video, enforced by bitrate budget +
  re-encode ladder + final assert. Resolution adapts to duration:
  720p normally, 540p / 480p when a long message would starve 720p.
- Local image model only (ComfyUI SDXL Turbo on matt-pc), Kokoro GPU
  Heart voice only, MuseTalk 1.5 mouth repaint on a face crop only,
  feathered patch composited back onto the still, burned captions,
  GiveGigs advertisement end card.

How the size stays tiny: background is a single still (x264 skip
blocks), only a small mouth patch changes at 12 fps, audio is 48k
mono AAC. A 15-20 s video lands far under the cap at 720p; the budget
encoder spends up to the cap only when duration demands it.

Fallback: if face detection or MuseTalk fails, ships the v1 still
video (2 fps) under the same cap and reports mouth_sync honestly.

CLI:
  email_video.py --name "Laica" --text "Hi Laica, ..." \
      --topic "resume help" --out out.mp4 [--res auto|720|540|480]
"""
from __future__ import annotations
import argparse, hashlib, json, os, re, subprocess, sys, time
import urllib.request, urllib.parse
from pathlib import Path

COMFY = os.environ.get("COMFY_URL", "http://127.0.0.1:8188").rstrip("/")
KOKORO = os.environ.get("KOKORO_URL", "http://127.0.0.1:8778").rstrip("/")
CKPT = os.environ.get("VALLEY_IMAGE_CKPT", "sd_xl_turbo_1.0_fp16.safetensors")
MUSETALK_DIR = Path(os.environ.get("MUSETALK_DIR", r"C:\AI\MuseTalk"))
MUSETALK_PYTHON = Path(os.environ.get(
    "MUSETALK_PYTHON", str(MUSETALK_DIR / ".venv/Scripts/python.exe")))
CAP_BYTES = 1_000_000          # Matt: max one megabyte each, hard cap
FPS = 12                       # mouth motion fps; background is still
AUDIO_KBPS = 48
TIERS = [(1280, 720), (960, 540), (854, 480)]
END_TAGLINE = "GiveGigs dot com. Free relationships. Paid computation."
END_CARD_LINES = ["GiveGigs", "Free relationships. Paid computation.",
                  "givegigs.com", "Valley Net from MattyJacks"]
VALLEY_LOOK = ("photorealistic head and shoulders portrait of Valley, a "
               "confident young woman AI concierge with long blonde hair "
               "and bright red irises, wearing a white blazer and black "
               "gaming headset, face large and centered, front-facing, "
               "looking at camera, mouth closed in a gentle smile, "
               "modern office, soft cinematic light, sharp focus, "
               "16:9 composition with headroom")
NEGATIVE = ("text, words, letters, typography, logo, watermark, sign, "
            "poster, blurry, deformed, extra fingers, low quality, "
            "open mouth, profile view, multiple people")


def personalized_prompt(name: str, topic: str, context: str = "") -> str:
    scene = re.sub(r"[^A-Za-z0-9 ,.'-]", "", topic or "helping a client succeed")[:160]
    ctx = re.sub(r"[^A-Za-z0-9 ,.'-]", "", context or "")[:120]
    return (f"{VALLEY_LOOK}, scene themed around {scene}"
            + (f", {ctx}" if ctx else "")
            + ", one person only, no text anywhere in the image")


def seed_for(name: str, text: str) -> int:
    return int(hashlib.sha256(f"{name}|{text}|{time.time()}".encode()).hexdigest()[:12], 16)


def comfy_image(prompt: str, seed: int, out_png: Path, timeout=600) -> dict:
    wf = {
        "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["4", 1]}},
        "7": {"class_type": "CLIPTextEncode", "inputs": {"text": NEGATIVE, "clip": ["4", 1]}},
        "5": {"class_type": "EmptyLatentImage",
              "inputs": {"width": 1024, "height": 576, "batch_size": 1}},
        "3": {"class_type": "KSampler", "inputs": {
            "seed": seed, "steps": 4, "cfg": 1.0, "sampler_name": "euler",
            "scheduler": "normal", "denoise": 1.0, "model": ["4", 0],
            "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["5", 0]}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
        "9": {"class_type": "SaveImage",
              "inputs": {"filename_prefix": "valley-email", "images": ["8", 0]}},
    }
    t0 = time.time()
    req = urllib.request.Request(COMFY + "/prompt",
        data=json.dumps({"prompt": wf}).encode(),
        headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        pid = json.loads(r.read())["prompt_id"]
    while time.time() - t0 < timeout:
        with urllib.request.urlopen(f"{COMFY}/history/{pid}", timeout=30) as r:
            hist = json.loads(r.read())
        if pid in hist:
            outs = hist[pid].get("outputs", {}).get("9", {}).get("images", [])
            if outs:
                im = outs[0]
                q = urllib.parse.urlencode({"filename": im["filename"],
                    "subfolder": im.get("subfolder", ""), "type": im.get("type", "output")})
                with urllib.request.urlopen(f"{COMFY}/view?{q}", timeout=60) as r:
                    out_png.write_bytes(r.read())
                return {"prompt_id": pid, "seconds": round(time.time() - t0, 1),
                        "bytes": out_png.stat().st_size, "model": CKPT, "seed": seed}
            status = hist[pid].get("status", {})
            if status.get("status_str") == "error":
                raise RuntimeError(f"ComfyUI error: {json.dumps(status)[:500]}")
        time.sleep(1)
    raise TimeoutError("ComfyUI image generation timed out")


def kokoro_wav(text: str, out_wav: Path) -> dict:
    """Local Kokoro GPU Heart only. PC: direct 8778. VM: fast_tts proxy."""
    t0 = time.time()
    try:
        req = urllib.request.Request(KOKORO + "/tts",
            data=json.dumps({"text": text}).encode(),
            headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        if len(data) < 1000:
            raise RuntimeError("kokoro returned too little audio")
        out_wav.write_bytes(data)
        return {"route": "kokoro-gpu-heart-local", "ms": round((time.time()-t0)*1000)}
    except Exception:
        for cand in [Path.home() / "workspace/kokoro-speed-dec19",
                     Path(__file__).resolve().parent]:
            if (cand / "fast_tts.py").exists():
                sys.path.insert(0, str(cand))
                import fast_tts
                mp3 = str(out_wav) + ".mp3"
                info = fast_tts.make_mp3(text, mp3)
                subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", mp3,
                                str(out_wav)], check=True)
                return {"route": info.get("route", "kokoro-gpu-heart"),
                        "ms": round((time.time()-t0)*1000)}
        raise


def probe_duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
        "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def caption_chunks(text: str, duration: float):
    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
    chunks = []
    for s in sents:
        words, cur = s.split(), ""
        for w in words:
            if len(cur) + len(w) + 1 > 64 and cur:
                chunks.append(cur); cur = w
            else:
                cur = (cur + " " + w).strip()
        if cur: chunks.append(cur)
    total = sum(len(c) for c in chunks) or 1
    t, timed = 0.0, []
    for c in chunks:
        d = duration * len(c) / total
        timed.append((t, min(t + d, duration), c)); t += d
    return timed


def ass_time(s: float) -> str:
    return f"{int(s//3600)}:{int(s%3600//60):02d}:{s%60:05.2f}"


def write_ass(path: Path, name: str, text: str, duration: float,
              width: int = 1280, height: int = 720):
    k = height / 720.0
    lines = ["[Script Info]", "ScriptType: v4.00+",
             f"PlayResX: {width}", f"PlayResY: {height}",
             "", "[V4+ Styles]",
             "Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV",
             f"Style: Cap,DejaVu Sans,{int(40*k)},&H00FFFFFF,&H00000000,&H90000000,-1,1,3,1,2,{int(60*k)},{int(60*k)},{int(36*k)}",
             f"Style: Name,DejaVu Sans,{int(34*k)},&H00FFFFFF,&H00000000,&H90000000,-1,1,3,1,7,{int(36*k)},{int(36*k)},{int(30*k)}",
             "", "[Events]",
             "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
             f"Dialogue: 0,{ass_time(0)},{ass_time(min(4.0, duration))},Name,,0,0,0,,"
             f"For {name} - Valley Net from MattyJacks"]
    for a, b, c in caption_chunks(text, duration):
        lines.append(f"Dialogue: 0,{ass_time(a)},{ass_time(b)},Cap,,0,0,0,,"
                     + c.replace("{", "(").replace("}", ")"))
    path.write_text("\n".join(lines), encoding="utf-8")


def font_file() -> str:
    for f in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
              "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf"]:
        if Path(f).exists():
            return f.replace(":", "\\:")
    return ""


# ---- mouth patch: face crop -> MuseTalk -> feathered composite ----

def mouth_geometry(image: Path, work: Path) -> dict:
    """Run mouth_patch.py under the MuseTalk venv (cv2 available)."""
    helper = Path(__file__).resolve().parent / "mouth_patch.py"
    if not MUSETALK_PYTHON.is_file():
        raise RuntimeError("MuseTalk venv python not found (mouth sync "
                           "runs on matt-pc)")
    r = subprocess.run([str(MUSETALK_PYTHON), str(helper),
                        "--image", str(image), "--work", str(work)],
                       capture_output=True, text=True, timeout=180,
                       env={**os.environ, "PYTHONUTF8": "1"})
    if r.returncode != 0:
        raise RuntimeError(f"mouth_patch failed: {(r.stderr or r.stdout)[-400:]}")
    return json.loads((work / "geometry.json").read_text(encoding="utf-8"))


def musetalk_crop(crop_png: Path, voice: Path, duration: float,
                  work: Path) -> tuple[Path, dict]:
    """MuseTalk repaint on the 512 face crop only, 12 fps."""
    t0 = time.time()
    still = work / "crop-still.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-loop", "1",
                    "-framerate", str(FPS), "-t", f"{duration:.2f}",
                    "-i", str(crop_png), "-vf", "format=yuv420p",
                    "-r", str(FPS), "-c:v", "libx264", "-crf", "16",
                    str(still)], check=True)
    mt = work / "musetalk"; mt.mkdir(exist_ok=True)
    cfg = mt / "inference.yaml"
    cfg.write_text("task_0:\n"
                   f'  video_path: "{str(still.resolve()).replace(chr(92), "/")}"\n'
                   f'  audio_path: "{str(voice.resolve()).replace(chr(92), "/")}"\n'
                   "  bbox_shift: 0\n", encoding="utf-8")
    cmd = [str(MUSETALK_PYTHON), "-m", "scripts.inference",
           "--inference_config", str(cfg), "--result_dir", str(mt),
           "--unet_model_path", "models/musetalkV15/unet.pth",
           "--unet_config", "models/musetalkV15/musetalk.json",
           "--version", "v15", "--fps", str(FPS),
           "--ffmpeg_path", os.environ.get(
               "FFMPEG_PATH", r"C:\ProgramData\chocolatey\bin"),
           "--use_float16"]
    proc = subprocess.run(cmd, cwd=str(MUSETALK_DIR), capture_output=True,
                          text=True, errors="replace", timeout=1800,
                          env={**os.environ, "PYTHONUTF8": "1",
                               "PYTHONIOENCODING": "utf-8"})
    (mt / "musetalk.log").write_text(
        (proc.stdout or "") + "\n" + (proc.stderr or ""), encoding="utf-8")
    outs = sorted(mt.rglob("*.mp4"), key=lambda p: p.stat().st_mtime,
                  reverse=True)
    outs = [p for p in outs if "temp_" not in p.name]
    # MuseTalk GPU runs can kill the Kokoro server (VRAM contention);
    # restart it so the next email still has local voice.
    try:
        subprocess.run(["schtasks", "/run", "/tn", "KokoroTTS"],
                       capture_output=True, timeout=30)
    except Exception:
        pass
    if proc.returncode != 0 or not outs:
        tail = ((proc.stderr or proc.stdout or "")[-500:]).strip()
        raise RuntimeError(f"MuseTalk failed (exit {proc.returncode}). {tail}")
    return outs[0], {"musetalk_s": round(time.time() - t0, 1),
                     "fps": FPS, "crop": "512x512 face crop only"}


def pick_tier(total_s: float, cap: int, res: str) -> tuple[int, int, int]:
    """Return (width, height, video_kbps budget). Adaptive by duration:
    long message -> fewer pixels, same 1 MB, better quality per byte."""
    audio_bytes = AUDIO_KBPS * 1000 / 8 * total_s
    budget = max(cap - audio_bytes - 8192, 60_000)
    kbps = int(budget * 8 / total_s / 1000)
    if res != "auto":
        h = int(res)
        w = {720: 1280, 540: 960, 480: 854}[h]
        return w, h, kbps
    # Measured Dec 19, 2026 (compare_res.py): still background makes
    # 720p nearly free - it beat 540p/480p on PSNR at every budget
    # down to 83 kbps video (~60 s message). 540p only edges ahead at
    # ~33 kbps (~100 s). So stay 720p far longer than normal video.
    if kbps >= 60:
        return 1280, 720, kbps
    if kbps >= 35:
        return 960, 540, kbps
    return 854, 480, kbps


def compose(image: Path, voice: Path, tagline: Path, name: str, text: str,
            out_mp4: Path, work: Path, patch: Path | None = None,
            geo: dict | None = None, res: str = "auto",
            cap: int = CAP_BYTES) -> dict:
    """Still background + optional animated mouth patch + captions +
    GiveGigs end card, budget-encoded under the hard cap."""
    dur = probe_duration(voice)
    tdur = probe_duration(tagline)
    total = dur + tdur + 0.4
    width, height, kbps = pick_tier(total, cap, res)
    attempts = []
    for attempt in range(5):
        ass = work / f"captions-{height}.ass"
        write_ass(ass, name, text, dur, width, height)
        ass_esc = str(ass).replace("\\", "/").replace(":", "\\:")
        k = height / 720.0
        ff = font_file()
        def dt(txt, size, y, color="white"):
            t = txt.replace(":", "\\:").replace("'", "")
            return (f"drawtext=fontfile='{ff}':text='{t}':"
                    f"fontsize={int(size*k)}:fontcolor={color}:"
                    f"x=(w-text_w)/2:y={int(y*k)}")
        end_v = (f"color=c=0x0B1F4A:s={width}x{height}:r={FPS}:"
                 f"d={tdur + 0.4:.2f},"
                 + dt("GiveGigs", 110, 190) + ","
                 + dt("Free relationships. Paid computation.", 44, 340) + ","
                 + dt("givegigs.com", 54, 430, "0x7FD4FF") + ","
                 + dt("Valley Net from MattyJacks", 34, 540))
        inputs = ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.2f}",
                  "-i", str(work / "canvas.png" if patch else image)]
        if patch and geo:
            pc, pp = geo["patch_canvas"], geo["patch_crop512"]
            inputs += ["-i", str(patch),
                       "-loop", "1", "-framerate", str(FPS),
                       "-t", f"{dur:.2f}", "-i", str(work / "mask.png")]
            main = (f"[0:v]fps={FPS},format=yuv420p[bg];"
                    f"[1:v]crop={pp['w']}:{pp['h']}:{pp['x']}:{pp['y']},"
                    f"scale={pc['w']}:{pc['h']}:flags=lanczos,fps={FPS},"
                    f"format=yuva420p[p];"
                    f"[2:v]scale={pc['w']}:{pc['h']},format=gray[m];"
                    f"[p][m]alphamerge[pa];"
                    f"[bg][pa]overlay={pc['x']}:{pc['y']}:shortest=1,"
                    f"scale={width}:{height}:flags=lanczos,"
                    f"ass='{ass_esc}'[main]")
            aud_idx = 3
        else:
            main = (f"[0:v]scale=1280:720:force_original_aspect_ratio=increase"
                    f":flags=lanczos,crop=1280:720,fps={FPS},"
                    f"scale={width}:{height}:flags=lanczos,"
                    f"ass='{ass_esc}'[main]")
            aud_idx = 1
        inputs += ["-i", str(voice), "-i", str(tagline)]
        fc = (f"{main};{end_v}[end];[main][end]concat=n=2:v=1:a=0[v];"
              f"[{aud_idx}:a][{aud_idx+1}:a]concat=n=2:v=0:a=1[a]")
        cmd = ["ffmpeg", "-y", "-v", "error", *inputs,
               "-filter_complex", fc, "-map", "[v]", "-map", "[a]",
               "-c:v", "libx264", "-preset", "slow",
               "-b:v", f"{kbps}k", "-maxrate", f"{kbps}k",
               "-bufsize", f"{kbps*2}k", "-pix_fmt", "yuv420p",
               "-r", str(FPS), "-g", str(FPS * 8), "-keyint_min", str(FPS * 4),
               "-c:a", "aac", "-b:a", f"{AUDIO_KBPS}k", "-ac", "1",
               "-ar", "48000", "-movflags", "+faststart", str(out_mp4)]
        t0 = time.time()
        subprocess.run(cmd, check=True)
        size = out_mp4.stat().st_size
        attempts.append({"attempt": attempt, "width": width, "height": height,
                         "video_kbps": kbps, "bytes": size,
                         "encode_s": round(time.time() - t0, 1)})
        if size <= cap:
            return {"duration_s": round(probe_duration(out_mp4), 2),
                    "voice_s": round(dur, 2), "end_card_s": round(tdur + 0.4, 2),
                    "bytes": size, "cap_bytes": cap, "under_cap": True,
                    "width": width, "height": height, "fps": FPS,
                    "video_kbps_budget": kbps, "audio_kbps": AUDIO_KBPS,
                    "encode_attempts": attempts}
        # Over cap: shrink bitrate proportionally, then drop a tier.
        kbps = max(int(kbps * (cap / size) * 0.96), 40)
        if attempt >= 2:
            idx = TIERS.index((width, height))
            if idx < len(TIERS) - 1:
                width, height = TIERS[idx + 1]
    raise RuntimeError(f"could not fit under {cap} bytes: {attempts}")


def make(name: str, text: str, topic: str = "", context: str = "",
         out_mp4: str = "valley-email-video.mp4", cold: bool = False,
         image: str = "", seed: int = 0, res: str = "auto",
         cap: int = CAP_BYTES, mouth: bool = True) -> dict:
    if cold:
        raise ValueError("COLD email: no attachments ever. Do not generate or attach video.")
    if not name.strip() or not text.strip():
        raise ValueError("name and text required for personalized video")
    t_start = time.time()
    out = Path(out_mp4).resolve(); out.parent.mkdir(parents=True, exist_ok=True)
    work = out.parent / (out.stem + "-work"); work.mkdir(exist_ok=True)
    prompt = personalized_prompt(name, topic, context)
    img = Path(image) if image else work / "still.png"
    img_info = {"route": "supplied-image"} if image else \
        comfy_image(prompt, seed or seed_for(name, text), img)
    voice = work / "voice.wav"; v_info = kokoro_wav(text, voice)
    tag = work / "tagline.wav"; kokoro_wav(END_TAGLINE, tag)
    dur = probe_duration(voice)

    patch, geo, mouth_info = None, None, {"mouth_sync": "still-only"}
    if mouth:
        try:
            geo = mouth_geometry(img, work)
            patch, mt_info = musetalk_crop(work / "crop.png", voice, dur, work)
            mouth_info = {"mouth_sync": "musetalk-1.5-mouth-patch-only",
                          "face_detected": geo["detected"],
                          "face": geo["face"], "patch_canvas": geo["patch_canvas"],
                          **mt_info}
        except Exception as e:
            patch, geo = None, None
            mouth_info = {"mouth_sync": "fallback-still",
                          "reason": str(e)[:300]}
    info = compose(img, voice, tag, name, text, out, work,
                   patch=patch, geo=geo, res=res, cap=cap)
    assert info["bytes"] <= cap, "hard cap violated"
    info.update({"file": str(out), "name": name, "prompt": prompt,
                 "image": img_info, "voice": v_info, "cold": False,
                 "total_s": round(time.time() - t_start, 1),
                 "spelling": "model prompted no-text; all on-screen words "
                             "ffmpeg-rendered exact strings, name verbatim",
                 **mouth_info})
    (work / "result.json").write_text(json.dumps(info, indent=2), encoding="utf-8")
    return info


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--text", required=True)
    ap.add_argument("--topic", default="")
    ap.add_argument("--context", default="")
    ap.add_argument("--out", default="valley-email-video.mp4")
    ap.add_argument("--image", default="")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--res", default="auto", choices=["auto", "720", "540", "480"])
    ap.add_argument("--cap", type=int, default=CAP_BYTES)
    ap.add_argument("--no-mouth", action="store_true")
    ap.add_argument("--cold", action="store_true",
                    help="refused: cold emails never carry attachments")
    ap.add_argument("--payload-b64", default="",
                    help="base64 JSON {name,text,topic,context}; overrides flags")
    a = ap.parse_args()
    if a.payload_b64:
        import base64 as _b64
        d = json.loads(_b64.b64decode(a.payload_b64))
        a.name, a.text = d["name"], d["text"]
        a.topic, a.context = d.get("topic", ""), d.get("context", "")
    print(json.dumps(make(a.name, a.text, a.topic, a.context, a.out,
                          cold=a.cold, image=a.image, seed=a.seed,
                          res=a.res, cap=a.cap, mouth=not a.no_mouth),
                     indent=2))
