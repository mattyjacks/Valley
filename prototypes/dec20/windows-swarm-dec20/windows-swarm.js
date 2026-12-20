// Valley Swarm for Windows laptops - opt-in offload agent prototype.
// Local batch only, no deploy/install/spend. Reuses ValleyBook swarm core:
// OFF by default, versioned consent, caps, allowlisted signed jobs, credits.
// Windows adds runtime selection (WSL2 preferred, native fallback), Windows
// power/session gates, and sandbox specs. Nothing here executes on Windows;
// specs are plans for the signed native agent to enforce.

import {
  createDevice, grantConsent, revokeConsent, pauseSwarm, setCaps,
  validateJob, eligibility, sandboxSpec, estimateEarnMm, verifyResults,
  settle, balanceMm, recordMismatch, DEFAULT_CAPS, CONSENT_VERSION,
  RATE_MM_PER_CPU_HOUR, DAILY_EARN_CAP_MM,
} from "../valleybook-swarm-dec20/swarm.js";

export {
  revokeConsent, pauseSwarm, setCaps, validateJob, estimateEarnMm,
  verifyResults, settle, balanceMm, recordMismatch, DEFAULT_CAPS,
  CONSENT_VERSION, RATE_MM_PER_CPU_HOUR, DAILY_EARN_CAP_MM,
};

export const WINDOWS_CONSENT_VERSION = "swarm-windows-consent-v1-2026-12-20";
// WSL2 needs Windows 10 build 19041+ (2004) or Windows 11, virtualization on.
export const WSL2_MIN_BUILD = 19041;

// Job types each runtime may run. WSL2 = full Linux lane (same images as
// ValleyBook/build farm). Native = only jobs with a signed Windows build;
// anything needing Linux containers waits for WSL2. ARM64 Windows: WSL2 runs
// but swarm images are x86_64, so ARM is native-light only until multi-arch.
export const RUNTIME_JOB_TYPES = Object.freeze({
  wsl2: ["web-build", "test-run", "render-frames", "transcode", "embeddings",
         "stt-batch", "tts-batch", "image-batch", "horde-verify"],
  native: ["transcode", "embeddings", "stt-batch", "tts-batch", "image-batch",
           "horde-verify"],
});

// probe: what the signed agent reports at enroll/heartbeat. Never trusted for
// money; server re-checks consent/caps/quorum before crediting anything.
export function detectRuntime(probe = {}) {
  const reasons = [];
  if (probe.os !== "windows") return { runtime: "unsupported", reasons: ["not_windows"] };
  if (probe.managedDevice) reasons.push("employer_or_school_managed");
  if (probe.sMode) reasons.push("windows_s_mode"); // S mode blocks our agent
  const arch = probe.arch || "x64";
  const wsl2Ready = (probe.build ?? 0) >= WSL2_MIN_BUILD
    && probe.virtualizationEnabled === true
    && probe.wslVersion === 2
    && probe.swarmDistroInstalled === true
    && probe.containerEngine === "podman";
  if (wsl2Ready && arch === "x64" && reasons.length === 0)
    return { runtime: "wsl2", reasons, jobTypes: [...RUNTIME_JOB_TYPES.wsl2] };
  if (reasons.length) return { runtime: "unsupported", reasons };
  // Native fallback: portable signed agent, no admin, no WSL install forced.
  const nativeReasons = [];
  if ((probe.build ?? 0) < WSL2_MIN_BUILD) nativeReasons.push("build_too_old_for_wsl2");
  if (!probe.virtualizationEnabled) nativeReasons.push("virtualization_off");
  if (probe.wslVersion !== 2 || !probe.swarmDistroInstalled)
    nativeReasons.push("wsl2_distro_not_installed");
  if (arch !== "x64") nativeReasons.push("arm64_native_light_only");
  return { runtime: "native", reasons: nativeReasons, jobTypes: [...RUNTIME_JOB_TYPES.native] };
}

// Install is NEVER silent. WSL2 path needs a separate explicit yes because it
// can require admin + reboot; declining still allows native lane. The agent
// itself is per-user, code-signed, no admin, uninstall removes everything.
export function installPlan(probe = {}) {
  const det = detectRuntime(probe);
  const steps = [
    { step: "verify_agent_signature", admin: false, reboot: false },
    { step: "install_per_user_agent_tray", admin: false, reboot: false },
  ];
  if (det.runtime === "wsl2") steps.push({ step: "reuse_existing_wsl2_distro", admin: false, reboot: false });
  else if (det.runtime === "native" && !det.reasons.includes("arm64_native_light_only")
           && !det.reasons.includes("build_too_old_for_wsl2")) {
    steps.push(
      { step: "offer_wsl2_upgrade_optional", admin: false, reboot: false, optional: true },
      { step: "wsl_install_no_distribution", admin: true, reboot: true, optional: true, requiresExplicitYes: true },
      { step: "import_valley_swarm_distro_tar", admin: false, reboot: false, optional: true },
      { step: "install_podman_in_distro", admin: false, reboot: false, optional: true },
    );
  }
  return { runtime: det.runtime, steps, silentInstall: false,
           uninstall: "per_user_uninstall_removes_agent_distro_and_vhdx" };
}

export function createWindowsDevice({ deviceId, accountId, ramMb = 16384, probe = {} } = {}) {
  const device = createDevice({ deviceId, accountId, tier: "windows", ramMb, board: "windows" });
  const det = detectRuntime(probe);
  device.platform = "windows";
  device.runtime = det.runtime;
  device.runtimeReasons = det.reasons;
  device.arch = probe.arch || "x64";
  device.windowsConsent = null;
  return device;
}

