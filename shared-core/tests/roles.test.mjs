import test from "node:test";
import assert from "node:assert/strict";
import { authorize, ACTIONS, roleMatrix } from "../src/roles.mjs";
import { createSession } from "../src/session.mjs";

test("deny-by-default for unknown action", () => {
  const r = authorize("guest", "launch-missiles", { retail: true });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "deny-by-default");
});

test("guest allow and deny matrix", () => {
  for (const action of [ACTIONS.TALK, ACTIONS.TEXT, ACTIONS.SWITCH_MODE_SESSION, ACTIONS.BROWSE_MERCENARY, ACTIONS.LOGIN, ACTIONS.UPDATE_CHECK]) {
    assert.equal(authorize("guest", action, { retail: true }).ok, true, action);
  }
  for (const action of [ACTIONS.ADVANCED, ACTIONS.WIFI, ACTIONS.ADMIN, ACTIONS.ENLIST, ACTIONS.PAYMENT, ACTIONS.OWNER_DATA, ACTIONS.UPDATE_INSTALL, ACTIONS.PRIVATE_MODES, ACTIONS.SERVER_MODE, ACTIONS.CAMERA_AUTO, ACTIONS.MIC_AUTO]) {
    assert.equal(authorize("guest", action, { retail: true }).ok, false, action);
  }
});

test("user cannot change owner device settings", () => {
  for (const action of [ACTIONS.WIFI, ACTIONS.ANDROID_SETTINGS, ACTIONS.SERVER_MODE, ACTIONS.ADMIN, ACTIONS.PRIVATE_MODES, ACTIONS.UPDATE_INSTALL, ACTIONS.ROLLBACK]) {
    assert.equal(authorize("user", action, { retail: true }).ok, false, action);
  }
  assert.equal(authorize("user", ACTIONS.ENLIST, { retail: true }).ok, true);
  assert.equal(authorize("user", ACTIONS.ADVANCED, { retail: true }).ok, true);
});

test("master requires authentication for owner actions", () => {
  assert.equal(authorize("master", ACTIONS.WIFI, { retail: true, authenticated: false }).ok, false);
  assert.equal(authorize("master", ACTIONS.WIFI, { retail: true, authenticated: true }).ok, true);
});

test("retail disables private modes even for master", () => {
  assert.equal(authorize("master", ACTIONS.PRIVATE_MODES, { retail: true, authenticated: true }).ok, false);
});

test("session cold start unlock home idle background lock to guest", () => {
  const s = createSession({ retail: true, idleMs: 10, backgroundMs: 10 });
  s.loginUser();
  assert.equal(s.snapshot().role, "user");
  s.coldStart();
  assert.equal(s.snapshot().role, "guest");
  s.loginUser();
  s.unlock();
  assert.equal(s.snapshot().role, "guest");
  s.unlockMaster({ passcodeOk: true });
  s.setOwnerMemory({ secret: "nope" });
  s.home();
  assert.equal(s.snapshot().role, "guest");
  assert.equal(s.snapshot().ownerMemoryPresent, false);
  s.unlockMaster({ passcodeOk: true });
  s.tick(Date.now() + 50);
  assert.equal(s.snapshot().role, "guest");
  s.unlockMaster({ passcodeOk: true });
  s.background();
  s.foreground(Date.now() + 50);
  assert.equal(s.snapshot().role, "guest");
  s.unlockMaster({ passcodeOk: true });
  s.lockNow();
  assert.equal(s.snapshot().role, "guest");
});

test("guest mode is session-only and resets on relock", () => {
  const s = createSession({ retail: true });
  assert.equal(s.setMode("business", false).ok, true);
  assert.equal(s.snapshot().mode, "business");
  s.lockNow();
  assert.equal(s.snapshot().mode, "casual");
});

test("role matrix lists every action", () => {
  const matrix = roleMatrix();
  assert.equal(matrix.length, 3);
  for (const row of matrix) {
    assert.ok(row.allow.length + row.deny.length >= 20);
  }
});
