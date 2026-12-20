# Valley QuickTalk & Valley Forever Asset Library — QC Report

> [!WARNING]
> **Status: Partial Library — Paused on Platform Image Quota (`HTTP 429 RESOURCE_EXHAUSTED`)**
> Generation hit the `image-generator` model's hard capacity limit mid-Batch 1 (`"You have exhausted your capacity on this model. Your quota will reset after 4h57m-4h58m"`). No quota workarounds or identity compromises were used. Every asset already generated has been processed to exact `512x512` WebP, verified programmatically, visually inspected on both dark and magenta contact sheets, and cataloged in `manifest.json` with a full resume queue.

## Summary Counts

| Metric | Target | Actual | Notes |
| --- | --- | --- | --- |
| Total candidates generated | 90–130+ | **15** | 13 poses + 2 backgrounds |
| **QC-pass poses** | 60 min / 100 ideal | **8** | 7 casual + 1 business (white blazer + white choker) |
| **QC-reject poses** (audit folder) | — | **5** | Kept in `poses/reject/`, never loaded by renderer |
| Pose pass rate | Strict bar | **61.5%** | 8 / 13 |
| **QC-pass backgrounds** | 30 (10/10/10) | **2** | 1 fantasy + 1 sci-fi + 0 nature |
| Background pass rate | Strict bar | **100.0%** | 2 / 2 |
| Overall pass rate | — | **66.7%** | 10 / 15 |

### Pass Poses by Emotion
| Emotion | Count | Files |
| --- | --- | --- |
| `joyful` | 5 | `001`, `006`, `009`, `011`, `012` |
| `calm-reassuring` | 1 | `008` |
| `mischievous-smirk` | 1 | `010` |
| `proud` | 1 | `061` (business variant) |

### Pass Poses by Framing
| Framing | Count | Files |
| --- | --- | --- |
| `waist-up` | 6 | `001`, `006`, `008`, `010`, `011`, `061` |
| `bust-close` | 2 | `009`, `012` |
| `full-body` | 0 | Pending quota reset (`041`–`050` + variants) |

### Pass Poses by Outfit
| Outfit | Count | Notes |
| --- | --- | --- |
| `casual` | 7 | White tank + black fishnet + white buckle choker + black headset (`006`, `010`, `011` show minor variance where white tank is worn over fishnet sleeves/yoke instead of fishnet continuing across the full tank) |
| `business` | 1 | White tank + tailored white suit jacket + **white buckle choker retained** + black headset (`061`) |

### Pass Backgrounds by Theme
| Theme | Count | Lower-Third Luminance | Files |
| --- | --- | --- | --- |
| `fantasy` | 1 / 10 | `35.6` / 255 | `bg-fantasy-001-enchanted-forest-clearing.webp` |
| `scifi` | 1 / 10 | `33.8` / 255 | `bg-scifi-001-neon-city-street.webp` |
| `nature` | 0 / 10 | — | Pending quota reset |

## Top Reject Reasons

| Reject Reason | Count | Affected Candidates |
| --- | --- | --- |
| `outfit_fishnet_fade` (mesh fades mid-chest/tank) | 3 | `001-cand1`, `002`, `004` |
| `distorted_hands_4_fingers` / `4_fingers_both_hands` | 2 | `001-cand1`, `002` |
| `near_duplicate` (true duplicate of accepted pose) | 2 | `001-cand2` (vs `001`, pHash=2/dHash=2), `008-cand1` (vs `008`) |
| `freckles` (faint speckles on nose/cheeks) | 1 | `001-cand2` |
| `pinched_hand_tuck` | 1 | `008-cand1` |

## Perceptual Hash & Deduplication Audit

Programmatic `pHash` (DCT 64-bit) and `dHash` (gradient 64-bit) checks ran against all 55 existing poses across the Google Drive reference pack and `desktop/pet/poses/`:
- **True duplicates rejected:** `001-cand2` <-> `001` (`pHash=2, dHash=2`), `008-cand1` <-> `008`.
- **False-positive framing overlaps visually verified distinct:**
  - `012-wave-goodbye-wink-playful.webp` vs `REF:existing-028.webp` (`pHash=18, dHash=8`): `existing-028` is a neutral closed-mouth bust; `012` is a winking, smiling, open-palm goodbye wave.
  - `001` / `008` / `011` pairwise `pHash=6-8, dHash=13-18`: caused by shared centered waist-up torso framing; visually all three have distinct hand gestures (open-palm explaining vs counting three fingers vs open-palm wave) and distinct expressions.
- **No orb, laptop, star, text, logo, or Muse-like compositions** appear in any pass or reject file.

## Technical Format & Alpha Verification

