# Lane B - GiveGigs biggest adds: Horde + Referral Board + Earn Catalog (Dec 20 2026)
Local batch only. NO deploy, NO escrow, no real referral codes, no payout.

Reuses the three existing prototypes (not duplicated):
- `~/workspace/givegigs-horde-dec20/` - engine 22/22, UI validator 56 checks, API/legal specs
- `~/workspace/givegigs-referral-board-dec20/` - 47/47, 196 services (181 house-only, 13 public, 2 prohibited)
- `~/workspace/givegigs-make-money-dec20/` - 18/18, 145 ways (75 live / 41 batch / 29 gated), 21 routes, country selector

This lane adds only the missing glue:
- `glue.mjs` - unified /earn + /referrals + /horde registry, gated smart chips with fallbacks, intent router, escrow hard-off + guardedHorde wrapper, counts()
- `test.mjs` - 16/16 integration tests importing all three prototypes
- `SPEC-unified-routes.md` - route/chip/page spec for Simple Mode, Commander, Forever
- `INTEGRATION-checklist.md` - verified test commands, API wiring plan, batch order, gates

Key conflict: Horde core ledger is escrow-based; Matt said no escrow now. Glue blocks all escrow-touching engine calls and throws if escrow flag is set. See INTEGRATION-checklist.md for the two resolution paths.

Run: `node test.mjs` (16/16). Gates: Matt batch go, Horde counsel, referral terms/FTC review. Nothing deploys from here.
