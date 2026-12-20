// Valley Swarm for Mac - Apple Silicon + Intel opt-in compute prototype
// Local batch, no deploy, no order, no spend. Pure JS, no dependencies.
// Same deal as ValleyBook swarm (~/workspace/valleybook-swarm-dec20):
// OFF by default, explicit versioned consent, owner caps, allowlist jobs,
// sealed sandbox, Micro Money credits (1,000,000 mM = $1), never cash wages.
// Mac-specific: universal agent (arm64 + x86_64), arch-aware job routing,
// Linux microVM sandbox (Virtualization.framework / Hypervisor.framework),
// thermalState + Low Power Mode gates, E-core background QoS, LaunchAgent
// (user, never root daemon), Developer ID signing + notarization gate.

export const MM_PER_DOLLAR = 1_000_000;
export const CONSENT_VERSION = "swarm-consent-mac-v1-2026-12-20";
export const RATE_MM_PER_CPU_HOUR = 10_000; // 1 cent per verified CPU-hour, same as ValleyBook
export const CONTRIBUTOR_SHARE_CAP = 0.5;
export const DAILY_EARN_CAP_MM = 500_000; // 50 cents/day/device anti-farm

export const ARCHES = Object.freeze(["arm64", "x86_64"]); // Apple Silicon, Intel

export const JOB_TYPES = Object.freeze([
  "web-build", "test-run", "render-frames", "transcode", "embeddings",
  "stt-batch", "tts-batch", "image-batch", "horde-verify",
]);
export const PROHIBITED_TAGS = Object.freeze([
  "crypto-mining", "password-cracking", "spam", "ddos", "scraping-tos-violation",
  "credential-stuffing", "malware", "adult", "gambling", "firearms",
  "surveillance", "personal-data", "proxy-exit-node",
]);

// Mac defaults: unified memory is shared with GPU on Apple Silicon, so RAM
// cap is conservative; plugged-only and idle-gated like ValleyBook.
export const DEFAULT_CAPS = Object.freeze({
  cpuPct: 50,            // % of total CPU, hard max 80; enforced by VM vCPUs + QoS
  ramMb: 2048,           // hard max 8192, never > 1/2 device RAM (checked at enroll)
  diskMb: 4096,          // includes microVM image cache share
  networkMbPerDay: 500,
  hoursPerDay: 8,
  batteryFloorPct: 80,
  pluggedOnly: true,
  idleMinutesMin: 5,
  meteredAllowed: false, // hotspot/metered blocked by default
  schedule: null,        // or {startHour, endHour} local, overnight allowed
  allowRosetta: false,   // Intel jobs on Apple Silicon only if owner opts in
  preventSleep: false,   // never hold the Mac awake unless owner opts in
});
const HARD_CAPS = { cpuPct: 80, ramMb: 8192, diskMb: 16384, networkMbPerDay: 5000, hoursPerDay: 16 };

export function validateCaps(caps = {}) {
  const merged = { ...DEFAULT_CAPS, ...caps };
  for (const [k, max] of Object.entries(HARD_CAPS)) {
    if (!(merged[k] > 0) || merged[k] > max) return { ok: false, reason: `cap_${k}_out_of_range` };
  }
  if (merged.batteryFloorPct < 20 || merged.batteryFloorPct > 100)
    return { ok: false, reason: "cap_batteryFloorPct_out_of_range" };
  if (merged.schedule) {
    const { startHour, endHour } = merged.schedule;
    if (![startHour, endHour].every((h) => Number.isInteger(h) && h >= 0 && h <= 23))
      return { ok: false, reason: "cap_schedule_invalid" };
  }
  return { ok: true, caps: merged };
}

