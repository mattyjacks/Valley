# Valley Swarm for Mac - Apple Silicon + Intel (opt-in compute)

Dec 20, 2026. Local batch prototype, no deploy, no order, no spend.
Matt direction: swarm offload "And Mac, of course" (after Chromebooks/
ValleyBooks and Windows laptops). Engine: `mac-swarm.js`, tests: `test.mjs`
(15/15). Same deal as `~/workspace/valleybook-swarm-dec20/README.md`:
**off by default**, explicit versioned consent (`swarm-consent-mac-v1-2026-12-20`)
plus owner attestation, pause/revoke instant with credits kept, allowlist
jobs only, sealed sandbox, Micro Money credits (1,000,000 mM = $1) at the
same 10,000 mM per verified CPU-hour, contributor share capped at 50% of
gross, 50c/day/device anti-farm cap, credits only - no cash-out without
counsel/tax/SSI review. Typical default-cap earnings stay honest-small:
~4 cents/day in credits, not income, never marketed as such.

## Mac-specific design

- **Universal agent**: one signed app, arm64 (Apple Silicon M1-M4) and
  x86_64 (Intel) slices. Enroll reports arch/chip/RAM/macOS; scheduler
  routes by arch. Jobs ship multi-arch manifest digests; `job.arches`
  declares available slices (`any` = arch-independent).
- **Rosetta**: Intel-only job on Apple Silicon runs only if the job allows
  translation AND the owner opted in (`allowRosetta`, default off); earn
  estimate discounted 0.7x for translation overhead. arm64-only jobs never
  route to Intel. Rosetta is never installed silently.
- **Sandbox = disposable Linux microVM**, because macOS has no cgroups and
  native caps are advisory: Virtualization.framework on Apple Silicon,
  Hypervisor.framework on Intel. Inside: same rootless-container flags as
  Valley Linux (read-only root, cap-drop ALL, no-new-privileges, pids cap,
  tmpfs noexec, network none or domain allowlist). **No shared folders**
  (no home/Documents), no device passthrough, input/output as vsock blobs.
  VM vCPU/RAM/disk sized from owner caps - that is the hard enforcement.
- **Agent posture**: Developer ID signed + notarized, Hardened Runtime,
  App Sandbox, user **LaunchAgent - never a root LaunchDaemon**, no admin
  prompt, menu-bar status with one-tap pause. TCC surfaces (mic, camera,
  screen recording, Full Disk Access) are never requested; jobs asking for
  them are refused in code. MDM-managed (school/employer) Macs cannot
  enroll. Uninstall removes agent + VM cache + consent record.
- **Power/thermal gates**: plugged-only default on laptops (desktops skip
  the battery gate), battery floor 80% if unplugged allowed, **Low Power
  Mode blocks work** (owner told macOS to save power - obey), thermalState
  serious/critical blocks (nominal/fair run), 5-min idle, foreground/call/
  screen-share yields instantly, metered/hotspot blocked, optional schedule
  incl. overnight. `preventSleep` default off: the agent never holds a Mac
  awake (no caffeinate assertion, no wake-for-network changes) unless the
  owner opts in, and then only while a job runs.
- **Efficiency**: background QoS so Apple Silicon work lands on E-cores
  first; nice 10 on Intel. Unified memory is shared with the GPU, so the
  default RAM cap is 2GB (hard max 8GB, never over half the machine).
- **Verification across arch**: floating-point/render output can differ
  between arm64 and x86_64, so quorum (2 matching hashes, distinct devices)
  counts **within an arch class** unless the job declares canonical
  arch-independent output. Trusted device (reputation >= 0.95) + spot-check
  still applies; mismatch drops reputation, quarantine for human review,
  never auto-ban.

## Consent screen copy (draft, counsel review before launch)
> **Join the Valley Swarm? (Optional)**
> When your Mac is plugged in and you're not using it, it can help run
> small, checked jobs for GiveGigs, like building websites or rendering
> video frames, and you earn credits toward Valley. Jobs run inside a
> sealed virtual machine. They cannot see your files, photos, camera,
> microphone, or screen, and Valley never asks for those permissions.
> You set the limits: how much power, how many hours a day, plugged-in
> only. Touch the keyboard and work pauses right away. Turn this off
> anytime from the menu bar; credits you already earned stay yours.
> Typical earnings are small, a few cents a day in credits, not cash.
> [Set my limits] [Join the Swarm] [Not now]

## Integration
Same scheduler/ledger/API as ValleyBook swarm (`/api/swarm/v1/enroll|
heartbeat|jobs/{id}/result|me|pause|revoke`, Valley tools
`swarm.join/pause/revoke/caps/earnings`); enroll adds `platform: macos`,
arch, chip. Build-farm overflow lane: Samsung host first, then swarm
(ValleyBook/Windows/Mac) for parallel chunks, cloud only by Matt-approved
proposal. Earn catalog entry + `/swarm` smart chip shared.

## Gates before any real Mac earns anything
1. Matt batch go (no deploy until then, standing rule).
2. Apple Developer Program ($99/yr) for Developer ID signing + notarization
   - spend needs Matt approval; unsigned builds never ship to strangers.
3. Counsel: consent/consumer terms, credits-not-cash, tax/KYC if cash-out
   ever, SSI/benefits routing, earnings/electricity claims.
4. Dogfood on one Apple Silicon + one Intel Mac: thermals/fan, battery
   wear, sleep/wake, kill-on-input latency, VM boot overhead vs job size.
5. Sandbox/VM escape review, signed-manifest keys, revocation drill.
6. Authoritative Micro Money ledger + arch-aware quorum scheduler; shadow
   mode (simulated credits) before real credits.

## Tests
`node test.mjs` - 15/15: off-by-default, attestation/version/MDM consent,
revoke keeps credits, hard caps + RAM half-device, arch routing both ways,
Rosetta double opt-in, job allowlist/signed/digest/TCC refusal, plugged/
battery/Low Power/thermal/call/metered/idle gates, desktop skip, overnight
schedule, microVM sandbox spec, earn math + Rosetta discount, same-arch
quorum vs canonical, settle share-cap + idempotent replay, quarantine.
