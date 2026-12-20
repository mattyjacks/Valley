# Lane C - GiveGigs Biggest Adds (Dec 20, 2026)

Local batch only. **NO deploy, NO escrow, NO push, NO spend.**
Matt batch go required before anything here ships. Escrow explicitly
excluded per Matt Dec 20 (maybe only when GiveGigs is much bigger).

Lane C bundles three already-built Dec 20 prototypes, re-verified
2026-12-20 ~17:33 ET, plus the integration wiring plan that joins
them to Simple Mode / Valley Commander / Valley Forever + public API.

## Components (reused, not copied)

| # | Component | Source (canonical) | What |
| --- | --- | --- | --- |
| 1 | Animated backgrounds v2 | `~/workspace/valley-animated-backgrounds-dec20/v2/` (+ v1 lane-b API, lane-c generation) | 30 Tier 0 HTML/CSS/JS scenes (15 upgraded + 15 new), voice-reactive, 1fps floor, picker + voice/text + API switching, parameterized generation |
| 2 | ArtCraft headless + lane | `~/workspace/artcraft-headless-dec20/` + `~/workspace/artcraft-givegigs-dec20/` | Headless job API (sidecar + Rust fork patch), GiveGigs public API surface, Commander/Forever smart chip, BYO vault keys, Micro Money reserve/settle/refund |
| 3 | Ubuntu build farm | `~/workspace/ubuntu-build-farm-dec20/` (lanes a-d) | Samsung/Valley Forever machine builds instead of cloud: web (Next/Vite/Astro/static), Unity/Unreal plans, queue/sandbox/governor/webhook, video render + AI jobs |

No source was duplicated into this lane; this folder is the
manifest + wiring + verification layer so the batch integrator
wires one plan instead of three READMEs. See `MANIFEST.json`.

## Verified test counts (re-run this session)

| Suite | Command | Result |
| --- | --- | --- |
| Backgrounds v2 | `cd valley-animated-backgrounds-dec20/v2 && npm test` | **39/39 pass** |
| Backgrounds v2 validator | `npm run validate` (strict warnings) | **PASS 16/16 checks, 30 scenes, 0 warnings** |
| Backgrounds v1 lane-b (API/chips) | `node --test lane-b/tests/lane-b.test.js` | **12/12 pass** |
| Backgrounds v1 lane-c (generation) | `node --test lane-c/tests/lane-c.test.mjs` | **25/25 pass** |
| ArtCraft headless + GiveGigs API | `node --test tests/headless.test.mjs tests/givegigs-api.test.mjs` | **8/8 pass** |
| ArtCraft GiveGigs lane | `node tests/artcraft-lane.test.mjs` | **16/16 pass** |
| Build farm lane-a web | `npm test` in `lane-a-web/` | **29/29 pass** |
| Build farm lane-b games | `python3 -m unittest discover -s lane-b-games/tests` | **23/23 pass** |
| Build farm lane-c queue | pytest-style fns run directly (no pytest in VM) | **6/6 pass** |
| Build farm lane-d media/AI | pytest-style fns run directly | **8/8 pass** |
| **Total** | | **166/166 + validator 16/16** |

Re-run everything: `./verify.sh` in this folder (read-only, no
network, no installs; exits non-zero on any failure).

Perf note (backgrounds, from v2 bench): gradients/frame halved
7.73 -> 3.75, quality scaling cuts ops to 17% at 1fps floor
(219 vs 1310), particle cap 260, DPR cap 1.5, offscreen/hidden
pause, reduced-motion static frame. Full tables in v2 README.

## Files in this lane

- `README.md` - this file
- `INTEGRATION-WIRING.md` - Simple/Commander/Forever + API wiring
  plan: surfaces, smart chips, Valley tools, API routes/scopes,
  auth/quota/Micro Money, build-farm job flow, sequencing
- `MANIFEST.json` - machine-readable component/test/gate registry
- `verify.sh` - re-runs all suites above

## Gates (nothing live until all cleared)

1. **Matt batch go** for deploy (batch rule Dec 20: line up all
   changes, deploy once). No escrow in this batch, ever.
2. Backgrounds: real-browser visual QA desktop/mobile,
   casual/business outfit, flash/contrast/battery measured;
   DB preference store + generation ledger/moderation wired
   (v1 lanes b/c are prototypes).
3. ArtCraft: Rust patch NOT compiled (no cargo in VM; build gate
   in `artcraft-headless-dec20/patch/APPLY.md` step 7); pin
   upstream commit + LICENSE/NOTICE review, rebrand (trademark
   not licensed), strip not-covered assets, never use restricted
   backend; real provider wiring (fal_client first); no credits
   purchase without Matt.
4. Build farm: no installs on Samsung yet; measure host (RAM/
   disk/Ubuntu/SSD - governor numbers are placeholders); sandbox
   isolation live before building with production secrets;
   Unity/Unreal licensing legal review before selling capacity;
   Vercel prebuilt flow unverified live; webhook TLS/tunnel choice.
5. Shared: authoritative Micro Money ledger (reserve/settle/
   refund hooks exist in all three; ledger itself still owed);
   verified-email API keys only for Commander/Forever extension
   (purely local Forever exempt); quota ladder 5/10/15/20 cents
   per 5 hours unchanged by this lane.
