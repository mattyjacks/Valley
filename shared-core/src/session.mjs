import { authorize, ACTIONS, normalizeRole } from "./roles.mjs";
import { createAuditLog } from "./audit.mjs";

export const DEFAULT_IDLE_MS = 5 * 60 * 1000;
export const DEFAULT_BACKGROUND_MS = 60 * 1000;

export function createSession(options = {}) {
  const audit = options.audit || createAuditLog();
  const policy = {
    retail: options.retail !== false,
    personalNoPasscode: options.personalNoPasscode === true,
    idleMs: options.idleMs ?? DEFAULT_IDLE_MS,
    backgroundMs: options.backgroundMs ?? DEFAULT_BACKGROUND_MS,
  };
  let role = "guest";
  let authenticatedMaster = false;
  let authenticatedUser = false;
  let mode = "casual";
  let ownerMemory = null;
  let lastActive = Date.now();
  let hiddenAt = null;

  function snapshot() {
    return {
      role,
      mode,
      retail: policy.retail,
      personalNoPasscode: policy.personalNoPasscode,
      ownerMemoryPresent: ownerMemory != null,
      authenticatedMaster,
      authenticatedUser,
    };
  }

  function relock(reason) {
    role = "guest";
    authenticatedMaster = false;
    mode = "casual";
    ownerMemory = null;
    hiddenAt = null;
    lastActive = Date.now();
    audit.record("relock", { reason, role: "guest" });
    return snapshot();
  }

  function touch() {
    lastActive = Date.now();
  }

  function coldStart() {
    authenticatedUser = false;
    return relock("cold-start");
  }

  function unlock() {
    return relock("unlock");
  }

  function home() {
    return relock("home");
  }

  function lockNow() {
    return relock("manual-lock");
  }

  function background() {
    hiddenAt = Date.now();
    audit.record("background", {});
    return snapshot();
  }

  function foreground(now = Date.now()) {
    if (hiddenAt != null && now - hiddenAt >= policy.backgroundMs) {
      return relock("background-timeout");
    }
    hiddenAt = null;
    touch();
    return snapshot();
  }

  function tick(now = Date.now()) {
    if (role !== "guest" && now - lastActive >= policy.idleMs) {
      return relock("idle-timeout");
    }
    return snapshot();
  }

  function loginUser() {
    authenticatedUser = true;
    role = "user";
    ownerMemory = null;
    authenticatedMaster = false;
    touch();
    audit.record("login-user", { role });
    return snapshot();
  }

  function unlockMaster({ passcodeOk = false, warningAccepted = false } = {}) {
    if (policy.retail || !policy.personalNoPasscode) {
      if (!passcodeOk) {
        audit.record("master-denied", { reason: "passcode-required" });
        return { ok: false, reason: "passcode-required", ...snapshot() };
      }
    } else if (!warningAccepted && !passcodeOk) {
      audit.record("master-denied", { reason: "no-passcode-warning-required" });
      return { ok: false, reason: "no-passcode-warning-required", ...snapshot() };
    }
    role = "master";
    authenticatedMaster = true;
    touch();
    audit.record("master-unlock", { role });
    return { ok: true, ...snapshot() };
  }

  function setOwnerMemory(data) {
    const gate = authorize(role, ACTIONS.OWNER_DATA, {
      retail: policy.retail,
      authenticated: authenticatedMaster,
    });
    if (!gate.ok) return gate;
    ownerMemory = data;
    return { ok: true };
  }

  function setMode(next, persist = false) {
    if (next !== "casual" && next !== "business") {
      return { ok: false, reason: "unknown-mode" };
    }
    const action = persist ? ACTIONS.MODE_PERSIST : ACTIONS.SWITCH_MODE_SESSION;
    const gate = authorize(role, action, {
      retail: policy.retail,
      authenticated: authenticatedMaster || role !== "master",
    });
    if (!gate.ok) return gate;
    mode = next;
    touch();
    return { ok: true, mode, persist: persist && role !== "guest" };
  }

  function can(action) {
    return authorize(role, action, {
      retail: policy.retail,
      authenticated: role === "master" ? authenticatedMaster : true,
    });
  }

  return {
    snapshot,
    relock,
    coldStart,
    unlock,
    home,
    lockNow,
    background,
    foreground,
    tick,
    loginUser,
    unlockMaster,
    setOwnerMemory,
    setMode,
    can,
    touch,
    audit,
    policy,
  };
}