// Windows consent = core consent + Windows-specific attestations. Joining the
// swarm never consents to installing WSL2, admin elevation, or a service.
export function grantWindowsConsent(device, {
  ownerAttested = false, notManagedAttested = false,
  version = WINDOWS_CONSENT_VERSION, now = Date.now(),
} = {}) {
  if (device.runtime === "unsupported")
    return { ok: false, reason: "runtime_unsupported", detail: device.runtimeReasons };
  if (!notManagedAttested) return { ok: false, reason: "not_managed_attestation_required" };
  if (version !== WINDOWS_CONSENT_VERSION) return { ok: false, reason: "stale_consent_version" };
  const core = grantConsent(device, { ownerAttested, now });
  if (!core.ok) return core;
  device.windowsConsent = { version, grantedAt: now, runtime: device.runtime,
                            wslInstallConsented: false, adminConsented: false };
  return { ok: true, runtime: device.runtime };
}

// Eligibility = core gates (consent/caps/plugged/idle/thermal/metered/schedule)
// + Windows session/power gates. Foreground always wins on a personal laptop.
export function eligibilityWindows(device, job, env = {}) {
  const base = eligibility(device, job, env);
  const reasons = [...base.reasons];
  if (!device.windowsConsent) reasons.push("no_windows_consent");
  else if (device.windowsConsent.version !== WINDOWS_CONSENT_VERSION)
    reasons.push("reconsent_required_windows");
  if (device.runtime === "unsupported") reasons.push("runtime_unsupported");
  else if (job && !RUNTIME_JOB_TYPES[device.runtime].includes(job.type))
    reasons.push(`job_not_supported_on_${device.runtime}`);
  if (env.presentationMode) reasons.push("presentation_mode");
  if (env.fullscreenApp) reasons.push("fullscreen_app");
  if (env.batterySaver) reasons.push("battery_saver_on");
  if (env.windowsUpdateInstalling) reasons.push("windows_update_installing");
  if (env.rebootPending && env.rebootWithinMinutes !== undefined && env.rebootWithinMinutes < 30)
    reasons.push("reboot_imminent");
  if ((env.cpuPressurePct ?? 0) >= 85) reasons.push("cpu_pressure_high");
  if ((env.memoryPressurePct ?? 0) >= 90) reasons.push("memory_pressure_high");
  if ((env.diskFreeMb ?? Infinity) < device.caps.diskMb + 1024) reasons.push("disk_free_low");
  if (env.onCall) reasons.push("on_call");
  // Locked screen is GOOD (idle, unattended) as long as plugged + caps pass.
  return { ok: reasons.length === 0, reasons };
}

// Sandbox spec per runtime. WSL2: dedicated ValleySwarm distro, automount and
// interop OFF so jobs cannot reach C:\, GUI apps off, localhost forwarding
// off, then the same rootless-Podman spec as ValleyBook inside the distro.
// .wslconfig caps the whole VM (memory/processors/swap) under owner caps.
// Native: AppContainer low-integrity + Job Object (kill-on-close, CPU rate,
// working-set cap) + restricted token + per-job firewall deny-outbound rule.
export function sandboxSpecWindows(job, caps, runtime) {
  if (runtime === "wsl2") {
    const inner = sandboxSpec(job, caps);
    return {
      runtime,
      distro: "ValleySwarm",
      wslConf: { automount: false, interop: false, guiApplications: false,
                 localhostForwarding: false, systemd: false },
      wslConfig: { memoryMb: caps.ramMb + 512, processors: Math.max(1, Math.round(caps.cpuPct / 50)),
                   swapMb: 0, pageReporting: true },
      vhdxCapMb: caps.diskMb + 2048, // sparse VHDX, compacted on revoke/uninstall
      inner,
      killOn: [...inner.killOn, "sleep", "lid_close_unplugged", "windows_update_reboot"],
    };
  }
  if (runtime === "native") {
    return {
      runtime,
      appContainer: { lowIntegrity: true, capabilities: [] }, // no mic/camera/location/files
      jobObject: { killOnClose: true, cpuRatePct: caps.cpuPct,
                   workingSetMb: caps.ramMb, activeProcessLimit: 64 },
      restrictedToken: true,
      privateDesktop: true,
      firewall: job.network === "allowlist"
        ? { outbound: "allowlist_only", domains: [...job.networkAllowlist] }
        : { outbound: "deny_all" },
      workDir: "per_job_temp_acl_agent_only", // never user profile/Documents
      timeoutSec: job.timeoutSec,
      checkpointEverySec: 60,
      killOn: ["user_input", "unplug", "thermal_ceiling", "pause", "revoke",
               "timeout", "sleep", "lid_close_unplugged", "windows_update_reboot"],
    };
  }
  return { runtime: "unsupported", killOn: [] };
}

// Routing hint for the offload scheduler: prefer WSL2 Windows / ValleyBook /
// Samsung for Linux builds; native Windows takes light batch lanes; a job
// never routes somewhere its runtime cannot run it.
export function canOffload(device, job) {
  if (!validateJob(job).ok) return false;
  if (device.platform === "windows")
    return device.runtime !== "unsupported"
      && RUNTIME_JOB_TYPES[device.runtime].includes(job.type);
  return true; // ValleyBook/Samsung Linux lane, core eligibility still applies
}
