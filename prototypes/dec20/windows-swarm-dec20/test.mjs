import assert from "node:assert";
import {
  detectRuntime, installPlan, createWindowsDevice, grantWindowsConsent,
  eligibilityWindows, sandboxSpecWindows, canOffload, estimateEarnMm,
  settle, balanceMm, revokeConsent, pauseSwarm, DEFAULT_CAPS,
} from "./windows-swarm.js";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

const buildJob = { jobId: "j1", type: "web-build", signed: true,
  imageDigest: "sha256:" + "b".repeat(64), estCpuMinutes: 60,
  timeoutSec: 1800, outputMb: 50, ramMb: 512, network: "none", networkMb: 10 };
const imgJob = { ...buildJob, jobId: "j2", type: "image-batch" };
const goodEnv = { plugged: true, batteryPct: 100, idleMinutes: 30, tempC: 55,
  metered: false, localHour: 14, diskFreeMb: 50000 };
const wslProbe = { os: "windows", build: 26100, arch: "x64",
  virtualizationEnabled: true, wslVersion: 2, swarmDistroInstalled: true,
  containerEngine: "podman" };
const nativeProbe = { os: "windows", build: 26100, arch: "x64",
  virtualizationEnabled: false, wslVersion: 0, swarmDistroInstalled: false };
const mkWsl = () => createWindowsDevice({ deviceId: "win-1", accountId: "a1", probe: wslProbe });
const mkNative = () => createWindowsDevice({ deviceId: "win-2", accountId: "a1", probe: nativeProbe });
const consent = (d) => grantWindowsConsent(d, { ownerAttested: true, notManagedAttested: true });

