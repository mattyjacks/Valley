import assert from "node:assert";
import {
  createDevice, grantConsent, revokeConsent, pauseSwarm, setCaps,
  validateJob, eligibility, sandboxSpec, estimateEarnMm,
  verifyResults, settle, balanceMm, recordMismatch, DEFAULT_CAPS,
} from "./swarm.js";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

const job = {
  jobId: "job-1", type: "web-build", signed: true,
  imageDigest: "sha256:" + "a".repeat(64),
  estCpuMinutes: 60, timeoutSec: 1800, outputMb: 50, ramMb: 512, network: "none", networkMb: 10,
};
const goodEnv = { plugged: true, batteryPct: 100, idleMinutes: 30, tempC: 55, metered: false, localHour: 14 };
const mk = () => createDevice({ deviceId: "vb-001", accountId: "acct-1", ramMb: 8192 });

t("off by default: no consent, no jobs", () => {
  const d = mk();
  assert.equal(d.consent, null);
  assert.ok(eligibility(d, job, goodEnv).reasons.includes("no_consent"));
});
t("consent requires owner attestation + current version", () => {
  const d = mk();
  assert.equal(grantConsent(d, {}).reason, "owner_attestation_required");
  assert.equal(grantConsent(d, { ownerAttested: true, version: "old" }).reason, "stale_consent_version");
  assert.equal(grantConsent(d, { ownerAttested: true }).ok, true);
  assert.equal(eligibility(d, job, goodEnv).ok, true);
});
t("revoke is instant and keeps earned credits", () => {
  const d = mk(); grantConsent(d, { ownerAttested: true });
  settle(d, { entryId: "e1", job, grossChargeMm: 1_000_000, verified: true });
  const before = balanceMm(d); assert.ok(before > 0);
  const r = revokeConsent(d);
  assert.equal(r.earnedKeptMm, before);
  assert.ok(eligibility(d, job, goodEnv).reasons.includes("no_consent"));
});
t("pause blocks jobs, resume restores", () => {
  const d = mk(); grantConsent(d, { ownerAttested: true });
  pauseSwarm(d, true);
  assert.ok(eligibility(d, job, goodEnv).reasons.includes("paused_by_user"));
  pauseSwarm(d, false);
  assert.equal(eligibility(d, job, goodEnv).ok, true);
});
t("caps hard limits enforced", () => {
  const d = mk();
  assert.equal(setCaps(d, { cpuPct: 100 }).ok, false);
  assert.equal(setCaps(d, { cpuPct: 80 }).ok, true);
  assert.equal(setCaps(d, { ramMb: 8192 }).ok, false); // over hard cap + half device
  const small = createDevice({ deviceId: "vb-2", accountId: "a", ramMb: 4096 });
  assert.equal(setCaps(small, { ramMb: 4096 }).reason, "ram_cap_over_half_device");
});
t("plugged-only, battery floor, idle, thermal, metered gates", () => {
  const d = mk(); grantConsent(d, { ownerAttested: true });
  assert.ok(eligibility(d, job, { ...goodEnv, plugged: false }).reasons.includes("not_plugged_in"));
  setCaps(d, { pluggedOnly: false });
  assert.ok(eligibility(d, job, { ...goodEnv, plugged: false, batteryPct: 50 }).reasons.includes("battery_below_floor"));
  assert.ok(eligibility(d, job, { ...goodEnv, idleMinutes: 1 }).reasons.includes("user_active"));
  assert.ok(eligibility(d, job, { ...goodEnv, tempC: 90 }).reasons.includes("thermal_ceiling"));
  assert.ok(eligibility(d, job, { ...goodEnv, metered: true }).reasons.includes("metered_connection"));
  assert.ok(eligibility(d, job, { ...goodEnv, foregroundActive: true }).reasons.includes("foreground_priority"));
});
t("schedule window incl overnight", () => {
  const d = mk(); grantConsent(d, { ownerAttested: true });
  setCaps(d, { schedule: { startHour: 22, endHour: 7 } });
  assert.equal(eligibility(d, job, { ...goodEnv, localHour: 23 }).ok, true);
  assert.equal(eligibility(d, job, { ...goodEnv, localHour: 3 }).ok, true);
  assert.ok(eligibility(d, job, { ...goodEnv, localHour: 12 }).reasons.includes("outside_schedule"));
});
t("daily hours/network/earn caps", () => {
  const d = mk(); grantConsent(d, { ownerAttested: true });
  d.hoursUsedToday = 8;
  assert.ok(eligibility(d, job, goodEnv).reasons.includes("daily_hours_cap"));
  d.hoursUsedToday = 0; d.networkUsedTodayMb = 495;
  assert.ok(eligibility(d, job, goodEnv).reasons.includes("daily_network_cap"));
});
t("job allowlist + prohibited + signing + digest pin", () => {
  assert.equal(validateJob({ ...job, type: "crypto-mining" }).ok, false);
  assert.equal(validateJob({ ...job, tags: ["spam"] }).reason, "prohibited_tag");
  assert.equal(validateJob({ ...job, signed: false }).reason, "unsigned_job");
  assert.equal(validateJob({ ...job, imageDigest: "ubuntu:latest" }).reason, "image_digest_not_pinned");
  assert.equal(validateJob({ ...job, needsCamera: true }).reason, "device_capability_never_granted");
  assert.equal(validateJob({ ...job, needsHomeFiles: true }).ok, false);
  assert.equal(validateJob(job).ok, true);
});
t("sandbox: no network, read-only, cap-drop, no devices, cgroup caps", () => {
  const s = sandboxSpec(job, DEFAULT_CAPS);
  const a = s.args.join(" ");
  assert.ok(a.includes("--network none"));
  assert.ok(a.includes("--read-only") && a.includes("--cap-drop ALL"));
  assert.ok(a.includes("no-new-privileges") && a.includes("--pids-limit 256"));
  assert.ok(a.includes("--memory 1024m") && a.includes("--cpus 0.5"));
  assert.ok(!a.includes("/dev/video") && !a.includes("/home"));
  assert.ok(s.killOn.includes("user_input") && s.killOn.includes("revoke"));
});
t("earn estimate honest math: 60min at 50% = 5000 mM = 0.5 cent", () => {
  assert.equal(estimateEarnMm(job, DEFAULT_CAPS), 5000);
});
t("quorum verification needs 2 distinct devices", () => {
  assert.equal(verifyResults([{ deviceId: "a", resultHash: "h" }]).verified, false);
  assert.equal(verifyResults([
    { deviceId: "a", resultHash: "h" }, { deviceId: "a", resultHash: "h" },
  ]).verified, false);
  assert.equal(verifyResults([
    { deviceId: "a", resultHash: "h" }, { deviceId: "b", resultHash: "h" },
  ]).method, "quorum_2");
  assert.equal(verifyResults([
    { deviceId: "a", resultHash: "h", reputation: 0.99, spotCheckPassed: true },
  ]).method, "trusted_spot_check");
});
t("settle: verified only, share cap, idempotent replay", () => {
  const d = mk(); grantConsent(d, { ownerAttested: true });
  assert.equal(settle(d, { entryId: "x", job, grossChargeMm: 1_000_000, verified: false }).ok, false);
  const r = settle(d, { entryId: "x", job, grossChargeMm: 4000, verified: true });
  assert.equal(r.creditedMm, 2000); // 50% of gross beats 5000 earned
  assert.equal(r.cappedBy, "contributor_share_cap");
  const replay = settle(d, { entryId: "x", job, grossChargeMm: 4000, verified: true });
  assert.equal(replay.duplicate, true);
  assert.equal(balanceMm(d), 2000);
});
t("mismatch drops reputation, quarantine not auto-ban", () => {
  const d = mk();
  recordMismatch(d); recordMismatch(d);
  const r = recordMismatch(d);
  assert.equal(r.quarantined, true);
  grantConsent(d, { ownerAttested: true });
  assert.ok(eligibility(d, job, goodEnv).reasons.includes("quarantined"));
});

console.log(`\n${n}/${n} tests pass`);
