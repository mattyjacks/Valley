// Lane B glue: unified /earn + /referrals + /horde smart-chip routes.
// Reuses (does not duplicate) the three Dec 20 prototypes. Local batch, NO deploy.
// NO ESCROW (Matt Dec 20): escrow is hard-off and cannot be enabled here.
import { ROUTES, WAYS, resolveRoute, extractChips, answerFor, byCountry } from '../../givegigs-make-money-dec20/catalog.js';
import { createRequire } from 'node:module';
const Board = createRequire(import.meta.url)('../../givegigs-referral-board-dec20/board.js');

export const FLAGS = Object.freeze({
  earnPage: false,        // /earn not in prod yet
  referralsPage: false,   // terms + consent + moderation gates
  hordePage: false,       // legal/tax/SSI gates (horde lane-c file 04)
  hordePaid: false,       // no cash payout path in v1
  escrow: false,          // Matt: do not do escrow now; maybe when much bigger
});
export function assertFlags(flags = FLAGS) {
  if (flags.escrow) throw new Error('escrow_disabled_by_policy: Matt Dec 20, no escrow now');
  if (flags.hordePaid && !flags.hordePage) throw new Error('horde_paid_requires_horde_page_and_counsel');
  return true;
}

// Unified route registry: canonical path -> source prototype, status, gate, fallback.
export const UNIFIED = Object.freeze([
  { path: '/earn', label: 'Ways to earn', source: 'givegigs-make-money-dec20/catalog.js', status: 'batch', flag: 'earnPage', gate: 'New page; verify prod route + Matt batch go', fallback: '/jobs' },
  { path: '/referrals', label: 'Referral code board', source: 'givegigs-referral-board-dec20/board.js', status: 'batch', flag: 'referralsPage', gate: 'Per-service terms allowed + owner consent + human review; DoorDash/Grubhub prohibited', fallback: '/earn#referrals' },
  { path: '/horde', label: 'GiveGigs Horde microtasks', source: 'givegigs-horde-dec20/', status: 'gated', flag: 'hordePage', gate: 'All 7 legal sections + counsel + Matt go; NO escrow, no cash payout v1', fallback: '/earn#horde' },
  { path: '/jobs', label: 'Jobs', source: 'prod (verify)', status: 'live', flag: null, gate: 'Verify prod exists before wiring chips', fallback: null },
  { path: '/gigs', label: 'Gigs', source: 'prod (verify)', status: 'live', flag: null, gate: 'Verify prod exists before wiring chips', fallback: null },
]);
const byPath = new Map(UNIFIED.map(r => [r.path, r]));

// Smart chip: reuse catalog resolver (aliases/subpaths), annotate gate.
// While a page flag is off, chip href points at the fallback explainer, never a dead/gated page.
export function smartChip(token, flags = FLAGS) {
  assertFlags(flags);
  const r = resolveRoute(token); if (!r) return null;
  const u = byPath.get('/' + r.path.split('/')[1]);
  if (!u) return { ...r, status: 'verify-prod', gated: false };
  const live = u.flag === null || flags[u.flag] === true;
  return { ...r, label: u.label, status: u.status, gated: !live, gate: u.gate,
    href: live ? r.url : 'https://givegigs.com' + (u.fallback || '/earn'),
    chipLabel: live ? u.label : `${u.label} (coming soon)` };
}
export function smartChips(text, flags = FLAGS) {
  return extractChips(text).map(c => smartChip(c.mention, flags)).filter(Boolean);
}

// Intent router for Valley Commander / Simple Mode / Forever (same contract everywhere).
export function answerIntent(text, { country = 'US', flags = FLAGS } = {}) {
  assertFlags(flags);
  const q = String(text || '').toLowerCase();
  if (/referral|code board|invite code/.test(q))
    return { intent: 'referrals', text: 'The referral board is in the batch queue: house-reserved services (top 100 plus everything we use or could use), consent and terms checks before any code goes live, and DoorDash/Grubhub public posting is prohibited. See /referrals and /earn.', chips: smartChips('/referrals /earn', flags) };
  if (/horde|microtask|human task/.test(q))
    return { intent: 'horde', text: 'GiveGigs Horde microtasks are gated pending legal/tax review, with no escrow and no cash payout in v1. Meanwhile see /jobs, /gigs and the full list at /earn.', chips: smartChips('/horde /jobs /gigs /earn', flags) };
  const a = answerFor(text);
  return { intent: 'earn', text: a.text, chips: smartChips('/jobs /gigs /horde /services /earn', flags),
    ways: byCountry(country), country };
}

// Horde guard: wrap the prototype engine so escrow-touching calls are refused
// until Matt reverses the no-escrow call AND counsel clears. Non-money calls pass.
const ESCROW_METHODS = ['deposit', 'createBatch', 'cancelBatch', 'reviewAssignment'];
export function guardedHorde(engine, flags = FLAGS) {
  assertFlags(flags);
  return new Proxy(engine, { get(t, prop) {
    if (ESCROW_METHODS.includes(prop) && !flags.escrow)
      return () => { throw new Error(`escrow_disabled_by_policy: ${String(prop)} blocked (no escrow now)`); };
    const v = t[prop]; return typeof v === 'function' ? v.bind(t) : v;
  }});
}

// Cross-prototype counts for README/reporting (single source of truth).
export function counts() {
  return {
    earnWays: WAYS.length,
    earnRoutes: ROUTES.length,
    earnByStatus: Object.fromEntries(['live', 'batch', 'gated'].map(s => [s, WAYS.filter(w => w.status === s).length])),
    referralServices: Board.SERVICES.length,
    referralHouseOnly: Board.SERVICES.filter(s => s.houseOnly).length,
    referralPublic: Board.SERVICES.filter(s => s.publicSubmissions).length,
    referralProhibited: Board.SERVICES.filter(s => s.termsStatus === 'prohibited_public').length,
  };
}
export { Board };
