# Valley Swarm on Windows laptops - offload agent (WSL2 / native)

Dec 20, 2026. Local batch prototype, no deploy, no install, no spend.
Matt direction: offload computing work to the Chromebook swarm, and "I would
also like it to work for my Windows laptops." Engine `windows-swarm.js`
(reuses ValleyBook swarm core `../valleybook-swarm-dec20/swarm.js`), tests
`test.mjs` 14/14. Same deal as ValleyBook: **off by default**, explicit
versioned consent, owner caps, allowlisted signed jobs only, Micro Money
credits (1,000,000 mM = $1) at 10,000 mM per verified CPU-hour (~4c/day at
default 50% CPU / 8 plugged idle hours), credits only, no cash-out without
counsel/tax/SSI review, pause/revoke instant, earned credits kept.

## Two runtimes, auto-detected (`detectRuntime`)
- **WSL2 (preferred, full lane):** Windows 10 build 19041+ / Windows 11,
  virtualization on, dedicated `ValleySwarm` WSL2 distro + rootless Podman.
  Runs the exact same digest-pinned Linux images as ValleyBook and the Ubuntu
  build farm: web-build, test-run, render-frames, transcode, embeddings,
  STT/TTS batch, image-batch, Horde-verify. This is where Matt's Windows
  laptops become build-farm overflow (Samsung first, swarm parallel chunks).
- **Native (fallback, light lane):** portable code-signed per-user agent, no
  admin, no WSL. Only jobs with signed Windows builds: transcode, embeddings,
  STT/TTS batch, image-batch, Horde-verify. Linux build/test/render jobs are
  refused in code (`job_not_supported_on_native`), never silently degraded.
- **Unsupported:** employer/school-managed devices, Windows S mode, non-Windows.
  ARM64 Windows is native-light only (swarm images are x86_64; multi-arch later).

## Install is never silent (`installPlan`)
Agent installs per-user from a signed installer, tray icon, no admin, no
service. WSL2 is an **optional upgrade** offered separately: it can require
admin + reboot (`wsl --install --no-distribution`), so it needs its own
explicit yes; declining keeps the native lane. Joining the swarm never
consents to WSL install or elevation (`adminConsented: false`,
`wslInstallConsented: false` in the consent record). Uninstall removes agent,
distro, and VHDX. Code signing (Authenticode/Azure Artifact Signing) is a
launch gate, same as the USB stick.

## Consent + caps
Core consent plus Windows attestations: owner attestation and
not-employer/school-managed attestation, versioned
(`swarm-windows-consent-v1-2026-12-20`); terms change forces re-consent.
Caps identical to ValleyBook: 50% CPU default / 80 hard, 1GB RAM default
(never over half device), 2GB disk, 500MB network/day, 8h/day, plugged-only,
80% battery floor if unplugged allowed, 5 min idle, 85C ceiling, metered
blocked, schedule windows, 50c/day earn cap. Foreground always wins.

## Windows gates (`eligibilityWindows`)
Core gates plus: presentation mode, fullscreen app/game, battery saver,
Windows Update installing, reboot within 30 min, CPU pressure >=85%, memory
pressure >=90%, low free disk, on a call. Locked screen is allowed (idle +
plugged is the ideal window). Kill triggers add sleep, lid-close-unplugged,
and update reboot; 60s checkpoints resume work on another node.

## Sandbox (`sandboxSpecWindows`)
- WSL2: dedicated distro with automount **off** (jobs cannot reach C:\),
  interop off, GUI apps off, localhost forwarding off; `.wslconfig` caps the
  whole VM (memory = cap + 512MB, processors from CPU cap, swap 0); sparse
  VHDX capped and compacted on revoke/uninstall; inside, the same rootless
  Podman spec as ValleyBook (network none default, read-only, cap-drop ALL,
  no home/mic/camera/GPU, cgroup caps).
- Native: AppContainer low-integrity with zero capabilities (no mic/camera/
  location/files), Job Object kill-on-close + CPU-rate + working-set caps +
  process limit, restricted token, private desktop, per-job firewall
  deny-outbound (allowlist only when the signed manifest says so), per-job
  temp workdir ACL'd to the agent, never the user profile.

## Credits / verification / routing
Identical to ValleyBook: settle only after quorum-2 distinct devices or
trusted spot-check, contributor share <=50% of requester gross (2x model),
append-only idempotent ledger, reputation quarantine never auto-ban.
`canOffload(device, job)` is the scheduler hint: WSL2 Windows / ValleyBook /
Samsung take Linux builds; native Windows takes light batch lanes; a job
never routes where its runtime cannot run it. Electricity honesty UI (kWh +
local cost next to credits) carries over.

## Gates before a real Windows laptop earns anything
1. Matt batch go (standing no-deploy rule) + offload scheduler integration.
2. Signed agent build (Rust/C#) + Authenticode cert + SmartScreen reputation.
3. Dogfood on Matt's Windows laptops: WSL2 distro import, thermals/fan,
   sleep/wake, lid, update reboot, kill-on-input latency, VHDX growth.
4. Sandbox escape review (AppContainer + WSL2 automount-off proof), signed
   manifest key management, revocation drill.
5. Counsel: consent/credits-not-cash/electricity claims, same as ValleyBook.
6. Shadow mode: simulated credits, false-quarantine rate, then real ledger.

## Tests
`node test.mjs` - 14/14: runtime detection WSL2/native/managed/S-mode/ARM64,
never-silent install, off-by-default, Windows consent attestations, native
job-lane refusal, Windows session/power gates, core caps, both sandbox specs,
credit math/settle/revoke, prohibited/unsigned refusal.
