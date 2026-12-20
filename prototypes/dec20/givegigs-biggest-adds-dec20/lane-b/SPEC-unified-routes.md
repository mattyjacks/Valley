# Unified /earn + /referrals + /horde smart-chip spec (Lane B, Dec 20 2026, local, NO deploy, NO escrow)

Implementation: `glue.mjs` (16/16 tests). Reuses, never duplicates:
- Earn: `~/workspace/givegigs-make-money-dec20/catalog.js` (21 routes, 145 ways: 75 live / 41 batch / 29 gated, 19 cats, US vs rest-of-world selector)
- Referrals: `~/workspace/givegigs-referral-board-dec20/board.js` (196 services: 181 house-only, 13 public, DoorDash+Grubhub prohibited_public)
- Horde: `~/workspace/givegigs-horde-dec20/` (core engine, worker/requester UI, /api/horde/v1 spec)

## Routes
| Path | Status | Flag (all OFF) | Chip href while off | Gate to flip |
|---|---|---|---|---|
| /earn | batch (new page) | earnPage | /jobs | Page built in batch, prod route verified, Matt go |
| /referrals | batch | referralsPage | /earn#referrals | Per-service terms=allowed, owner+disclosure consent, verified account, human review, FTC disclosure, Matt go |
| /horde | gated | hordePage | /earn#horde | All 7 legal sections (horde lane-c 04) + written counsel + Matt go. NO escrow, no cash payout v1 |
| /jobs, /gigs | live (verify prod) | none | direct | Verify each prod route exists before wiring chips |

## Smart-chip contract (Simple Mode, Commander, Valley Forever: identical)
1. AI text mentioning /jobs, /horde, /microtasks, /codes, /make-money etc. resolves via catalog aliases/subpaths; URLs, dates (12/20), fractions, and/or skipped; deduped (`extractChips`).
2. `smartChip()` annotates status/gate. Gated/batch chips render "<label> (coming soon)" and link to the fallback explainer, never a dead or gated page. Flag flip makes the same chip link direct: no copy change needed.
3. `answerIntent()`: make-money/task/job -> full country-filtered earn list (US-only ways removed outside US) + "No income is guaranteed"; horde -> honest gated/no-escrow answer; referral -> house-reservation + DoorDash/Grubhub prohibition stated up front.
4. Escrow: `FLAGS.escrow=false` is policy, not config. `assertFlags` throws if set true; `guardedHorde()` blocks deposit/createBatch/cancelBatch/reviewAssignment on the prototype engine (which is escrow-based internally) while non-money calls (register, qualifications, stats) pass. Reversing needs Matt explicit go + counsel, per his Dec 20 "maybe only when GiveGigs is much bigger."

## Page composition (batch build order)
- /earn: country selector first, then ways grouped by category with live|batch|gated badges, US vs rest-of-world split, smart chips to /jobs /gigs /horde /referrals. No income-guarantee copy anywhere.
- /referrals: disclosure above the fold (house reservation, consent, possible benefit, no paid boost, never pay for a code, Amazon required statement, eBay close-to-link disclosure), search by service, copy/report buttons rate-limited, probationary tier labeled, scarcity labels only when reviewer-verified.
- /horde: worker + requester views from lane-b-ui; credits-only internal pilot at most, zero cash-out, until counsel clears. Reward shown before claim, gold checks never revealed client-side.
- All three: Simple Mode entry + Advanced link, signed-in Account dashboard chip, agents can read the page (semantic HTML + /ai cross-link).
