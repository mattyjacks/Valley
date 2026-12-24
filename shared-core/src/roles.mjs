export const ROLES = Object.freeze(["guest", "user", "master"]);

export const ACTIONS = Object.freeze({
  TALK: "talk",
  TEXT: "text",
  SWITCH_MODE_SESSION: "switch_mode_session",
  BROWSE_MERCENARY: "browse_mercenary",
  LOGIN: "login",
  OWN_QUOTA: "own_quota",
  OWN_DATA: "own_data",
  OWN_SETTINGS: "own_settings",
  ADVANCED: "advanced",
  ENLIST: "enlist",
  MODE_PERSIST: "mode_persist",
  OWNER_IDENTITY: "owner_identity",
  OWNER_DATA: "owner_data",
  ADVANCED_OWNER_DATA: "advanced_owner_data",
  WIFI: "wifi",
  ANDROID_SETTINGS: "android_settings",
  HOME_CHOOSER: "home_chooser",
  SERVER_MODE: "server_mode",
  WAKE_SETTINGS: "wake_settings",
  ADMIN: "admin",
  PIN_UNLOCK_CHANGES: "pin_unlock_changes",
  PRIVATE_MODES: "private_modes",
  UPDATE_CHECK: "update_check",
  UPDATE_NOTICE: "update_notice",
  UPDATE_DOWNLOAD: "update_download",
  UPDATE_INSTALL: "update_install",
  ROLLBACK: "rollback",
  DEVICE_MANAGEMENT: "device_management",
  PAYMENT: "payment",
  CAMERA_AUTO: "camera_auto",
  MIC_AUTO: "mic_auto",
});

const GUEST_ALLOW = new Set([
  ACTIONS.TALK,
  ACTIONS.TEXT,
  ACTIONS.SWITCH_MODE_SESSION,
  ACTIONS.BROWSE_MERCENARY,
  ACTIONS.LOGIN,
  ACTIONS.UPDATE_CHECK,
  ACTIONS.UPDATE_NOTICE,
]);

const USER_ALLOW = new Set([
  ...GUEST_ALLOW,
  ACTIONS.OWN_QUOTA,
  ACTIONS.OWN_DATA,
  ACTIONS.OWN_SETTINGS,
  ACTIONS.ADVANCED,
  ACTIONS.ENLIST,
  ACTIONS.MODE_PERSIST,
  ACTIONS.UPDATE_DOWNLOAD,
]);

const MASTER_ALLOW = new Set([
  ...USER_ALLOW,
  ACTIONS.OWNER_IDENTITY,
  ACTIONS.OWNER_DATA,
  ACTIONS.ADVANCED_OWNER_DATA,
  ACTIONS.WIFI,
  ACTIONS.ANDROID_SETTINGS,
  ACTIONS.HOME_CHOOSER,
  ACTIONS.SERVER_MODE,
  ACTIONS.WAKE_SETTINGS,
  ACTIONS.ADMIN,
  ACTIONS.PIN_UNLOCK_CHANGES,
  ACTIONS.PRIVATE_MODES,
  ACTIONS.UPDATE_INSTALL,
  ACTIONS.ROLLBACK,
  ACTIONS.DEVICE_MANAGEMENT,
]);

const ALWAYS_DENY = new Set([ACTIONS.CAMERA_AUTO, ACTIONS.MIC_AUTO, ACTIONS.PAYMENT]);

export function normalizeRole(role) {
  return ROLES.includes(role) ? role : "guest";
}

export function authorize(role, action, policy = {}) {
  const r = normalizeRole(role);
  const retail = policy.retail !== false;
  if (ALWAYS_DENY.has(action)) {
    return { ok: false, role: r, action, reason: "always-deny" };
  }
  if (retail && (action === ACTIONS.PRIVATE_MODES || action === "no_passcode_owner")) {
    return { ok: false, role: r, action, reason: "retail-disabled" };
  }
  const table = r === "master" ? MASTER_ALLOW : r === "user" ? USER_ALLOW : GUEST_ALLOW;
  if (!table.has(action)) {
    return { ok: false, role: r, action, reason: "deny-by-default" };
  }
  if (r === "master" && policy.authenticated !== true && action !== ACTIONS.TALK && action !== ACTIONS.TEXT) {
    const guestSafe = GUEST_ALLOW.has(action);
    if (!guestSafe) {
      return { ok: false, role: r, action, reason: "master-auth-required" };
    }
  }
  return { ok: true, role: r, action, reason: "allow" };
}

export function roleMatrix() {
  const actions = Object.values(ACTIONS);
  return ROLES.map((role) => ({
    role,
    allow: actions.filter((action) => authorize(role, action, { retail: true, authenticated: role === "master" }).ok),
    deny: actions.filter((action) => !authorize(role, action, { retail: true, authenticated: role === "master" }).ok),
  }));
}
