// ValleyBook Swarm - opt-in compute prototype (local batch, no deploy)
// Pure JS, no dependencies. All money in Micro Money: 1,000,000 mM = $1.
// Core rule: OFF by default. No consent record = no jobs, ever.

export const MM_PER_DOLLAR = 1_000_000;
export const CONSENT_VERSION = "swarm-consent-v1-2026-12-20";

// Contributor rate: 10,000 mM (=1 cent) per verified CPU-hour at 100% of 1 core.
// Honest small money: a ValleyBook capped at 50% CPU, 8 idle plugged hours/day
// earns ~4 cents/day in credits. Credits offset Valley quota; not cash wages.
export const RATE_MM_PER_CPU_HOUR = 10_000;
export const CONTRIBUTOR_SHARE_CAP = 0.5; // of requester gross charge (2x model)
export const DAILY_EARN_CAP_MM = 500_000; // 50 cents/day/device anti-farm cap

export const JOB_TYPES = Object.freeze([
  "web-build",        // Next.js / Vite / Astro / static builds
  "test-run",         // sandboxed test suites
  "render-frames",    // Blender Eevee frame chunks / Babylon capture
  "transcode",        // ffmpeg video/audio transcode
  "embeddings",       // text embedding batches
  "stt-batch",        // speech-to-text batch (consented content only)
  "tts-batch",        // text-to-speech batch
  "image-batch",      // resize / convert / thumbnail
  "horde-verify",     // redundant verification of Horde/microtask results
]);

export const PROHIBITED_TAGS = Object.freeze([
  "crypto-mining", "password-cracking", "spam", "ddos", "scraping-tos-violation",
  "credential-stuffing", "malware", "adult", "gambling", "firearms",
  "surveillance", "personal-data", "proxy-exit-node",
]);

export const DEFAULT_CAPS = Object.freeze({
  cpuPct: 50,            // % of total CPU, hard max 80
  ramMb: 1024,           // hard max 4096, and never >50% device RAM (checked at enroll)
  diskMb: 2048,
  networkMbPerDay: 500,
  hoursPerDay: 8,
  batteryFloorPct: 80,   // only run on battery above this; default plugged-only below
  pluggedOnly: true,
  idleMinutesMin: 5,     // user idle before starting; yields instantly on input
  tempCeilingC: 85,
  meteredAllowed: false, // never burn metered/hotspot data by default
  schedule: null,         // null = any time caps allow; or {startHour, endHour} local
});

const HARD_CAPS = { cpuPct: 80, ramMb: 4096, diskMb: 8192, networkMbPerDay: 5000, hoursPerDay: 16 };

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

export function createDevice({ deviceId, accountId, tier = "standard", ramMb = 8192, board = "unknown" }) {
  if (!deviceId || !accountId) throw new Error("deviceId and accountId required");
  return {
    deviceId, accountId, tier, ramMb, board,
    consent: null,          // null = never consented = OFF
    paused: false,
    revoked: false,
    caps: { ...DEFAULT_CAPS },
    reputation: 1.0,        // 0..1, drops on mismatched results
    quarantined: false,
    earnedTodayMm: 0,
    networkUsedTodayMb: 0,
    hoursUsedToday: 0,
    ledger: [],             // append-only, idempotent by entry id
  };
}

