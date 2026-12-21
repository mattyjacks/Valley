// Guest default startup + sign-in user (2026 AD). Policy only.
// Boot lands in Guest/Public by default when Master enabled it;
// signing in switches to that person's encrypted shard.
export const STARTUP_MODES = ['guest', 'login', 'last-user'];
export function startupSession({ mode = 'guest', publicEnabled = true, lastUser = null }) {
  if (mode === 'guest' && publicEnabled)
    return { session:'guest', label:'PUBLIC - Guest', password:false,
             banner:'PUBLIC - Guest session - wipes on logout - Sign in',
             terms:'full-every-session' };
  if (mode === 'last-user' && lastUser)
    return { session:'login', label:`Welcome back - sign in as ${lastUser}`, password:true, terms:'summary-if-accepted' };
  return { session:'login', label:'Master / Subadmins / Users / Public', password:true, terms:'summary-if-accepted' };
}
export const GUEST_CAPS = {
  valleyLocalOffline:true, gpuInference:'capped-small-model', wifiEdit:'public-labeled-session-only',
  givegigsSignIn:'optional-qr-or-email-code', quota:'unverified-5c-5h',
  vault:false, userShards:false, savedNetworks:false, installs:false,
  swarmEarn:false, downloads:'quarantined', wipe:'logout-or-nightly-or-idle',
};
export function signInFromGuest({ method, role }) {
  // method: password (Master/Subadmin/User shard) or givegigs (QR/email code)
  if (method === 'password' && ['master','subadmin','user'].includes(role))
    return { ok:true, to:role, guestOverlay:'offer-import-downloads-then-wipe',
             banner:null, terms:'summary-if-accepted' };
  if (method === 'givegigs')
    return { ok:true, to:'guest-signed-in', guestOverlay:'keep-ephemeral-token-only',
             banner:'PUBLIC - signed in - wipes on logout', idleSignOutMin:10 };
  return { ok:false, reason:'unknown sign-in path' };
}
export function masterControls() {
  return { setStartupMode:STARTUP_MODES, disableGuestEntirely:true,
           guestWifiEditToggle:true, guestGpuCapToggle:true,
           note:'private machines: Master picks login default; guest default is for lending, classrooms, shop counters, family' };
}
