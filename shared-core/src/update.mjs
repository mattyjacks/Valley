export const UPDATE_HOST_ALLOWLIST = Object.freeze([
  "givegigs.com",
  "www.givegigs.com",
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

export const MAX_APK_BYTES = 180 * 1024 * 1024;

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function assertHttpsAllowlisted(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "bad-url" };
  }
  if (parsed.protocol !== "https:") return { ok: false, reason: "https-required" };
  if (!UPDATE_HOST_ALLOWLIST.includes(parsed.hostname.toLowerCase())) {
    return { ok: false, reason: "host-not-allowlisted", host: parsed.hostname };
  }
  return { ok: true, host: parsed.hostname };
}

export function assertNoUntrustedRedirect(fromUrl, toUrl) {
  const a = assertHttpsAllowlisted(fromUrl);
  const b = assertHttpsAllowlisted(toUrl);
  if (!a.ok) return a;
  if (!b.ok) return { ok: false, reason: "redirect-untrusted", to: hostOf(toUrl) };
  return { ok: true };
}

export function verifyManifest(manifest, context = {}) {
  const now = context.now ?? Math.floor(Date.now() / 1000);
  if (!manifest || typeof manifest !== "object") return { ok: false, reason: "schema" };
  const required = ["schema", "packageName", "versionCode", "versionName", "apkUrl", "sha256", "size", "signingCertSha256", "expiresAt", "manifestSeq", "minVersionCode"];
  for (const key of required) {
    if (manifest[key] == null) return { ok: false, reason: "schema", missing: key };
  }
  if (manifest.schema !== "valley-apk-update-v1") return { ok: false, reason: "schema" };
  if (!context.publicKeyPresent) {
    return { ok: false, reason: "release-public-key-absent", masterOnly: true };
  }
  if (context.signatureValid !== true) return { ok: false, reason: "tampered-manifest" };
  if (now > Number(manifest.expiresAt)) return { ok: false, reason: "expired-manifest" };
  if (context.lastSeq != null && Number(manifest.manifestSeq) <= Number(context.lastSeq)) {
    return { ok: false, reason: "anti-replay" };
  }
  if (Number(manifest.versionCode) <= Number(context.installedVersionCode || 0)) {
    return { ok: false, reason: "version-not-greater" };
  }
  if (Number(manifest.versionCode) < Number(manifest.minVersionCode)) {
    return { ok: false, reason: "anti-rollback-floor" };
  }
  if (context.installedPackage && manifest.packageName !== context.installedPackage) {
    return { ok: false, reason: "package-mismatch" };
  }
  const urlGate = assertHttpsAllowlisted(manifest.apkUrl);
  if (!urlGate.ok) return urlGate;
  if (Number(manifest.size) <= 0 || Number(manifest.size) > MAX_APK_BYTES) {
    return { ok: false, reason: "oversized-or-empty" };
  }
  if (!/^[a-f0-9]{64}$/i.test(String(manifest.sha256))) return { ok: false, reason: "bad-hash" };
  if (context.installedCertSha256 && manifest.signingCertSha256 !== context.installedCertSha256) {
    return { ok: false, reason: "wrong-certificate" };
  }
  return { ok: true };
}

export function verifyApkBytes({ bytes, sha256, size }) {
  if (!bytes) return { ok: false, reason: "missing-bytes" };
  if (bytes.byteLength !== size) return { ok: false, reason: "size-mismatch" };
  if (bytes.byteLength > MAX_APK_BYTES) return { ok: false, reason: "oversized-download" };
  if (sha256 && bytes.sha256 && bytes.sha256 !== sha256) return { ok: false, reason: "wrong-hash" };
  return { ok: true };
}

export function updateAction(role, step) {
  if (step === "check" || step === "notice") {
    return { ok: true, role, step };
  }
  if (step === "download" || step === "request") {
    if (role === "guest") return { ok: false, reason: "guest-notice-only" };
    if (role === "user" || role === "master") return { ok: true, role, step };
    return { ok: false, reason: "deny-by-default" };
  }
  if (step === "install" || step === "settings" || step === "rollback") {
    if (role !== "master") return { ok: false, reason: `${role}-install-denied` };
    return { ok: true, role, step, silent: false, consent: "package-installer" };
  }
  return { ok: false, reason: "unknown-step" };
}

export function rollbackPlan({ installedVersionCode, rollbackVersionCode, samePackage, sameKey }) {
  if (!samePackage || !sameKey) return { ok: false, reason: "rollback-must-keep-package-and-key" };
  if (rollbackVersionCode <= installedVersionCode) {
    return { ok: false, reason: "never-downgrade-forward-fix-only" };
  }
  return { ok: true, kind: "forward-fix", versionCode: rollbackVersionCode };
}

export function silentInstallAllowed({ deviceOwner, masterOptIn }) {
  return deviceOwner === true && masterOptIn === true;
}
