# Valley Babylon-Photoreal Pack — QC Report

> [!WARNING]
> **Status: Partial Pack — Paused on Platform Image Quota (`HTTP 429 RESOURCE_EXHAUSTED`)**
> Live probe `expr-neutral` returned `"You have exhausted your capacity on this model. Your quota will reset after 2h53m24s."` Zero fakes, zero sprite-sheet substitutes for Track A expressions. Complete Tier 1–4 retry prompts live in `manifest.json#resume_queue`.

## Reference Audit (Drive + Repo)
- Downloaded Google Drive zip (`16lQj_t04n5Ll_sjTpDlvUhq3NS5sVp9T`, 102 entries / 97 images, 4,056,210 B).
- Opened `26` files (full list in `manifest.json#references.files_opened`).
- **Key findings**: `canonical/valley-business-canonical.webp` is missing the white buckle collar (Section 3 overrides — mandatory in both outfits); `poses/valley_vast5_013` and `valley_vast5_126` show an older off-model style (do not anchor to them).

## Tier-by-Tier Counts (Honest)

| Tier | Deliverable | Target | Delivered | Notes |
| --- | --- | --- | --- | --- |
| Tier 1 | Track A whole-pose expressions + head plates | 20 (+20 crops) | **0** | All 20 queued with exact photoreal prompts |
| Tier 1 | Track B Babylon puppet parts | >= 70 | **0** | Full **97-node** bone blueprint in `babylon-scene.json` |
| Tier 2 | Track D core poses | 20 | **1** | `pose-061` (`25.1 KB`, `4/9` visemes + `2/2` eyelids) |
| Tier 2 | Blocked-five retries | 5 | **0** | Queued with exact prompts |
| Tier 3 | Track C blank mannequin bases | 20 | **1** | `pose-061` (`40.7 KB`, `std=[0.084,0.042,0.130]`, `max_dev=2.0`) |
| Tier 3 | Interim face layers (`face/`) | >= 36 | **23** | `20.6 KB` total; repo-extracted interim layers |
| Tier 4 | Backgrounds (stretch) | 30 | **2** | `bg-fantasy-001`, `bg-scifi-001` (opaque 512x512 WebP) |
| Tier 4 | Expansion poses (stretch) | 60–100 | **0** | Queued post-Tier 1–3 |

## Overlay & Pairing QC Notes
- **`pose-061` overlays** (`poses/overlays/`): all 6 cropped overlays (`rest`, `slight`, `ah`, `ee`, `half`, `blink`) are **`826 B`–`1,664 B`** (strictly `<= 2 KB`). Fixed premultiplied-alpha dark rim by blending seamless locally sampled skin RGB with feathered `"L"` alpha masks. Honest note: `eyelid-half` is a stylized interim hooded upper-lid overlay pending native post-quota generation; `5/9` visemes (`mbp`, `fv`, `eh`, `oh`, `oo`) remain queued.
- **Background pairing** (`qc/qc-background-pair-sheet.webp`): `pose-061` composited cleanly over both `bg-fantasy-001` and `bg-scifi-001` with zero color spill or halo.
- **Face library lesson respected**: The 23 interim `face/*.webp` layers serve Babylon/puppet rig testing ONLY; Track A whole-pose plates remain the shipping expression system.

## Babylon.js Bone Rig Spec & Proof
- **Scene spec**: `babylon-scene.json` (`10` live nodes: `root -> hips -> torso -> neck -> head-base + 5 swappable face nodes`; `97`-node Track B blueprint; joint limits `±150° / ±145° / ±70° / 0..100°`; explicit ghost-arm rule; left-handed ortho camera `z=-50`; `sRGB`, `anisotropy=4`, `unlit=true`, no duplicate `opacityTexture`).
- **Proof page**: `babylon-proof/index.html` (`proof_run=True`, `fps=60`, `live_draw_calls=6 <= 90`).
- **Screenshots**: qc/babylon-proof-live.webp, qc/babylon-proof-blink.webp, qc/babylon-proof-talk.webp.

## Zips (`testzip()` OK, Zero PNGs, `audit-rejects/` Excluded)
- `pose-pack-expressions.zip`: `10,243 B` (1 entries) — honest 0/20 quota-paused shell
- `pose-pack-puppet.zip`: `39,871 B` (25 entries)
- `pose-pack-library.zip`: `121,495 B` (10 entries)
- `pose-pack-complete.zip`: `192,986 B` (35 entries)
