#!/usr/bin/env python3
"""Generate icon.png (512) + backend/valley-net.jpg placeholder if missing.
Repo snapshot pushes are UTF-8 only, so CI regenerates binary art.
Local real art is never overwritten."""
import struct, zlib
from pathlib import Path
root = Path(__file__).resolve().parent.parent
def png(path, size=512):
    rows = b""
    for y in range(size):
        row = b"\x00"
        for x in range(size):
            r = int(20 + 200 * x / size); g = int(10 + 60 * y / size)
            b = int(80 + 160 * (1 - y / size))
            # white V
            vx = abs(x - size/2)
            if y > size*0.25 and abs(vx - (y - size*0.25) * 0.55) < 26:
                r, g, b = 255, 255, 255
            row += bytes((r, g, b))
        rows += row
    def chunk(t, d):
        c = t + d
        return struct.pack(">I", len(d)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)
    data = (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))
    path.write_bytes(data)
if not (root / "icon.png").exists():
    png(root / "icon.png"); print("generated icon.png")
jpg = root / "backend" / "valley-net.jpg"
if not jpg.exists():
    try:
        from PIL import Image, ImageDraw
        im = Image.new("RGB", (1024, 576))
        d = ImageDraw.Draw(im)
        for y in range(576):
            d.line([(0, y), (1024, y)], fill=(int(30+120*y/576), 10, int(120+100*(1-y/576))))
        d.text((512, 288), "Valley Net", fill=(255, 255, 255), anchor="mm")
        im.save(jpg, quality=88); print("generated valley-net.jpg placeholder")
    except Exception as e:
        print("valley-net.jpg placeholder skipped:", e)