// Device profile as the signed universal agent would report it at enroll.
// arch comes from the running binary slice (arm64 = Apple Silicon, x86_64 = Intel).
export function createMacDevice({
  deviceId, accountId, arch, chip = "unknown", ramMb = 16384,
  macOsMajor = 14, isLaptop = true, managedByMdm = false,
}) {
  if (!deviceId || !accountId) throw new Error("deviceId and accountId required");
  if (!ARCHES.includes(arch)) throw new Error(`unsupported arch: ${arch}`);
  return {
    deviceId, accountId, platform: "macos", arch, chip, ramMb, macOsMajor,
    isLaptop, managedByMdm,
    consent: null, paused: false, revoked: false,
    caps: { ...DEFAULT_CAPS },
    reputation: 1.0, quarantined: false,
    earnedTodayMm: 0, networkUsedTodayMb: 0, hoursUsedToday: 0,
    ledger: [],
  };
}

export function grantConsent(device, { version = CONSENT_VERSION, scopes = ["compute"], ownerAttested = false, now = Date.now() } = {}) {
  if (device.managedByMdm) return { ok: false, reason: "managed_device_blocked" }; // school/employer Macs never enroll
  if (!ownerAttested) return { ok: false, reason: "owner_attestation_required" };
  if (version !== CONSENT_VERSION) return { ok: false, reason: "stale_consent_version" };
  if (!scopes.includes("compute")) return { ok: false, reason: "compute_scope_required" };
  const v = validateCaps(device.caps);
  if (!v.ok) return v;
  if (device.caps.ramMb > device.ramMb / 2) return { ok: false, reason: "ram_cap_over_half_device" };
  device.consent = { version, scopes: [...scopes], grantedAt: now };
  device.paused = false;
  return { ok: true };
}

export function revokeConsent(device) { // instant, menu bar / Settings / ask Valley; credits kept
  device.consent = null;
  device.paused = false;
  return { ok: true, earnedKeptMm: balanceMm(device) };
}
export function pauseSwarm(device, paused = true) { device.paused = paused; return { ok: true, paused }; }

export function setCaps(device, caps) {
  const v = validateCaps({ ...device.caps, ...caps });
  if (!v.ok) return v;
  if (v.caps.ramMb > device.ramMb / 2) return { ok: false, reason: "ram_cap_over_half_device" };
  device.caps = v.caps;
  return { ok: true, caps: device.caps };
}

// Job arch routing. Jobs ship a multi-arch manifest; job.arches lists the
// slices available. "any" = arch-independent (e.g. pure JS / text batches).
// Intel-only job on Apple Silicon needs Rosetta AND owner opt-in; an
// arm64-only job can never run on Intel (no translation that direction).
export function archCompatibility(device, job) {
  const arches = job.arches || ["any"];
  if (arches.includes("any") || arches.includes(device.arch))
    return { ok: true, mode: "native" };
  if (device.arch === "arm64" && arches.includes("x86_64")) {
    if (!job.rosettaOk) return { ok: false, reason: "rosetta_not_allowed_by_job" };
    if (!device.caps.allowRosetta) return { ok: false, reason: "rosetta_not_opted_in" };
    return { ok: true, mode: "rosetta", perfFactor: 0.7 }; // honest translation penalty
  }
  return { ok: false, reason: "arch_incompatible" };
}

export function validateJob(job) {
  if (!job || !job.jobId) return { ok: false, reason: "job_id_required" };
  if (!JOB_TYPES.includes(job.type)) return { ok: false, reason: "job_type_not_allowlisted" };
  if ((job.tags || []).some((t) => PROHIBITED_TAGS.includes(t)))
    return { ok: false, reason: "prohibited_tag" };
  if (!job.signed) return { ok: false, reason: "unsigned_job" };
  if (!/^sha256:[0-9a-f]{64}$/.test(job.imageDigest || ""))
    return { ok: false, reason: "image_digest_not_pinned" }; // multi-arch manifest digest
  if (job.arches && !job.arches.every((a) => a === "any" || ARCHES.includes(a)))
    return { ok: false, reason: "job_arch_invalid" };
  if (!(job.estCpuMinutes > 0) || job.estCpuMinutes > 240) return { ok: false, reason: "cpu_estimate_out_of_range" };
  if (!(job.timeoutSec > 0) || job.timeoutSec > 3600) return { ok: false, reason: "timeout_out_of_range" };
  if ((job.outputMb ?? 0) > 512) return { ok: false, reason: "output_too_large" };
  if (job.network && job.network !== "none" && !Array.isArray(job.networkAllowlist))
    return { ok: false, reason: "network_needs_allowlist" };
  // TCC-protected surfaces are never requested, let alone granted.
  if (job.needsMic || job.needsCamera || job.needsScreen || job.needsHomeFiles || job.needsGpu || job.needsFullDisk)
    return { ok: false, reason: "device_capability_never_granted" };
  return { ok: true };
}

