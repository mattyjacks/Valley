# ValleyBook Swarm - any ValleyBook can join the swarm (opt-in compute)

Dec 20, 2026. Local batch prototype, no deploy, no order, no spend.
Matt direction: "I would like any of the Chromebooks be able to join the swarm."
ValleyBook = refurbished Chromebook converted to Valley Linux (see
`~/workspace/valley-chromebook-dec20/README.md`; tiers cheap $169 / standard
$420 / Deluxe $1,000 per Matt). Engine: `swarm.js`, tests: `test.mjs` (14/14).

## The deal in one paragraph
Every ValleyBook ships with Swarm **off**. The owner can opt in with one
explicit consent screen. When the machine is plugged in, idle, cool, and on
unmetered wifi, it runs small signed GiveGigs jobs (web builds, test runs,
render frame chunks, transcodes, embeddings, STT/TTS batches, image batches,
Horde verification) inside a locked sandbox that cannot see files, photos,
mic, camera, or home folder. The owner earns Micro Money credits
(1,000,000 mM = $1) that offset Valley quota. Touch the keyboard, unplug,
pause, or revoke and work stops instantly, no penalty, earned credits kept.
This turns every sold ValleyBook into cheap distributed build/render capacity
for GiveGigs (Ubuntu build farm overflow) and a reason owners keep machines
plugged in and updated.

## Consent (the trust core)
- **Default OFF.** No consent record = no jobs, enforced in `eligibility()`.
- One plain-language screen (copy below), owner attestation checkbox
  ("I own this device or have the owner's permission"), versioned consent
  (`swarm-consent-v1-2026-12-20`). Terms change = version bump = re-consent
  before any further job; silence never counts as consent.
- Scopes: `compute` only at launch. Any future scope (e.g. storage relay)
  needs its own separate opt-in.
- **Pause** (temporary) and **Revoke** (instant, one tap, in Settings and by
  asking Valley) both kill running jobs; checkpoints let work resume on
  another node. Revoking never forfeits earned credits.
- Minors / school / employer-owned devices: owner attestation plus account
  must be verified email; managed-device detection blocks enrollment.
- Consent, caps, earnings, and job history are visible in Valley Commander /
  Forever and on-device; exportable ledger.

### Consent screen copy (draft, counsel review before launch)
> **Join the Valley Swarm? (Optional)**
> When your ValleyBook is plugged in and you're not using it, it can help run
> small, checked jobs for GiveGigs, like building websites or rendering
> video frames, and you earn credits toward Valley.
> Jobs run in a sealed sandbox. They cannot see your files, photos, camera,
> microphone, or anything you type. You set the limits: how much power, how
> many hours a day, and only while plugged in. Touch the keyboard and work
> pauses right away. Turn this off anytime in Settings; credits you already
> earned stay yours. Typical earnings are small, a few cents a day in
> credits, not cash. [Set my limits] [Join the Swarm] [Not now]

## Caps (owner-controlled, hard ceilings in code)
Defaults: 50% CPU (hard max 80%), 1GB RAM (hard max 4GB and never over half
device RAM), 2GB disk, 500MB network/day, 8 hours/day (hard max 16),
plugged-in only, battery floor 80% if unplugged running is enabled, 5 min
idle before starting, 85C thermal ceiling, metered/hotspot connections
blocked, optional schedule window (incl. overnight, e.g. 22:00-07:00).
Foreground use always wins: input, call, or heavy app = instant yield.
Per-device daily earn cap 50 cents in credits (anti-farm). All caps editable
in Settings / by voice through Valley; raising caps never requires re-consent,
lowering applies immediately.

## Jobs (allowlist only)
Allowed: `web-build` (Next.js/Vite/Astro/static), `test-run`,
`render-frames` (Eevee chunks/Babylon capture), `transcode`, `embeddings`,
`stt-batch`, `tts-batch`, `image-batch`, `horde-verify`.
Prohibited, rejected in code: crypto mining, password cracking, spam, DDoS,
ToS-violating scraping, credential stuffing, malware, adult/gambling/firearms
work, surveillance, personal-data processing, proxy/exit-node traffic.
Every job: GiveGigs-signed manifest, container image pinned by sha256 digest,
CPU estimate <= 240 min, timeout <= 1h, output <= 512MB, checkpoint every
60s, network `none` by default or explicit domain allowlist. Jobs needing
mic/camera/home files/GPU are refused outright. This is the build farm's
overflow lane: Samsung host first, swarm for parallel chunks, cloud only by
Matt-approved proposal (existing rule).

