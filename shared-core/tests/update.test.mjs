import test from "node:test";
import assert from "node:assert/strict";
import {
  verifyManifest,
  updateAction,
  rollbackPlan,
  assertNoUntrustedRedirect,
  silentInstallAllowed,
} from "../src/update.mjs";

const base = {
  schema: "valley-apk-update-v1",
  packageName: "com.mattyjacks.valley",
  versionCode: 12,
  versionName: "1.4.4",
  apkUrl: "https://givegigs.com/valley/valley.apk",
  sha256: "a".repeat(64),
  size: 12_000_000,
  signingCertSha256: "b".repeat(64),
  expiresAt: 2_000_000_000,
  manifestSeq: 4,
  minVersionCode: 10,
};

const ctx = {
  now: 1_700_000_000,
  publicKeyPresent: true,
  signatureValid: true,
  lastSeq: 3,
  installedVersionCode: 11,
  installedPackage: "com.mattyjacks.valley",
  installedCertSha256: "b".repeat(64),
};

test("valid manifest passes", () => {
  assert.equal(verifyManifest(base, ctx).ok, true);
});

test("fail closed without public key", () => {
  const r = verifyManifest(base, { ...ctx, publicKeyPresent: false });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "release-public-key-absent");
  assert.equal(r.masterOnly, true);
});

test("tamper hash cert downgrade expiry redirect size roles", () => {
  assert.equal(verifyManifest(base, { ...ctx, signatureValid: false }).reason, "tampered-manifest");
  assert.equal(verifyManifest({ ...base, sha256: "zz" }, ctx).reason, "bad-hash");
  assert.equal(verifyManifest({ ...base, signingCertSha256: "c".repeat(64) }, ctx).reason, "wrong-certificate");
  assert.equal(verifyManifest({ ...base, versionCode: 11 }, ctx).reason, "version-not-greater");
  assert.equal(verifyManifest({ ...base, expiresAt: 10 }, ctx).reason, "expired-manifest");
  assert.equal(verifyManifest({ ...base, size: 200_000_000 }, ctx).reason, "oversized-or-empty");
  assert.equal(assertNoUntrustedRedirect(base.apkUrl, "https://evil.example/x.apk").ok, false);
  assert.equal(updateAction("guest", "install").ok, false);
  assert.equal(updateAction("user", "install").ok, false);
  assert.equal(updateAction("master", "install").ok, true);
  assert.equal(updateAction("guest", "check").ok, true);
  assert.equal(rollbackPlan({ installedVersionCode: 12, rollbackVersionCode: 11, samePackage: true, sameKey: true }).ok, false);
  assert.equal(rollbackPlan({ installedVersionCode: 12, rollbackVersionCode: 13, samePackage: true, sameKey: true }).kind, "forward-fix");
  assert.equal(silentInstallAllowed({ deviceOwner: true, masterOptIn: false }), false);
});