// env: live Mac state. thermalState mirrors NSProcessInfo.thermalState:
// nominal | fair | serious | critical. serious/critical = no new work.
export function eligibility(device, job, env = {}) {
  const reasons = [];
  const jv = validateJob(job);
  if (!jv.ok) reasons.push(jv.reason);
  else {
    const ac = archCompatibility(device, job);
    if (!ac.ok) reasons.push(ac.reason);
  }
  if (!device.consent) reasons.push("no_consent");
  else if (device.consent.version !== CONSENT_VERSION) reasons.push("reconsent_required");
  if (device.paused) reasons.push("paused_by_user");
  if (device.revoked) reasons.push("device_revoked");
  if (device.quarantined) reasons.push("quarantined");
  const c = device.caps;
  if (device.isLaptop && c.pluggedOnly && !env.plugged) reasons.push("not_plugged_in");
  if (device.isLaptop && !env.plugged && (env.batteryPct ?? 100) < c.batteryFloorPct)
    reasons.push("battery_below_floor");
  if (env.lowPowerMode) reasons.push("low_power_mode"); // owner told macOS to save power; obey
  if (env.thermalState === "serious" || env.thermalState === "critical")
    reasons.push("thermal_pressure");
  if ((env.idleMinutes ?? 0) < c.idleMinutesMin) reasons.push("user_active");
  if (env.foregroundActive) reasons.push("foreground_priority");
  if (env.screenSharing || env.onCall) reasons.push("foreground_priority"); // never compete with a call
  if (env.metered && !c.meteredAllowed) reasons.push("metered_connection");
  if (device.hoursUsedToday >= c.hoursPerDay) reasons.push("daily_hours_cap");
  if (device.networkUsedTodayMb + (job?.networkMb ?? 0) > c.networkMbPerDay) reasons.push("daily_network_cap");
  if (device.earnedTodayMm >= DAILY_EARN_CAP_MM) reasons.push("daily_earn_cap");
  if ((job?.ramMb ?? 0) > c.ramMb) reasons.push("job_ram_over_cap");
  if (c.schedule && env.localHour !== undefined) {
    const { startHour, endHour } = c.schedule;
    const inWindow = startHour <= endHour
      ? env.localHour >= startHour && env.localHour < endHour
      : env.localHour >= startHour || env.localHour < endHour;
    if (!inWindow) reasons.push("outside_schedule");
  }
  return { ok: reasons.length === 0, reasons };
}

