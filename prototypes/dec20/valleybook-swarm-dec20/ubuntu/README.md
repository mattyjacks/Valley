# Valley Swarm - Ubuntu agent (local batch, no install/deploy)
systemd user service (no root) + rootless Podman jobs. OFF by default: versioned consent file + owner attestation required, revoke = delete consent + `systemctl --user disable --now valley-swarm`.
Caps enforced twice: systemd cgroups (CPUQuota/MemoryMax/TasksMax/IOWeight) and Podman (--cpus/--memory/--pids-limit). Defaults from ../swarm.js: 50% CPU (80 hard), 1GB RAM, plugged-only, 5min idle, 85C ceiling, metered blocked, 8h/day, 500MB/day.
Sandbox: digest-pinned signed images only, --read-only --cap-drop=ALL no-new-privileges, network none default (allowlist slirp4netns), tmpfs noexec, input ro/output capped, never home/mic/camera/GPU/privileged/host-net.
Yield instantly on input/unplug/thermal/pause/revoke (agent polls state, kills container).
Install (gated, Matt go + consent screen): copy unit to ~/.config/systemd/user/, daemon-reload, enable --now; linger optional explained first. Samsung 12-core host = trusted first lane, Ubuntu laptops overflow.
Credits/consent/job allowlist: see ../README.md (1c/verified CPU-hour, credits only).
Gates: real Ubuntu dogfood (thermals, kill latency, rootless Podman on golden boards), sandbox escape review, scheduler/ledger prod, counsel consent copy.
