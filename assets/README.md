# Valley assets

Additive A1 import prepared 2026-12-23 for branch `organize/assets-poses-chair`
on `mattyjacks/Valley`: poses + chair + vape + seated + motion.
Additive only - no existing file is moved, renamed, or deleted by this import.

## Contents (66 asset files, 11,638,599 bytes)

- `assets/poses/casual/` - 24 files, 980,830 bytes
- `assets/poses/business/` - 24 files, 775,204 bytes
- `assets/poses/seated-vape/` - 5 files, 4,567,838 bytes
- `assets/poses/motion/` - 7 files, 1,113,291 bytes
- `assets/chair/` - 5 files, 3,552,096 bytes
- `assets/vape/` - 1 files, 649,340 bytes

Each folder carries a `README.md` and a `manifest.json` (name, source path,
original name, date, sha256, size, dimensions, everyone-safe edition tag,
source priority).

## Rules

- Source priority: ChatGPT-made images outrank Muse-made images of the same
  subject. The 48 poses are Muse-made; chair, vape, seated-vape and motion
  keys are ChatGPT-made.
- Edition tagging: `everyone-safe: false` marks Adults-edition-only assets
  (vape and/or fishnet). Valley Forever for Everyone must never pull them.
  Casual poses, seated-vape and the vape reference are false; business poses,
  motion keys and the chair are true.
- Canonical names only: no `new-` / `set5-` / `set8-` source prefixes.
- Dedupe: set8 poses are not exact-hash duplicates of their set5 namesakes
  (all 12 hashes differ), so both renders are kept, the set8 copies renamed
  `variant-b` (entries 19-24 in casual and business). Nothing was dropped.
- Pre-import filename and text-content scan: clean (details in the local
  staging report, kept outside this repo tree).