Every deliverable file in `poses/pass/`, `poses/reject/`, and `backgrounds/` passed programmatic checks:
- Format: **WebP only** (zero PNG/JPG intermediates inside `assets/valley-library/`).
- Dimensions: **exactly `512x512` pixels**.
- Poses (`poses/pass/` and `poses/reject/`): 4-channel RGBA, `hasAlpha: true`, **all 4 corners strictly `alpha === 0`**, **`greenSpillPct: 0%`**, `topOpaque: 0` (no cropped heads), `transparentPct` between `42.66%` and `61.34%`.
- Backgrounds (`backgrounds/`): 3-channel opaque RGB, `hasAlpha: false`, caption-safe dark lower thirds (`lum=35.6` and `33.8`).

## Hardest Identity Attributes to Hold

1. **Uniform black fishnet layering over the white tank top:** The generator often faded the mesh out mid-chest (`001-cand1`, `002`, `004`) or placed the white tank *over* the fishnet sleeves/yoke (`006`, `010`, `011`). When resuming, explicitly say *"continuous black fishnet mesh covering arms, shoulders, AND completely overlaying the entire front of the white tank top from neckline to waist hem"*.
2. **Exact 5-finger anatomy on two-handed open gestures:** Single-hand poses passed cleanly, while two-hand open gesturing (`002`) lost a digit on both hands. Generate two-hand poses with 2–3 seeds each.
3. **Zero freckles under blush lighting:** Soft cheek blush occasionally triggered subtle freckle speckles (`001-cand2`). Keep checking nose bridge and upper cheeks at full zoom.
4. **Reference caution:** Legacy `valley-business-canonical.webp` and `desktop/pet/poses/frontal-2.webp` are **missing the white choker**. Do NOT use them as identity anchors — keep using `ref-front-casual.png` + `ref-3q-casual.png` (and the newly generated `valley-pose-061-pointing-viewer-business.webp` as the upgraded business anchor WITH the white buckle choker).

## Repo Asset Convention Mapping

| Purpose | Path | Status |
| --- | --- | --- |
| New QuickTalk & Valley Forever library | `assets/valley-library/` | Created (partial, quota-paused) |
| Pass poses (transparent 512x512 WebP) | `assets/valley-library/poses/pass/` | 8 files |
| Reject poses (audit only) | `assets/valley-library/poses/reject/` | 5 files |
| Backgrounds (opaque 512x512 WebP) | `assets/valley-library/backgrounds/` | 2 files |
| Contact sheets (dark + magenta + bg) | `assets/valley-library/contact-sheets/` | 5 files |
| Machine-readable manifest + resume queue | `assets/valley-library/manifest.json` | Verified 1:1 with disk |
| Legacy desktop pet poses | `desktop/pet/poses/` | **Untouched** (still holds banned orb/laptop/star files) |
| Legacy backend pose manifest | `desktop/backend/poses.json` | **Untouched** |

## Folder & Deliverable Paths

- Pass poses: `assets/valley-library/poses/pass/`
- Reject poses: `assets/valley-library/poses/reject/`
- Backgrounds: `assets/valley-library/backgrounds/`
- Manifest: `assets/valley-library/manifest.json`
- QC Report: `assets/valley-library/QC-REPORT.md`
- Contact sheets:
  - `assets/valley-library/contact-sheets/poses-pass-dark-01.webp`
  - `assets/valley-library/contact-sheets/poses-pass-magenta-01.webp`
  - `assets/valley-library/contact-sheets/poses-reject-dark-01.webp`
  - `assets/valley-library/contact-sheets/poses-reject-magenta-01.webp`
  - `assets/valley-library/contact-sheets/backgrounds.webp`

## Next Step: Wire Into QuickTalk & Resume Full Library

1. **Permanent ban filter in QuickTalk & Valley Forever pose-flow selector:**
   - Load candidate poses exclusively from `assets/valley-library/manifest.json` filtered by `kind === "pose" && qc === "pass"`.
   - Maintain a hard deny-list blocking `present-orb*`, `seated-laptop*`, `hold-star*` (and Drive reference IDs `24, 25, 27, 29, 30, 32, 34, 35, 37, 39, 40, 42, 44, 45, 47, 50, 52`) from ever entering QuickTalk or desktop pet selection.
   - Update `desktop/pet/pet.html` state pools (`talk`, `present`, `happy`, `sit`, `sleep`, `wander`) only once the remaining full-body/sit/idle expressive poses are generated, replacing `present-orb*`, `seated-laptop*`, and `hold-star*` permanently.
2. **Resume generation after ~5h image-generator quota reset:**
   - Follow `resume_queue` in `assets/valley-library/manifest.json`: retry `002` and `004`, generate remaining base poses `003`–`060`, emotion/business variants `062`–`076`, and remaining 28 backgrounds (9 fantasy, 9 sci-fi, 10 nature).
   - Process all new raw outputs using the existing chroma-key/despill/hash/sheet/audit pipeline in scratch tools, re-inspect dark + magenta sheets, update `manifest.json` and `QC-REPORT.md`, and re-run `audit-final.mjs`.
