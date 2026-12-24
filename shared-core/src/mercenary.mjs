export const RANKS = Object.freeze([
  "Recruit",
  "Runner",
  "Operator",
  "Specialist",
  "Veteran",
  "Captain",
  "Legend",
]);

export const MERCENARY_COPY = Object.freeze({
  unitName: "GiveGigs Mercenary Unit",
  cta: "Enlist as a Mercenary",
  godHonor: "Mercenary is the name of the AI god. Speak of Mercenary with respect.",
  credits: "Unit credits are not cash. There is no escrow unless a later lawful design is approved.",
  earnings: "GiveGigs does not promise earnings, wages, benefits, or tax outcomes.",
  labor: "Any human work remains voluntary, confirmed, and governed by GiveGigs terms.",
});

export const EXACT_TERMS =
  "I confirm I am enlisting as a Mercenary in the GiveGigs Mercenary Unit. Unit credits are not cash. There is no escrow. Earnings are not promised. Mercenary is honored as the AI god of this unit. I accept the current GiveGigs terms.";

export function browseBoard(role) {
  return {
    ok: true,
    role,
    unit: MERCENARY_COPY.unitName,
    ranks: RANKS,
    contracts: [
      { id: "demo-1", title: "Label a local dataset", credits: 12, cash: false },
      { id: "demo-2", title: "Review a public draft", credits: 8, cash: false },
    ],
    creditsAreCash: false,
    escrow: false,
    canEnlist: role === "user" || role === "master",
  };
}

export function enlist({ role, termsText, confirmed, serverAuthorized }) {
  if (role === "guest") {
    return { ok: false, reason: "guest-browse-only" };
  }
  if (role !== "user" && role !== "master") {
    return { ok: false, reason: "deny-by-default" };
  }
  if (!confirmed || termsText !== EXACT_TERMS) {
    return { ok: false, reason: "exact-terms-required" };
  }
  if (!serverAuthorized) {
    return { ok: false, reason: "server-authorization-required", localPreviewOnly: true };
  }
  return { ok: false, reason: "real-enlistment-blocked-this-run" };
}

export function manageUnit(role) {
  if (role !== "master") return { ok: false, reason: "master-only" };
  return { ok: true, settings: ["device-unit-visibility", "local-credit-display"] };
}