t("WSL2 detected when build/virt/distro/podman ready", () => {
  assert.equal(detectRuntime(wslProbe).runtime, "wsl2");
  assert.ok(detectRuntime(wslProbe).jobTypes.includes("web-build"));
});
t("native fallback when virtualization off, light lanes only", () => {
  const d = detectRuntime(nativeProbe);
  assert.equal(d.runtime, "native");
  assert.ok(d.reasons.includes("virtualization_off"));
  assert.ok(!d.jobTypes.includes("web-build"));
  assert.ok(d.jobTypes.includes("image-batch"));
});
t("managed / S-mode / non-Windows unsupported", () => {
  assert.equal(detectRuntime({ ...wslProbe, managedDevice: true }).runtime, "unsupported");
  assert.equal(detectRuntime({ ...wslProbe, sMode: true }).runtime, "unsupported");
  assert.equal(detectRuntime({ os: "linux" }).runtime, "unsupported");
});
t("ARM64 Windows is native-light, never WSL2 x86 images", () => {
  const d = detectRuntime({ ...wslProbe, arch: "arm64" });
  assert.equal(d.runtime, "native");
  assert.ok(d.reasons.includes("arm64_native_light_only"));
});
t("install never silent; WSL2 upgrade optional + explicit yes + admin flagged", () => {
  const p = installPlan(nativeProbe);
  assert.equal(p.silentInstall, false);
  const wsl = p.steps.find((s) => s.step === "wsl_install_no_distribution");
  assert.ok(wsl.optional && wsl.requiresExplicitYes && wsl.admin && wsl.reboot);
  assert.ok(p.steps.filter((s) => !s.optional).every((s) => !s.admin));
  assert.ok(installPlan(wslProbe).steps.every((s) => !s.admin && !s.reboot));
});
t("off by default: no consent, no jobs (core + windows)", () => {
  const d = mkWsl();
  const r = eligibilityWindows(d, buildJob, goodEnv);
  assert.ok(r.reasons.includes("no_consent") && r.reasons.includes("no_windows_consent"));
});
t("windows consent needs owner + not-managed attestation, grants no admin/WSL", () => {
  const d = mkWsl();
  assert.equal(grantWindowsConsent(d, { ownerAttested: true }).reason,
    "not_managed_attestation_required");
  assert.equal(grantWindowsConsent(d, { notManagedAttested: true }).reason,
    "owner_attestation_required");
  assert.equal(consent(d).ok, true);
  assert.equal(d.windowsConsent.adminConsented, false);
  assert.equal(d.windowsConsent.wslInstallConsented, false);
  assert.equal(eligibilityWindows(d, buildJob, goodEnv).ok, true);
});
t("native device refused Linux build jobs, accepts image batch", () => {
  const d = mkNative(); consent(d);
  assert.ok(eligibilityWindows(d, buildJob, goodEnv).reasons
    .includes("job_not_supported_on_native"));
  assert.equal(eligibilityWindows(d, imgJob, goodEnv).ok, true);
  assert.equal(canOffload(d, buildJob), false);
  assert.equal(canOffload(d, imgJob), true);
  assert.equal(canOffload(mkWsl(), buildJob), true);
});
t("windows gates: presentation/fullscreen/battery saver/update/call", () => {
  const d = mkWsl(); consent(d);
  for (const [env, reason] of [
    [{ presentationMode: true }, "presentation_mode"],
    [{ fullscreenApp: true }, "fullscreen_app"],
    [{ batterySaver: true }, "battery_saver_on"],
    [{ windowsUpdateInstalling: true }, "windows_update_installing"],
    [{ onCall: true }, "on_call"],
    [{ rebootPending: true, rebootWithinMinutes: 10 }, "reboot_imminent"],
    [{ cpuPressurePct: 95 }, "cpu_pressure_high"],
    [{ memoryPressurePct: 95 }, "memory_pressure_high"],
    [{ diskFreeMb: 1000 }, "disk_free_low"],
  ]) assert.ok(eligibilityWindows(d, buildJob, { ...goodEnv, ...env }).reasons.includes(reason), reason);
  // distant reboot does not block; locked screen is fine
  assert.equal(eligibilityWindows(d, buildJob,
    { ...goodEnv, rebootPending: true, rebootWithinMinutes: 600, screenLocked: true }).ok, true);
});
t("core caps still bind: unplugged/idle/metered/pause", () => {
  const d = mkWsl(); consent(d);
  assert.ok(eligibilityWindows(d, buildJob, { ...goodEnv, plugged: false })
    .reasons.includes("not_plugged_in"));
  assert.ok(eligibilityWindows(d, buildJob, { ...goodEnv, idleMinutes: 0 })
    .reasons.includes("user_active"));
  assert.ok(eligibilityWindows(d, buildJob, { ...goodEnv, metered: true })
    .reasons.includes("metered_connection"));
  pauseSwarm(d, true);
  assert.ok(eligibilityWindows(d, buildJob, goodEnv).reasons.includes("paused_by_user"));
});
t("WSL2 sandbox: automount/interop/GUI/localhost off, VM capped, podman inside", () => {
  const s = sandboxSpecWindows(buildJob, DEFAULT_CAPS, "wsl2");
  assert.equal(s.wslConf.automount, false);
  assert.equal(s.wslConf.interop, false);
  assert.equal(s.wslConf.guiApplications, false);
  assert.equal(s.wslConf.localhostForwarding, false);
  assert.equal(s.wslConfig.swapMb, 0);
  assert.ok(s.wslConfig.memoryMb <= DEFAULT_CAPS.ramMb + 512);
  const a = s.inner.args.join(" ");
  assert.ok(a.includes("--network none") && a.includes("--cap-drop ALL"));
  assert.ok(!a.includes("/mnt/c") && !a.includes("/home"));
  assert.ok(s.killOn.includes("sleep") && s.killOn.includes("revoke"));
});
t("native sandbox: AppContainer no caps, Job Object caps, deny outbound", () => {
  const s = sandboxSpecWindows(imgJob, DEFAULT_CAPS, "native");
  assert.equal(s.appContainer.lowIntegrity, true);
  assert.deepEqual(s.appContainer.capabilities, []);
  assert.equal(s.jobObject.killOnClose, true);
  assert.equal(s.jobObject.cpuRatePct, 50);
  assert.equal(s.jobObject.workingSetMb, 1024);
  assert.equal(s.firewall.outbound, "deny_all");
  assert.ok(s.killOn.includes("user_input"));
});
t("credits same honest rate; settle verified-only idempotent; revoke keeps", () => {
  const d = mkWsl(); consent(d);
  assert.equal(estimateEarnMm(buildJob, DEFAULT_CAPS), 5000); // 60m @50% = 0.5c
  assert.equal(settle(d, { entryId: "e1", job: buildJob, grossChargeMm: 1e6, verified: false }).ok, false);
  assert.equal(settle(d, { entryId: "e1", job: buildJob, grossChargeMm: 1e6, verified: true }).creditedMm, 5000);
  assert.equal(settle(d, { entryId: "e1", job: buildJob, grossChargeMm: 1e6, verified: true }).duplicate, true);
  assert.equal(revokeConsent(d).earnedKeptMm, 5000);
  assert.equal(balanceMm(d), 5000);
});
t("prohibited/unsigned jobs refused on windows too", () => {
  const d = mkWsl(); consent(d);
  assert.equal(canOffload(d, { ...buildJob, signed: false }), false);
  assert.ok(eligibilityWindows(d, { ...buildJob, tags: ["crypto-mining"] }, goodEnv)
    .reasons.includes("prohibited_tag"));
});

console.log(`\n${n}/${n} tests pass`);
