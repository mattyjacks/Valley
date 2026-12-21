// Meta affiliate + Muse / Muse Code on Valley system - readiness plan.
// Local batch only. Nothing sent to Meta. No partnership/affiliate claim
// is allowed until Meta confirms in writing (terms unknown, verify).

export const STAGES = [
  { id: "seed", name: "Seed (now)", referrals: 0, users: 0,
    action: "Use Matt's 30 invites well; givegigs.com/muse funnel; track every redeem honestly." },
  { id: "proof", name: "Proof", referrals: 30, users: 100,
    action: "Matt's 30 used, rotating top-helper codes live, published funnel metrics." },
  { id: "notable", name: "Notable", referrals: 300, users: 1000,
    action: "Reach out to Meta: affiliate + Muse/Muse Code on ValleyBook/Stick/Forever/GiveGigs." },
  { id: "partner", name: "Partner (Meta says yes)", referrals: 1000, users: 10000,
    action: "Official affiliate terms, catalog listing, preinstall/deep-link agreement." },
];

export function stageFor({ referralsRedeemed = 0, givegigsUsers = 0 } = {}) {
  let current = STAGES[0];
  for (const s of STAGES) {
    if (referralsRedeemed >= s.referrals && givegigsUsers >= s.users) current = s;
  }
  return current;
}

export function readyToReachOut(m = {}) {
  const checks = {
    referrals300: (m.referralsRedeemed ?? 0) >= 300,
    users1000: (m.givegigsUsers ?? 0) >= 1000,
    funnelMetricsPublished: !!m.funnelMetricsPublished,
    noFalseClaims: m.claimsPartnership !== true, // never claim before Meta confirms
    counselReviewed: !!m.counselReviewed,
    mattApprovedOutreach: !!m.mattApprovedOutreach,
  };
  return { ready: Object.values(checks).every(Boolean), checks };
}

// What we ask Meta for, in priority order. All are requests, none assumed.
export const ASKS = [
  "Official affiliate/referral terms for Muse (cash or credits, caps, windows, disclosure rules)",
  "Muse on the Valley system: ValleyBook/Stick/Forever preinstall or one-tap install + deep links",
  "Muse Code on the Valley system: installer, contributor plan onboarding for GiveGigs builders",
  "GiveGigs in the official Muse connector catalog (earn/hire/connect-my-AI)",
  "Co-marketing permission: names/logos, 'works with Muse' wording, case study",
  "Higher invite allocation / team codes for rotating top helpers",
];

// Hard guardrails until Meta confirms in writing.
export function claimAllowed(claim, metaConfirmedInWriting) {
  const gated = ["official affiliate", "partner", "preinstalled Muse", "affiliate earnings"];
  if (gated.some((g) => claim.toLowerCase().includes(g))) return !!metaConfirmedInWriting;
  return true; // e.g. "works with your Muse via connector" factual, no endorsement implied
}
