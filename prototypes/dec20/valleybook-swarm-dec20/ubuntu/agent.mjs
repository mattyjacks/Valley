// Valley Swarm Ubuntu agent - local prototype, no deploy/install.
// systemd user service + rootless Podman. OFF by default: consent file required.
import { validateCaps, DEFAULT_CAPS, CONSENT_VERSION } from "../swarm.js";

export function checkConsent(record) {
  if (!record) return { ok:false, reason:"no_consent_off_by_default" };
  if (record.version !== CONSENT_VERSION) return { ok:false, reason:"stale_consent_reconsent" };
  if (!record.ownerAttested) return { ok:false, reason:"owner_attestation_required" };
  if (record.revokedAt) return { ok:false, reason:"revoked" };
  return { ok:true };
}
// Resource caps -> systemd directives (user slice) + podman flags. Both enforce.
export function systemdUnit(capsIn={}) {
  const v=validateCaps(capsIn); if(!v.ok) throw new Error(v.reason);
  const c=v.caps;
  return `[Unit]
Description=Valley Swarm agent (opt-in compute)
After=network-online.target
[Service]
Type=simple
ExecStart=/usr/local/bin/valley-swarm-agent --config %h/.config/valley-swarm/config.json
Restart=on-failure
RestartSec=30
# Caps enforced by systemd cgroups, mirrored in Podman
CPUQuota=${c.cpuPct}%
MemoryMax=${c.ramMb}M
MemorySwapMax=0
TasksMax=256
IOWeight=10
# Hardening
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=%h/.local/share/valley-swarm
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
SystemCallFilter=@system-service
[Install]
WantedBy=default.target
`;
}
export function podmanArgs(job, capsIn={}) {
  const v=validateCaps(capsIn); if(!v.ok) throw new Error(v.reason);
  const c=v.caps;
  if (!/^sha256:[0-9a-f]{64}$/.test(job.imageDigest||"")) throw new Error("digest_pinned_image_required");
  if (!job.signedManifest) throw new Error("signed_manifest_required");
  const net = job.networkAllowlist?.length ? "slirp4netns:allow_host_loopback=false" : "none";
  return ["run","--rm","--read-only","--cap-drop=ALL","--security-opt=no-new-privileges",
    `--cpus=${(c.cpuPct/100).toFixed(2)}`,`--memory=${c.ramMb}m`,`--memory-swap=${c.ramMb}m`,
    "--pids-limit=256",`--network=${net}`,"--tmpfs=/tmp:rw,noexec,nosuid,size=256m",
    "-v",`${job.inputDir}:/input:ro`,"-v",`${job.outputDir}:/output:rw`,
    "--userns=keep-id", job.imageDigest];
  // never: --privileged, host network, home/mic/camera/GPU devices
}
export function shouldRun({consent,caps={},state}) {
  const cc=checkConsent(consent); if(!cc.ok) return cc;
  const c={...DEFAULT_CAPS,...caps};
  if (state.paused) return {ok:false,reason:"paused"};
  if (c.pluggedOnly && !state.pluggedIn) return {ok:false,reason:"unplugged"};
  if (!state.pluggedIn && state.batteryPct<c.batteryFloorPct) return {ok:false,reason:"battery_floor"};
  if (state.tempC>c.tempCeilingC) return {ok:false,reason:"thermal"};
  if (state.idleMinutes<c.idleMinutesMin) return {ok:false,reason:"user_active"};
  if (state.metered && !c.meteredAllowed) return {ok:false,reason:"metered_network"};
  if (state.hoursUsedToday>=c.hoursPerDay) return {ok:false,reason:"daily_hours_cap"};
  if (state.networkUsedTodayMb>=c.networkMbPerDay) return {ok:false,reason:"daily_network_cap"};
  return {ok:true};
}
export const INSTALL = [
 "systemctl --user enable --now valley-swarm.service  # only after consent screen",
 "loginctl enable-linger $USER  # optional, overnight windows; explain to user first",
 "podman info  # rootless check; no sudo, no root daemon ever",
];