// Sandbox: a disposable Linux microVM is the enforcement boundary on Mac
// (macOS has no cgroups; native caps alone are advisory). Apple Silicon:
// Virtualization.framework. Intel: Hypervisor.framework. Inside the VM the
// same rootless-container flags as Valley Linux apply. The agent itself is
// a signed+notarized universal app, Hardened Runtime, App Sandbox, running
// as a user LaunchAgent - never a root LaunchDaemon, never admin prompts.
export function sandboxSpec(job, device) {
  const caps = device.caps;
  const ac = archCompatibility(device, job);
  return {
    hypervisor: device.arch === "arm64" ? "Virtualization.framework" : "Hypervisor.framework",
    guestArch: ac.mode === "rosetta" ? "x86_64" : device.arch,
    rosetta: ac.mode === "rosetta",
    vCpus: Math.max(1, Math.round((caps.cpuPct / 100) * 4)), // scaled to host cores at launch
    memoryMb: caps.ramMb,
    diskMb: caps.diskMb,
    sharedFolders: [], // no home, no Documents, nothing - input/output via vsock blobs only
    network: job.network === "allowlist" ? "nat-allowlist" : "none",
    networkAllowlist: job.network === "allowlist" ? [...job.networkAllowlist] : [],
    devices: [], // no mic/camera/GPU/screen passthrough, ever
    qos: "background", // E-cores first on Apple Silicon; yields to foreground instantly
    nice: 10,
    sleepAssertion: caps.preventSleep ? "while-job-running-only" : "none",
    container: {
      imageDigest: job.imageDigest,
      readOnlyRoot: true, capDrop: "ALL", noNewPrivileges: true,
      pidsLimit: 256, tmpfsNoexec: true,
    },
    timeoutSec: job.timeoutSec,
    killOn: ["user_input", "unplug", "thermal_pressure", "low_power_mode", "pause", "revoke", "timeout"],
    checkpointEverySec: 60,
  };
}

export function estimateEarnMm(job, device) {
  const ac = archCompatibility(device, job);
  const perf = ac.ok && ac.perfFactor ? ac.perfFactor : 1;
  const cpuHours = (job.estCpuMinutes / 60) * (device.caps.cpuPct / 100) * perf;
  return Math.floor(cpuHours * RATE_MM_PER_CPU_HOUR);
}

// Verification: floating-point/render output can differ between arm64 and
// x86_64, so quorum is counted within an arch class unless the job declares
// canonical (arch-independent) output. Trusted device + spot-check as usual.
export function verifyResults(submissions, { canonicalOutput = false } = {}) {
  const groups = new Map();
  for (const s of submissions) {
    const key = canonicalOutput ? s.resultHash : `${s.arch}:${s.resultHash}`;
    if (!groups.has(key)) groups.set(key, { hash: s.resultHash, devices: new Set() });
    groups.get(key).devices.add(s.deviceId);
  }
  for (const g of groups.values()) {
    if (g.devices.size >= 2) return { verified: true, resultHash: g.hash, method: "quorum_2_same_arch" };
  }
  const trusted = submissions.find((s) => s.reputation >= 0.95 && s.spotCheckPassed);
  if (trusted) return { verified: true, resultHash: trusted.resultHash, method: "trusted_spot_check" };
  return { verified: false, method: "awaiting_quorum" };
}

export function balanceMm(device) {
  return device.ledger.reduce((sum, e) => sum + e.amountMm, 0);
}

export function settle(device, { entryId, job, grossChargeMm, verified }) {
  if (device.ledger.some((e) => e.entryId === entryId))
    return { ok: true, duplicate: true, creditedMm: 0 };
  if (!verified) return { ok: false, reason: "unverified_no_credit" };
  const earned = estimateEarnMm(job, device);
  const shareCap = Math.floor((grossChargeMm ?? Infinity) * CONTRIBUTOR_SHARE_CAP);
  const dailyRoom = DAILY_EARN_CAP_MM - device.earnedTodayMm;
  const creditedMm = Math.max(0, Math.min(earned, shareCap, dailyRoom));
  device.ledger.push({ entryId, jobId: job.jobId, amountMm: creditedMm, kind: "swarm_credit", at: Date.now() });
  device.earnedTodayMm += creditedMm;
  return { ok: true, creditedMm, cappedBy: creditedMm === earned ? null
    : creditedMm === shareCap ? "contributor_share_cap" : "daily_earn_cap" };
}

export function recordMismatch(device) {
  device.reputation = Math.max(0, +(device.reputation - 0.2).toFixed(2));
  if (device.reputation < 0.6) device.quarantined = true; // human review, never auto-ban
  return { reputation: device.reputation, quarantined: device.quarantined };
}