// Consent is explicit, versioned, scoped. Terms change => version bump => re-consent.
export function grantConsent(device, { version = CONSENT_VERSION, scopes = ["compute"], ownerAttested = false, now = Date.now() } = {}) {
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

export function revokeConsent(device) { // instant, one tap, no penalty, earned credits kept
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

export function validateJob(job) {
  if (!job || !job.jobId) return { ok: false, reason: "job_id_required" };
  if (!JOB_TYPES.includes(job.type)) return { ok: false, reason: "job_type_not_allowlisted" };
  if ((job.tags || []).some((t) => PROHIBITED_TAGS.includes(t)))
    return { ok: false, reason: "prohibited_tag" };
  if (!job.signed) return { ok: false, reason: "unsigned_job" }; // GiveGigs-signed manifest only
  if (!/^sha256:[0-9a-f]{64}$/.test(job.imageDigest || ""))
    return { ok: false, reason: "image_digest_not_pinned" };
  if (!(job.estCpuMinutes > 0) || job.estCpuMinutes > 240) return { ok: false, reason: "cpu_estimate_out_of_range" };
  if (!(job.timeoutSec > 0) || job.timeoutSec > 3600) return { ok: false, reason: "timeout_out_of_range" };
  if ((job.outputMb ?? 0) > 512) return { ok: false, reason: "output_too_large" };
  if (job.network && job.network !== "none" && !Array.isArray(job.networkAllowlist))
    return { ok: false, reason: "network_needs_allowlist" };
  if (job.needsMic || job.needsCamera || job.needsHomeFiles || job.needsGpu)
    return { ok: false, reason: "device_capability_never_granted" };
  return { ok: true };
}

// env: live device state at scheduling time
export function eligibility(device, job, env = {}) {
  const reasons = [];
  const jv = validateJob(job);
  if (!jv.ok) reasons.push(jv.reason);
  if (!device.consent) reasons.push("no_consent");
  else if (device.consent.version !== CONSENT_VERSION) reasons.push("reconsent_required");
  if (device.paused) reasons.push("paused_by_user");
  if (device.revoked) reasons.push("device_revoked");
  if (device.quarantined) reasons.push("quarantined");
  const c = device.caps;
  if (c.pluggedOnly && !env.plugged) reasons.push("not_plugged_in");
  if (!env.plugged && (env.batteryPct ?? 100) < c.batteryFloorPct) reasons.push("battery_below_floor");
  if ((env.idleMinutes ?? 0) < c.idleMinutesMin) reasons.push("user_active");
  if (env.foregroundActive) reasons.push("foreground_priority");
  if ((env.tempC ?? 0) >= c.tempCeilingC) reasons.push("thermal_ceiling");
  if (env.metered && !c.meteredAllowed) reasons.push("metered_connection");
  if (device.hoursUsedToday >= c.hoursPerDay) reasons.push("daily_hours_cap");
  if (device.networkUsedTodayMb + (job?.networkMb ?? 0) > c.networkMbPerDay) reasons.push("daily_network_cap");
  if (device.earnedTodayMm >= DAILY_EARN_CAP_MM) reasons.push("daily_earn_cap");
  if ((job?.ramMb ?? 0) > c.ramMb) reasons.push("job_ram_over_cap");
  if (c.schedule && env.localHour !== undefined) {
    const { startHour, endHour } = c.schedule;
    const inWindow = startHour <= endHour
      ? env.localHour >= startHour && env.localHour < endHour
      : env.localHour >= startHour || env.localHour < endHour; // overnight window
    if (!inWindow) reasons.push("outside_schedule");
  }
  return { ok: reasons.length === 0, reasons };
}

// Sandbox spec: rootless Podman (bubblewrap fallback on Valley Linux).
// No home, no devices, no network by default, read-only root, hard cgroup caps.
export function sandboxSpec(job, caps) {
  const args = [
    "podman", "run", "--rm",
    "--network", job.network === "allowlist" ? "slirp4netns" : "none",
    "--read-only",
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "--pids-limit", "256",
    "--memory", `${caps.ramMb}m`,
    "--cpus", String(Math.max(0.1, caps.cpuPct / 100)),
    "--tmpfs", "/tmp:size=256m,noexec,nosuid,nodev",
    "--userns", "keep-id",
    "--device", "/dev/null", // explicit: no mic/camera/GPU passthrough, ever
    "-v", "swarm-input:/input:ro",
    "-v", "swarm-output:/output:rw",
    job.imageDigest,
  ];
  return {
    args,
    networkAllowlist: job.network === "allowlist" ? [...job.networkAllowlist] : [],
    timeoutSec: job.timeoutSec,
    killOn: ["user_input", "unplug", "thermal_ceiling", "pause", "revoke", "timeout"],
    checkpointEverySec: 60, // long jobs resume elsewhere instead of holding the device
  };
}

export function estimateEarnMm(job, caps) {
  const cpuHours = (job.estCpuMinutes / 60) * (caps.cpuPct / 100);
  return Math.floor(cpuHours * RATE_MM_PER_CPU_HOUR);
}

// Verification: 2 matching result hashes from distinct devices, or trusted
// device (reputation >= 0.95) + spot-check pass. Mismatch => quarantine review,
// never auto-ban, no credits for unverified work.
export function verifyResults(submissions) {
  const byHash = new Map();
  for (const s of submissions) {
    if (!byHash.has(s.resultHash)) byHash.set(s.resultHash, new Set());
    byHash.get(s.resultHash).add(s.deviceId);
  }
  for (const [hash, devices] of byHash) {
    if (devices.size >= 2) return { verified: true, resultHash: hash, method: "quorum_2" };
  }
  const trusted = submissions.find((s) => s.reputation >= 0.95 && s.spotCheckPassed);
  if (trusted) return { verified: true, resultHash: trusted.resultHash, method: "trusted_spot_check" };
  return { verified: false, method: "awaiting_quorum" };
}

export function balanceMm(device) {
  return device.ledger.reduce((sum, e) => sum + e.amountMm, 0);
}

// Settle verified work only. Idempotent by entry id (replay-safe).
export function settle(device, { entryId, job, grossChargeMm, verified }) {
  if (device.ledger.some((e) => e.entryId === entryId))
    return { ok: true, duplicate: true, creditedMm: 0 };
  if (!verified) return { ok: false, reason: "unverified_no_credit" };
  const earned = estimateEarnMm(job, device.caps);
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
  if (device.reputation < 0.6) device.quarantined = true; // human review, not auto-ban
  return { reputation: device.reputation, quarantined: device.quarantined };
}
