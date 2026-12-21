// Master password recorded-confirm 10-second timer (2026 AD).
// The timer is a MINIMUM wait, never a deadline: confirm stays locked
// for 10s while the person writes the password down, then stays
// enabled as long as they need. No skip, no rush, no penalty.
export const RECORD_TIMER_SEC = 10;
export function confirmState({ elapsedSec, method = null, reenteredMatches = false }) {
  const remaining = Math.max(0, RECORD_TIMER_SEC - elapsedSec);
  if (remaining > 0)
    return { enabled:false, remainingSec:remaining,
             label:`Write your Master password down now - ${remaining}s`,
             hint:'Valley and MattyJacks cannot reset it. Take your time, the button unlocks in 10 seconds and stays unlocked.' };
  if (!method)
    return { enabled:false, remainingSec:0, label:'How did you record it?',
             hint:'Written card / password manager / sealed envelope / printed sheet' };
  if (!reenteredMatches)
    return { enabled:false, remainingSec:0, label:'Type it back to prove your copy',
             hint:'Re-enter the Master password from your written copy, not from memory of the screen' };
  return { enabled:true, remainingSec:0, label:'I recorded my Master password',
           hint:'Setup continues. Recovery code next, same care.' };
}
export const RULES = {
  appliesTo:['master-password'], recommendSameFor:['recovery-code','user-password'],
  skip:false, deadline:false, readAloudPassword:false,
  progress:'ring + big seconds, Valley animated calm, reduced-motion static bar',
  earlyTap:'gentle shake + seconds left, never an error or lockout',
  accessibility:'timer never expires the screen; large text; extra time always allowed; screen reader announces unlock once',
};

// Two-second confirm on every setup page (Matt Dec 20 2026).
// Minimum dwell, never a deadline. Decline/Back always instant:
// a timer must never trap anyone or become a dark pattern.
export const SETUP_CONFIRM_SEC = 2;
export const SETUP_PAGES = ['choose-valley','welcome','terms','name','disk','plan',
  'erase-confirm','master-password','people','guest-default','wifi','installing-done'];
export function pageConfirmState({ page, elapsedSec }) {
  const need = page === 'master-password-recorded' || page === 'recovery-recorded'
    ? RECORD_TIMER_SEC : SETUP_CONFIRM_SEC;
  const remaining = Math.max(0, need - elapsedSec);
  return { page, enabled: remaining === 0, remainingSec: remaining,
           declineEnabled: true, backEnabled: true,
           label: remaining > 0 ? `Continue (${remaining}s)` : 'Continue',
           note: page === 'terms'
             ? 'Accept waits 2s + scroll-to-end for new terms; Decline instant, equal weight'
             : page === 'erase-confirm'
             ? 'Typed erase confirm still required; 2s lock after typing, Back instant'
             : 'Anti click-through dwell; stays enabled after, no expiry' };
}
