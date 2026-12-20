# Lane C integration wiring - Simple / Commander / Forever + API

Local batch plan only. No deploy, no escrow. One rule throughout:
**Commander = Forever = Simple Mode parity** - same Valley tools,
same smart-chip states, same API; only the transport differs
(session cookie in browser, verified-email API key for
Forever/agents, purely local Forever exempt from keys).

## 1. Surfaces

| Surface | Backgrounds | ArtCraft | Build farm |
| --- | --- | --- | --- |
| Simple Mode (givegigs.com entry, voice chat) | Stage backdrop behind Valley (75/25 split, bottom edge behind deck), 30-scene picker, voice/text switch, outfit toggle unchanged | Smart chip only; chip routes to `/artcraft` explainer or Commander flow, never a silent charge | Status chip only when user has a build running ("Build queued / building / done"); no build UI in Simple |
| Commander (Advanced + `/valley`) | Same stage + picker + per-surface preference (`voice_chat|commander|forever|simple_mode`), generate-background flow with price on chip | Full lane: chip, `/artcraft` page, project record, export-to-gig/shop **drafts** | Build panel: submit repo/project, queue position, logs (secret-scrubbed), artifact download, deploy-plan handoff |
| Valley Forever (desktop/USB, Samsung host) | Same catalog shipped locally (Tier 0, zero-token local parse), local preference store, syncs when API key exists | Same chip; BYO keys in device vault, never synced raw; local ArtCraft detect (user-approved path check) or open-or-download; binary NOT on USB until license/size gate | The farm host itself: queue/governor/sandbox run here; Forever UI shows host health, heartbeat, job state; no-uninstall in-place upgrade must not kill running builds (drain queue first) |

## 2. Smart chips (one chip row, state-driven)

All chips are data (`{id,label,icon,priority,action}`), rendered
identically on Simple/Commander/Forever. Priority order:

1. `bg-verify` / artcraft verify - unverified: "Verify email to
   generate backgrounds / use ArtCraft" (generation spends, so
   verified email required; switching system backgrounds is free
   and needs no verification).
2. Low-quota chip (existing Dec 20 design) - unverified 5c/5h,
   agent-verified 10c/5h: verify email / human-verify / buy
   credits. ArtCraft + background generation estimates must
   respect this chip's state; never offer a job the quota
   cannot reserve.
3. `bg-calm` "Calmer background", `bg-static` "Stop the motion"
   (reduced-motion / 1fps), background picker entry.
4. `bg-generate` "Generate a background - est. N mM" (price on
   chip, parameterized spec only, moderation + ledger).
5. ArtCraft chip states: verify email -> connect BYO vault key
   -> low quota (Tier 0 / earn credits) -> "Open in ArtCraft -
   est. N mM".
6. Build chip (only with active/recent build): queued position /
   building % / artifact ready / failed (scrubbed reason).

## 3. Valley tools (voice/text, all surfaces)

- Backgrounds: `valley.background.list|set|next|random|generate`
  plus local zero-token parser ("change background to jellyfish",
  "background at 1 fps", next/random/pause). Chat falls through
  when no command matches (tested).
- ArtCraft: `artcraft.create_image|create_video|create_3d_scene|
  edit_variant|export_asset` (tool defs in headless sidecar
  `givegigs-api.mjs`). Valley states estimate in mM + USD and
  gets explicit go before any reserve.
- Build farm (new tool names, to implement in batch):
  `valley.build.submit|status|cancel|artifact` mapping onto
  lane-c queue job ids; Valley reports queue position and
  governor pressure honestly, proposes cloud fallback, never
  silently spends (Vast/Vercel fallback = proposal + cap +
  Matt/user approval).

## 4. Public API (verified-email keys only)

Auth: session cookie (browser) or `Authorization: Bearer gg_...`
(Forever/agents). Keys issued only to verified-email accounts;
scopes least-privilege; `Idempotency-Key` required on
non-idempotent POSTs; quota headers + `Retry-After` on 402/429;
exact spend visible to user; audit log on every write.

| Route | Scope | Source prototype |
| --- | --- | --- |
| `GET /api/v1/valley/backgrounds` (+ `/current`, `PUT /current`, `POST /next|random|generate`) | `backgrounds:read|write|generate` | backgrounds lane-b SPEC/openapi + lane-c generation |
| `POST /api/artcraft/v1/jobs`, `GET /api/artcraft/v1/jobs/:id`, `POST .../cancel`, `POST /api/artcraft/v1/exports` | `artcraft:create|read|cancel|export` | artcraft-headless `sidecar/givegigs-api.mjs` |
| `POST /api/builds/v1/jobs`, `GET /api/builds/v1/jobs/:id`, `POST .../cancel`, `GET .../artifact` (to implement) | `builds:create|read|cancel` | build-farm lane-c queue + lane-a artifact manifest; webhook ingress stays GitHub-HMAC-only, not public API |

Errors: `403 email_not_verified`, `403 insufficient_scope`
(with `requiredScope`), `402` quota with Tier 0 / earn-credits /
buy-Micro-Money guidance, `409 version_conflict|idempotency_conflict`.

## 5. Money (no escrow)

- Micro Money only: 1,000,000 mM = $1, 2x fully allocated cost,
  reserve estimate -> settle actuals -> refund unspent,
  idempotent by job id, hard per-job cap = reserve, never
  fake-burn. Hooks exist in all three prototypes; authoritative
  ledger is the shared batch dependency.
- Background switching/picker/local Forever: free (Tier 0).
  Background generation + ArtCraft cloud generation + non-Matt
  build/media/AI jobs: metered. BYO-local ArtCraft bills the
  user's provider directly, burns no quota except Valley talk.
- Matt's own builds/jobs: free (metering code already does this).
- **No escrow**: gig/shop exports from ArtCraft are drafts only,
  normal publish gates, rights attestation + AI disclosure.

## 6. Build-farm job flow (wiring the four farm lanes)

Submit (Commander/API/GitHub webhook) -> lane-c queue
(priority/fairness/aging, idempotency, cancel) -> governor admit
(12 CPU host, reserve 2 for OS+Forever, max 3 parallel, one
heavy media/AI job) -> lane-a web detector/builder or lane-b
games plan or lane-d media/AI plan -> rootless Podman sandbox
(network none default, cap-drop ALL, read-only rootfs, secrets
as tmpfs files, env names-only in logs) -> content-addressed
artifact + manifest + checksums -> deploy-plan handoff (Vercel
prebuilt / Ubuntu static / Cloudflare Pages-R2 / Node server),
never silent cloud spend; stale host heartbeat -> fallback
*proposal* only. Scam scoring on submissions, never quarantines
mattyjacks, no false positives on benign cases.

## 7. Sequencing for the batch integrator

1. Shared first: authoritative Micro Money ledger + verified-
   email key scopes (`backgrounds:*`, `artcraft:*`, `builds:*`)
   + chip-row renderer. Everything else blocks on these.
2. Backgrounds: ship v2 catalog ids into lane-b API + DB
   preference; wire lane-c generation to ledger/moderation;
   visual QA gate.
3. ArtCraft: compile Rust patch (APPLY.md step 7), pin commit,
   license/NOTICE/rebrand, fal_client provider, `/artcraft` page.
4. Build farm: measure Samsung, Matt go for installs, sandbox
   live, pilot static + Next/Vite + throwaway Vercel prebuilt,
   then webhook registration.
5. One batch deploy when Matt says go. Rollback = feature flags
   per lane (`backgrounds_v2`, `artcraft_lane`, `build_farm`)
   so any lane can dark-launch or revert alone.
