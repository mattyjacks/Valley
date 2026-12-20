# Valley Mannequin + Puppet Asset Pack — STATUS

## Checkpoint 4 — Terminal (Quota-Paused Partial Delivery) (2026-12-20 00:51 EST)
- **Pass counts (honest, zero fakes)**:
  - Track A (blank mannequin bases): `1 / 20` (+ `0` bonus) — `pose-061-business-pointing-viewer.webp` (`40.7 KB`, `std_rgb=[0.084, 0.042, 0.13]`, `max_dev=2.0`, PASS)
  - Face layer library: `23 / 36+` (`20.6 KB` total, max `1754 B` — well under `8 KB` / `200 KB` caps)
    - Eyes: `8` (open, half-lid, wink-left, wink-right, blink, sclera-open, iris-left, iris-right)
    - Brows: `4` (neutral, soft, raised, focused)
    - Nose: `1` (neutral)
    - Mouth visemes: `4` (rest, slight, ah, ee)
    - Expression mouths: `3` (grin, soft-smile, smirk)
    - Extras (optional): `3` (blush-left, blush-right, eye-shine)
  - Track B (articulated puppet parts): `0 / 70+` (96-part blueprint written to `babylon-scene.json`; awaiting post-quota master plates)
  - Babylon.js live proof: **PASS** — `60 fps | 6 draw calls | 0 console errors`, all 24 WebP textures loaded HTTP 200, un-mirrored camera (`z=-50`) and corrected alpha verified visually.
- **Zips built & `testzip()` OK**:
  - `pose-pack-mannequin.zip` (`72.1 KB`, 25 files)
  - `pose-pack-puppet.zip` (`36.4 KB`, 25 files)
  - `pose-pack-mannequin-puppet.zip` (`77.3 KB`, 26 files)
- **Blockers**: `image-generator` returned `HTTP 429 RESOURCE_EXHAUSTED` (resets after `3h14m34s`). Full copy-ready prompts saved in `manifest.json#resume_queue`.
- **Valley should validate now**:
  - Face rig anchoring + `head_roll_deg` rotation against `pose-061-business-pointing-viewer.webp` + all 23 `face/*.webp` layers.
  - Babylon.js runtime loader against `babylon-scene.json` (7 live nodes + 96-part Track B blueprint) and `babylon-proof/index.html`.
- **Next node in graph**: Resume generation after ~3h14m quota reset from `manifest.json#resume_queue`.
- **Push status**: `held - nothing committed or pushed`.

## Checkpoint 3 / Babylon Checkpoint — Live Babylon.js Rig Proof Verified (2026-12-20 00:50 EST)
- `babylon-scene.json` + zero-build `babylon-proof/index.html` served locally and verified in headless browser (`60 fps`, `6 draw calls`, `0 console errors`).
- Caught and fixed two real rendering bugs during visual QC: left-handed camera mirroring (`z=+50` -> `z=-50`) and double-alpha darkening (removed duplicate `opacityTexture` on RGBA WebP).

## Faces Checkpoint — 23 Extracted Face Layers Passed QC (2026-12-20 00:47 EST)
- Extracted 23 genuine Valley layers from repo art (`frontal.webp` + `pose-001/006/008/009/010/012/061`), aligned to canonical upright anchors, `20.6 KB` total.
- Fixed premultiplied-alpha blush ring, brow forehead shadows, nose-bridge sliver, focused brow slivers, and added real circular iris sub-layers + eye catchlights.

## Checkpoint 2 — First Blank Mannequin Base Passed (2026-12-20 00:46 EST)
- `track-a-bases/pose-061-business-pointing-viewer.webp`: `41676 B` (q=92), `std_rgb=[0.084, 0.042, 0.13]`, `max_dev=2.0`, 200% zoom clean.

## Checkpoint 1 — Identity & Framing Measured (2026-12-20 00:42 EST)
- Measured legacy references (`valley-pose-001`, `valley-pose-061`, `frontal.webp`), created deliverable tree and pure Python + Pillow utilities.
