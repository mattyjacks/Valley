# Valley Forever on Matthew's Samsung Laptop — Always-On Host (Dec 17, 2026)

Matthew direction: leave the Samsung laptop (12 CPUs, integrated graphics, no discrete GPU) running as the virtual computer for Valley Forever. No access taken, no spend, no video. Plan only — setup happens with Matthew present.

## Verdict: yes, it's a good fit — for orchestration, not GPU inference
- 12 threads is plenty for NanoClaw's model: one Node host + one Docker container per active session, SQLite queues. Containers mostly wait on API calls (I/O-bound), so CPU is rarely the bottleneck.
- Integrated graphics = no useful local LLM inference beyond tiny models (CPU Ollama 3–8B quantized is playable for demo/offline fallback, slow). Real model work stays API/BYOK GiveGigs key — which is the revenue model anyway (paid computation). Avatar animation/TTS runs on the *user's* device, not the laptop.
- This replaces the $44/mo RunPod 2-vCPU pod with hardware Matthew already owns. Marginal cost: electricity only (est. 15–40W idle/light load ≈ $2–6/mo at typical NH residential rates — verify with actual watt meter; never call it literally zero).

## OS choice: Linux native > WSL2
| Option | Pros | Cons |
|---|---|---|
| **Ubuntu Server LTS native (recommended if laptop is dedicated)** | Docker native, no WSL2 VM overhead/sleep weirdness, best thermals control, auto-restart on boot, SSH/Tailscale clean | Wipes Windows; check Wi-Fi/suspend drivers; Matthew loses a Windows machine |
| Windows 11 + WSL2 + Docker Desktop | Keeps Windows, familiar, dual-use | Docker Desktop licensing check for commercial use, WSL2 memory balloon, Windows Update reboots, sleep/hibernate fights, slower filesystem across /mnt |
| Windows + Docker in WSL2 distro (no Docker Desktop) | Free, lighter | More manual setup, still Windows reboot/sleep issues |

Recommendation: if the Samsung is spare → Ubuntu Server 24.04 LTS, lid-closed server mode. If Matthew still uses it → WSL2 path, accept reboot windows.

## Architecture
```
Users (PWA / Telegram / email)
        │  HTTPS
Cloudflare Tunnel (outbound-only, no open ports) ── or Tailscale Funnel
        │
Samsung laptop (always-on, wired ethernet preferred)
├─ NanoClaw Node host (router, scheduler)
├─ Docker: 1 container per active session (CPU/mem capped)
├─ OneCLI vault: GiveGigs/model keys, never in containers
├─ Per-user folders: companion.json, memory/, packs/ (Valley Forever Protocol)
└─ SQLite queues + state (cache; plain files are truth)
        │
GiveGigs API (metered model/tools, confirmation-gated writes)
```
- **Cloudflare Tunnel preferred for public users:** free, outbound-only (no port forwarding, home IP hidden), TLS automatic, Access can gate admin routes. Tailscale for Matthew's private admin/SSH only — don't give users tailnet access.
- Rate-limit + auth at tunnel/host edge; per-user GiveGigs API key is identity + billing + scope gate (one-paste setup already built).

## Multi-user isolation (the part that must be right)
- One agent group + folder per user; container mounts ONLY that user's folder (read/write) + shared read-only packs.
- Container limits: `--cpus=1 --memory=1g --pids-limit=256`, no `--privileged`, no Docker socket, non-root user, read-only rootfs where possible, network egress allowlist (GiveGigs API + model provider only; block LAN/metadata).
- Keys in OneCLI vault with per-agent policy; raw key never in container, folder, logs, or config JSON.
- Safety floor (AI disclosure, no human/romantic claim, crisis branch) in locked host instructions, not user-editable.
- Idle sessions: container stops after ~10 min idle (folder persists on disk = $0 idle, no volume rent). Wake on message; local cold start seconds, not RunPod minutes.
- Abuse caps: per-user concurrent sessions (1), messages/min, daily model spend cap tied to key balance; global cap so one user can't starve others.

## Capacity estimate (12 threads, RAM unknown — verify; assume 16GB)
- RAM is the real limit: host+Docker ~2GB, ~0.5–1GB per active container → **~10–20 concurrent active sessions** comfortably, 30+ if containers lean.
- Registered/idle users: **hundreds to thousands** (folders + SQLite; idle costs disk only, ~1–10MB/user typical).
- Throughput bottleneck order: model API latency/quota → RAM → home upload bandwidth → CPU. 12 CPUs will not be first.
- If RAM is 8GB: halve concurrent (~5–10). If 32GB: ~25–40. Confirm specs before promising numbers publicly.
- Growth path when full: second laptop → RunPod scale-to-zero overflow (already designed) → paid hosted tier. Same protocol folder moves anywhere (resurrection test).

## Power / heat / reliability
- Plugged in always; battery = free UPS (set charge limit 60–80% if Samsung BIOS supports it, to slow swelling; inspect battery yearly, never run a swollen battery).
- Lid closed: disable suspend on lid close + AC; elevate/ventilate, clean fans, keep off carpet/bedding; monitor temps (lm-sensors), alert >85°C sustained.
- BIOS: AC power recovery = power on (auto-boot after outage); disable fast startup if Windows path.
- Wired ethernet > Wi-Fi for a server; if Wi-Fi only, reserve DHCP lease.
- Watchdog: systemd `Restart=always` for host/tunnel; health-check cron pinging Matthew (via existing approval queue, milestone-only) if down >10 min.
- Honest SLA: home laptop = best-effort. No uptime promises to paying users until there's a second host/failover. Free tier fine.

## Backup / security
- Nightly encrypted backup of user folders + config to off-laptop storage (Drive/rclone or external drive rotation); weekly restore test on another machine (protocol resurrection test). Backup excludes raw keys (vault re-paste on restore).
- Disk encryption (LUKS on Linux / BitLocker on Windows) — laptop holds other people's companions.
- SSH key-only, Tailscale-only; no public SSH. OS auto security updates, deliberate reboot window (e.g. Sun 4am) with sessions draining.
- Physical: cable lock / out-of-sight placement; screen lock; guest access none.

## Setup checklist (with Matthew, ~1–2 hrs)
1. Confirm exact model/RAM/storage/battery health; decide dedicated-Linux vs WSL2.
2. Ethernet + power + ventilation spot; BIOS AC-recovery on.
3. Install Ubuntu Server LTS (or WSL2), Docker, Node 20+, pnpm; create `valley` service user.
4. Clone NanoClaw (pin version), run spike: local CLI, Zuri/Kevin group, Kenyago mount.
5. OneCLI vault wiring; test with fake key, then Matthew's key (never pasted in chat).
6. Cloudflare Tunnel + hostname (e.g. forever.givegigs.com — Matthew approves DNS), Access on admin.
7. Tailscale for admin; SSH key-only; firewall default-deny inbound.
8. Container limits + egress allowlist + idle-stop + spend caps; load test 10 fake sessions.
9. Backup job + restore test; watchdog + down-alert.
10. Invite Kevin first (Telegram + PWA), watch a week, then widen.

## Costs
- Hardware: $0 (owned). Electricity est. $2–6/mo. Tunnel/Tailscale free tiers. Model: user's GiveGigs key/BYOK (metered revenue). Domain already owned.
- vs RunPod: saves ~$44/mo always-on; laptop is the zero-ish host, RunPod becomes overflow/paid tier only.
