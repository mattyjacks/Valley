import assert from "node:assert";
import {
  createMacDevice, grantConsent, revokeConsent, pauseSwarm, setCaps,
  validateJob, archCompatibility, eligibility, sandboxSpec,
  estimateEarnMm, verifyResults, settle, balanceMm, recordMismatch,
  CONSENT_VERSION,
} from "./mac-swarm.js";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log(`ok ${n} - ${name}`); };
const DIGEST = "sha256:" + "a".repeat(64);
const job = (over = {}) => ({
  jobId: "j1", type: "web-build", signed: true, imageDigest: DIGEST,
  arches: ["arm64", "x86_64"], estCpuMinutes: 60, timeoutSec: 1800,
  outputMb: 100, network: "none", ramMb: 1024, ...over,
});
const mac = (over = {}) => createMacDevice({
  deviceId: "mac1", accountId: "acct1", arch: "arm64", chip: "M2", ramMb: 16384, ...over,
});
const consented = (over = {}) => {
  const d = mac(over);
  assert.equal(grantConsent(d, { ownerAttested: true }).ok, true);
  return d;
};
const idleEnv = { plugged: true, batteryPct: 100, idleMinutes: 30, thermalState: "nominal", localHour: 14 };

t("off by default: no consent = no jobs", () => {
  const d = mac();
  assert.equal(eligibility(d, job(), idleEnv).ok, false);
  assert.ok(eligibility(d, job(), idleEnv).reasons.includes("no_consent"));
});
t("consent needs attestation + current version; MDM Macs blocked", () => {
  assert.equal(grantConsent(mac(), {}).reason, "owner_attestation_required");
  assert.equal(grantConsent(mac(), { ownerAttested: true, version: "old" }).reason, "stale_consent_version");
  assert.equal(grantConsent(mac({ managedByMdm: true }), { ownerAttested: true }).reason, "managed_device_blocked");
  assert.equal(consented().consent.version, CONSENT_VERSION);
});
t("revoke keeps credits, pause blocks", () => {
  const d = consented();
  settle(d, { entryId: "e1", job: job(), grossChargeMm: 1_000_000, verified: true });
  const before = balanceMm(d);
  assert.ok(before > 0);
  pauseSwarm(d, true);
  assert.ok(eligibility(d, job(), idleEnv).reasons.includes("paused_by_user"));
  assert.equal(revokeConsent(d).earnedKeptMm, before);
});
t("hard caps enforced, RAM never over half device", () => {
  const d = consented();
  assert.equal(setCaps(d, { cpuPct: 90 }).ok, false);
  assert.equal(setCaps(d, { ramMb: 8192 }).ok, true); // exactly half of 16GB
  assert.equal(setCaps(mac({ ramMb: 8192 }), { ramMb: 8192 }).reason, "ram_cap_over_half_device");
});
t("arch routing: native both, arm64-only never on Intel", () => {
  const intel = consented({ arch: "x86_64", chip: "i7" });
  assert.equal(archCompatibility(intel, job()).mode, "native");
  assert.equal(archCompatibility(intel, job({ arches: ["arm64"] })).reason, "arch_incompatible");
  assert.equal(archCompatibility(consented(), job({ arches: ["any"] })).mode, "native");
});
t("Rosetta needs job permission AND owner opt-in", () => {
  const intelJob = job({ arches: ["x86_64"], rosettaOk: true });
  assert.equal(archCompatibility(consented(), intelJob).reason, "rosetta_not_opted_in");
  const d = consented(); setCaps(d, { allowRosetta: true });
  const ac = archCompatibility(d, intelJob);
  assert.equal(ac.mode, "rosetta"); assert.equal(ac.perfFactor, 0.7);
  assert.equal(archCompatibility(d, job({ arches: ["x86_64"] })).reason, "rosetta_not_allowed_by_job");
});
t("job validation: allowlist, signed, digest, TCC surfaces refused", () => {
  assert.equal(validateJob(job({ type: "mining" })).ok, false);
  assert.equal(validateJob(job({ signed: false })).reason, "unsigned_job");
  assert.equal(validateJob(job({ imageDigest: "latest" })).reason, "image_digest_not_pinned");
  assert.equal(validateJob(job({ needsScreen: true })).reason, "device_capability_never_granted");
  assert.equal(validateJob(job({ needsFullDisk: true })).reason, "device_capability_never_granted");
  assert.equal(validateJob(job({ tags: ["crypto-mining"] })).reason, "prohibited_tag");
});
t("Mac env gates: plugged, battery, Low Power, thermal, call, metered", () => {
  const d = consented();
  const r = (env) => eligibility(d, job(), { ...idleEnv, ...env }).reasons;
  assert.ok(r({ plugged: false }).includes("not_plugged_in"));
  assert.ok(r({ lowPowerMode: true }).includes("low_power_mode"));
  assert.ok(r({ thermalState: "serious" }).includes("thermal_pressure"));
  assert.ok(r({ thermalState: "critical" }).includes("thermal_pressure"));
  assert.equal(eligibility(d, job(), { ...idleEnv, thermalState: "fair" }).ok, true);
  assert.ok(r({ onCall: true }).includes("foreground_priority"));
  assert.ok(r({ metered: true }).includes("metered_connection"));
  assert.ok(r({ idleMinutes: 1 }).includes("user_active"));
});
t("desktop Mac (no battery) skips plugged gate", () => {
  const d = consented({ isLaptop: false, chip: "M4" });
  assert.equal(eligibility(d, job(), { ...idleEnv, plugged: false, batteryPct: 0 }).ok, true);
});
t("overnight schedule window", () => {
  const d = consented(); setCaps(d, { schedule: { startHour: 22, endHour: 7 } });
  assert.equal(eligibility(d, job(), { ...idleEnv, localHour: 23 }).ok, true);
  assert.ok(eligibility(d, job(), { ...idleEnv, localHour: 12 }).reasons.includes("outside_schedule"));
});
t("sandbox spec: microVM, no shared folders/devices, background QoS", () => {
  const s = sandboxSpec(job(), consented());
  assert.equal(s.hypervisor, "Virtualization.framework");
  assert.deepEqual(s.sharedFolders, []); assert.deepEqual(s.devices, []);
  assert.equal(s.network, "none"); assert.equal(s.qos, "background");
  assert.equal(s.sleepAssertion, "none");
  const intel = sandboxSpec(job(), consented({ arch: "x86_64" }));
  assert.equal(intel.hypervisor, "Hypervisor.framework");
});
t("earn math matches ValleyBook rate; Rosetta discounted", () => {
  assert.equal(estimateEarnMm(job(), consented()), 5000); // 60min at 50% = 5,000 mM
  const d = consented(); setCaps(d, { allowRosetta: true });
  assert.equal(estimateEarnMm(job({ arches: ["x86_64"], rosettaOk: true }), d), 3500);
});
t("quorum within arch class; canonical output crosses arch", () => {
  const cross = [
    { deviceId: "a", arch: "arm64", resultHash: "h", reputation: 0.8 },
    { deviceId: "b", arch: "x86_64", resultHash: "h", reputation: 0.8 },
  ];
  assert.equal(verifyResults(cross).verified, false); // FP output may differ by arch
  assert.equal(verifyResults(cross, { canonicalOutput: true }).verified, true);
  const same = cross.map((s) => ({ ...s, arch: "arm64" }));
  assert.equal(verifyResults(same).method, "quorum_2_same_arch");
});
t("settle: verified only, share cap, idempotent replay", () => {
  const d = consented();
  assert.equal(settle(d, { entryId: "x", job: job(), grossChargeMm: 1_000_000, verified: false }).ok, false);
  const s = settle(d, { entryId: "x", job: job(), grossChargeMm: 4000, verified: true });
  assert.equal(s.creditedMm, 2000); assert.equal(s.cappedBy, "contributor_share_cap");
  assert.equal(settle(d, { entryId: "x", job: job(), grossChargeMm: 4000, verified: true }).duplicate, true);
});
t("mismatch drops reputation to quarantine, never auto-ban", () => {
  const d = consented();
  recordMismatch(d); recordMismatch(d);
  const r = recordMismatch(d);
  assert.equal(r.quarantined, true); assert.equal(d.revoked, false);
});

console.log(`\n${n}/${n} tests pass`);