## Security sandbox
Rootless Podman on Valley Linux (bubblewrap fallback): `--network none`
default, read-only root, `--cap-drop ALL`, `no-new-privileges`, pids limit
256, cgroup CPU/RAM caps from owner settings, tmpfs `/tmp` noexec, user
namespace, input volume read-only, output volume write-only-capped, **no
device passthrough** (no mic/camera/GPU), no home access, seccomp default
profile. Kill triggers: user input, unplug, thermal ceiling, pause, revoke,
timeout. Device identity: per-device keypair generated on-device, serial
stored hashed, signed job manifests with nonce/replay protection, revocation
list, minimal telemetry (job id, duration, result hash, thermals; never
content, files, or keystrokes). Result verification: 2 matching hashes from
distinct devices (quorum) or trusted device (reputation >= 0.95) + spot
check. Mismatch drops reputation; below 0.6 = quarantine for human review,
never auto-ban. Sybil defense: verified-email account, one earning identity
per account initially, daily earn cap, quorum from distinct accounts where
possible, silent cluster caps (per cost-per-user audit).

## Credits economics (honest numbers)
Rate: 10,000 mM (1 cent) per verified CPU-hour at 100% of one core.
Default caps (50% CPU, 8 idle plugged hours/day) = ~0.5 cent/hour,
~4 cents/day, ~$1.20/month in credits. That roughly covers a free user's
5c/5h quota habit and then some, which is the point: contribution offsets
consumption. It is **not** income and must never be marketed as such.
Requester pays Micro Money at the standard 2x fully-allocated-cost model;
contributor share capped at 50% of gross charge, so swarm work is margin-
positive by construction and never pays out more than the job earned.
Credits settle only after verification, ledger append-only and idempotent
(replay-safe), expiry-first burn on free tier per cost audit. Cash-out: none
at launch (credits only); any future cash payout needs tax/KYC/SSI-benefits
counsel review first, same gate as Horde. Electricity honesty in UI: show
estimated kWh and local cost next to credits earned; at typical US rates
idle-capped draw roughly breaks even to slightly positive, and owners on
expensive power should keep caps low or stay off. Deluxe $1,000 tier can
bundle a larger starter credit/quota face, not a higher earn rate (rate is
per verified work, same for everyone; no pay-to-earn-more).

## API sketch (batch wiring, verified-email keys)
- `POST /api/swarm/v1/enroll` device pubkey + board + consent version
- `POST /api/swarm/v1/heartbeat` caps + env (plugged/idle/temp) -> lease or none
- `POST /api/swarm/v1/jobs/{id}/result` result hash + output ref + metrics
- `GET /api/swarm/v1/me` consent, caps, earnings, job history
- `POST /api/swarm/v1/pause|revoke` instant, also Valley tools
  `swarm.join/pause/revoke/caps/earnings` in Commander/Forever/voice
- Admin: global kill switch, per-job-type kill switch, quarantine review

## Integration points
Valley Linux: swarm agent as optional systemd user service, off until consent,
Settings toggle + tray/status in kiosk, recovery image includes agent disabled.
ValleyBook tiers: cheap 4/32GB = light jobs only (RAM cap auto-halves),
standard 8/64 = full lane, Deluxe = same rate, bigger bundled quota face.
GiveGigs: build farm overflow, Horde verification redundancy, earn catalog
entry ("join the swarm" under credits), smart chip `/swarm`.
USB Valley Linux sticks: same agent, same consent, plugged-host rules apply.

## Gates before any real device earns anything
1. Matt batch go (no deploy until then, standing rule).
2. Counsel: consent/consumer terms, credits-not-cash language, tax/KYC if
   cash-out ever, SSI/benefits routing, electricity/earnings claims review.
3. Golden-board dogfood: thermals, fan noise, battery wear, sleep/wake,
   kill-on-input latency measured on real ValleyBook hardware.
4. Sandbox escape review + signed-manifest key management + revocation drill.
5. Authoritative Micro Money ledger + quorum scheduler in production DB.
6. Shadow mode: jobs run, credits simulated, false-quarantine rate measured.

## Tests
`node test.mjs` - 14/14: off-by-default, attestation/version consent, revoke
keeps credits, pause, hard caps, plugged/battery/idle/thermal/metered gates,
overnight schedule, daily caps, job allowlist/prohibited/signing/digest,
sandbox flags, earn math (60 min at 50% = 5,000 mM), quorum distinct-device,
settle share-cap + idempotent replay, reputation quarantine.
