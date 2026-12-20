# Valley Mannequin + Puppet Pack — QC Report

> [!WARNING]
> **Status: Partial Pack — Paused on Platform Image Quota (`HTTP 429 RESOURCE_EXHAUSTED`)**
> Both Track B master plate generation calls hit `"You have exhausted your capacity on this model. Your quota will reset after 3h14m34s"` immediately. No quota workarounds or fake composites were used. Every delivered asset below is genuine Valley art verified programmatically and visually at 200% zoom, and the complete copy-ready retry queue is saved in `manifest.json#resume_queue`.

## Deliverable Counts vs Targets

| Metric | Target | Delivered | Status |
| --- | --- | --- | --- |
| Track A blank mannequin bases | 20 (+5 bonus attempts) | **1** (`pose-061-business-pointing-viewer.webp`) | Partial — 19 + 5 queued |
| Face layer library | >= 36 | **23** | Partial — 20 queued |
| Track B puppet parts | >= 70 | **0** (96-part blueprint in `babylon-scene.json`) | Queued (needs master plates) |
| Babylon.js scene spec | 1 | **1** (`babylon-scene.json`, 7 live nodes + 96 planned) | **PASS** |
| Babylon.js live proof | 1 | **1** (`babylon-proof/index.html`, **60 fps / 6 draw calls**) | **PASS** |
| QC sheets | 5+ | **7** WebP sheets/proofs | **PASS** |
| Zips (`testzip()` verified) | 3 | **3** | **PASS** |

## Track A Blank-Face Flatness Audit

| Pose ID | Bytes | Q | Corners Alpha | `core_px` | `mean_rgb` | `std_rgb` (<=1.0) | `max_dev` (<=3.0) | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `pose-061-business-pointing-viewer` | `41676` (40.7 KB) | `92` | `[0, 0, 0, 0]` | `5641` | `[243.0, 212.0, 192.99]` | `[0.084, 0.042, 0.13]` | `2.0` | **PASS** |

- **Compression finding**: Lossy WebP at q=74 produced YUV 4:2:0 ringing (`max_dev=3.99`) at the face perimeter; stepping to `q=92` kept the file at **40.7 KB** (under the 45 KB target and 60 KB hard cap) while dropping `max_dev` to **2.0** and `std_rgb` below **0.13**.
- **Visual 200% zoom**: Zero feature ghosts, zero chin dimple/mouth specks, blonde hair fringe and black headset mic boom crisp and untouched, white buckle collar present.
- **Why legacy casual poses were NOT padded into Track A**: `valley-pose-001/006/008/010/011` cut at the cropped tank hem and lack the bare midriff + red belly heart + white shorts waistband specified for Track A casual uniform framing.

## Face Library Breakdown (`23` layers, `20.6 KB` total)

| Kind | Delivered | Queued | Layers |
| --- | --- | --- | --- |
| `eyes` | 8 | 4 | `open`, `half-lid`, `wink-left`, `wink-right` (mirror), `blink` (derived from `pose-012`), `sclera-open`, `iris-left`, `iris-right` |
| `brows` | 4 | 1 | `neutral`, `soft`, `raised`, `focused` |
| `nose` | 1 | 1 | `neutral` |
| `mouth_viseme` | 4 | 5 | `rest`, `slight`, `ah`, `ee` |
| `mouth_expression` | 3 | 5 | `grin`, `soft-smile`, `smirk` |
| `extra` (optional) | 3 | 4 | `blush-left`, `blush-right`, `eye-shine` |

- **Size check**: Largest single layer is `1754 B` (cap `8,192 B`); library total is `21,078 B` (`20.6 KB`, cap `204,800 B`).
- **Closed-eye coverage**: `eyes-blink`, `eyes-wink-left`, and `eyes-wink-right` include opaque `skin_rgb` feathered lid covers so layering them **over** `eyes-open` yields **0% red iris peeking** (verified visually at 200% zoom and live in Babylon.js).
- **Shared anchor & roll**: All layers stored upright (`0°`) centered on canonical anchors (`eyes [251,122]`, `brows [251,100..105]`, `nose [251,148]`, `mouth [251,165]`). On tilted `pose-061`, Valley rotates the face group by `-head_roll_deg` (`-9.09°`) with zero per-layer nudging.
- **Known honest limits**:
  - `eyes-open` / `eyes-wink-*` retain a subtle inner-eyelid shadow contour from `frontal.webp`'s lighting.
  - Multi-base face QC across 3+ blank bases awaits post-quota Track A bases 2–20 (only 1 blank base delivered so far).

## Babylon.js Live Proof Verification

- **Scene spec**: `babylon-scene.json` (`7` live nodes, `6` draw calls, `62.8 KB` live textures, `96`-part canonical Track B blueprint with rendering groups 0–6, joint limits, and underlap specs).
- **Measured live browser result** (`http://127.0.0.1:8792/babylon-proof/index.html`):
  - Babylon.js CDN (`https://cdn.babylonjs.com/babylon.js`): HTTP `200`
  - All 24 WebP textures: HTTP `200`
  - Console errors: **`0`**
  - Failed network requests: **`0`**
  - Measured FPS: **`60 fps`** at **`6 draw calls`** (budget `<= 90` draw calls)
- **Two real bugs caught and fixed by live screenshot QC**:
  1. Left-handed camera placed at `z=+50` mirrored Valley horizontally; fixed to `z=-50` (un-mirrored: pointing hand viewer-left, mic boom viewer-right).
  2. Binding `opacityTexture` alongside RGBA `diffuseTexture` squared alpha and darkened the image; removed `opacityTexture`, added `emissiveColor=White`, `diffuseColor=Black`, `toneMappingEnabled=false` — brightness now matches 2D QC composites identically.
- **Proof screenshots saved**:
  - `qc/babylon-proof-live.webp` (live animated mode with `60 fps | 6 draw calls` HUD)
  - `qc/babylon-proof-blink.webp` (`t=2.05s`, clean closed blink, zero red iris peeking)
  - `qc/babylon-proof-talk.webp` (`t=4.2s`, clean open-mouth talking viseme + blush)

## QC Sheets & Archives

- `qc/qc-blank-sheet.webp`
- `qc/qc-composite-sheet.webp`
- `qc/qc-face-library-sheet.webp`
- `qc/qc-landmark-sheet.webp`
- `qc/babylon-proof-live.webp`, `qc/babylon-proof-blink.webp`, `qc/babylon-proof-talk.webp`
- `pose-pack-mannequin.zip` (`73,816 B`, `testzip=ok`)
- `pose-pack-puppet.zip` (`37,297 B`, `testzip=ok`)
- `pose-pack-mannequin-puppet.zip` (`79,168 B`, `testzip=ok`)

## Resume Plan (After ~3h14m Quota Reset)

Follow `manifest.json#resume_queue` in priority order:
1. **Priority 1**: Track B Casual Master Plate, Business Master Plate, Hand Poses L/R Sheet (unlocks full 96-part puppet segmentation, reassembly proof, and 4-pose articulation proof).
2. **Priority 2**: Remaining 20 face layers (10 eyes/brows/nose/extras + 10 mouth visemes/expressions, reaching 43 total layers >= 36 quota).
3. **Priority 3**: Remaining 19 Track A blank mannequin bases (reaching 20/20).
4. **Priority 4**: Blocked-5 bonus attempts (`pose-006`, `pose-011`, `pose-008`, `pose-010`, `pose-012`).
