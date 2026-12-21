#!/usr/bin/env python3
"""Put the ACTUAL Valley Forever logo on the generated Dec 20 art.

Actual logo (found Dec 20, 2026): pink/blue neon hexagon Valley portrait,
1024x1024 transparent WebP, from Google Drive User Data / Images, QC'd
Dec 18, 2026 in ~/workspace/valley-forever-logo-drive-qc-dec18/.
Replaces the invented red rounded-square white-V mark used in the first
boot-aesthetics frames. Idempotent-ish: badges are pasted at fixed spots;
re-running pastes the same badge over itself.
"""
from PIL import Image
import os, hashlib

WS = os.path.expanduser('~/workspace')
LOGO = f'{WS}/valley-actual-logo-dec20/assets/valley-forever-logo.webp'

def badge(path, cx, cy, h):
    im = Image.open(path).convert('RGBA')
    v = Image.open(LOGO).convert('RGBA'); v = v.crop(v.getbbox())
    w = int(v.width * h / v.height); v = v.resize((w, h))
    im.paste(v, (cx - w // 2, cy - h // 2), v)
    im.convert('RGB').save(path)
    return path

done = []
# Installer screens: logo badge top-right corner
screens = f'{WS}/valley-installer-beautiful-dec20/screens'
for fn in sorted(os.listdir(screens)):
    if fn.endswith('.png'):
        done.append(badge(f'{screens}/{fn}', 1300, 62, 104))
# Outfit chooser: logo top-right (Business Valley already in white suit)
done.append(badge(f'{WS}/valley-outfit-choice-dec20/choose-your-valley.png', 1288, 78, 132))
# Desktop backgrounds: small logo bottom-left, clear of left icon column top
bgs = f'{WS}/valley-desktop-backgrounds-dec20'
for fn in sorted(os.listdir(bgs)):
    if fn.endswith('.png'):
        done.append(badge(f'{bgs}/{fn}', 72, 696, 112))

def sheet(paths, out, cols=2):
    ims = [Image.open(p) for p in paths]
    tw, th = ims[0].width // 2, ims[0].height // 2
    rows = (len(ims) + cols - 1) // cols
    s = Image.new('RGB', (tw * cols, th * rows), (4, 9, 21))
    for i, im in enumerate(ims):
        s.paste(im.resize((tw, th)), ((i % cols) * tw, (i // cols) * th))
    s.save(out, quality=88); return out

done.append(sheet([f'{screens}/{fn}' for fn in sorted(os.listdir(screens)) if fn.endswith('.png')],
                  f'{WS}/valley-installer-beautiful-dec20/contact-sheet.jpg'))
done.append(sheet([f'{bgs}/{fn}' for fn in sorted(os.listdir(bgs)) if fn.endswith('.png')],
                  f'{bgs}/contact-sheet.jpg'))
print('logo sha256', hashlib.sha256(open(LOGO, 'rb').read()).hexdigest())
for p in done: print('updated', p)
print('total', len(done))
