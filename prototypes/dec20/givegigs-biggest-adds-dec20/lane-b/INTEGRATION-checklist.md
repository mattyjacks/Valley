# Integration checklist + API wiring plan (Lane B, batch only, NO deploy, NO escrow)

## Verified Dec 20 2026 (rerun before batch merge)
- Horde core: `cd ~/workspace/givegigs-horde-dec20/lane-a-core && node --test` = 22/22
- Horde UI: `python3 ~/workspace/givegigs-horde-dec20/lane-b-ui/validate.py` = 56 PASS, ALL CHECKS PASSED
- Referrals: `cd ~/workspace/givegigs-referral-board-dec20 && node test.mjs` = 47/47
- Earn: `cd ~/workspace/givegigs-make-money-dec20 && node test.mjs` = 18/18, ways=145 cats=19
- Glue: `cd ~/workspace/givegigs-biggest-adds-dec20/lane-b && node test.mjs` = 16/16

## CONFLICT FOUND: Horde core is escrow-based vs Matt no-escrow
`lane-a-core/src/ledger.js` is an EscrowLedger (reserve/settle/refund); engine createBatch reserves up front. Matt Dec 20: escrow not now, maybe when much bigger. Resolution in this lane: `guardedHorde()` hard-blocks deposit/createBatch/cancelBatch/reviewAssignment; `FLAGS.escrow=true` throws. Before any Horde launch, either (a) Matt reverses + counsel clears escrow, or (b) engine is refactored to credits-only pending-reward ledger with no requester funds held (lane-c API spec already says no cash payout v1, reward_mM pending_review|approved|rejected|held). Do not ship the escrow path silently. Earn catalog copy "Escrow Micro Money" (horde-requester way) must be edited at merge.

## Wiring plan (single batch, Matt says go first; batch-deploy rule)
1. Port `catalog.js` ROUTES/WAYS + `glue.mjs` UNIFIED/smartChip/answerIntent into GiveGigs repo as shared lib; Commander, Simple Mode, Forever import the same contract (feature parity).
2. Pages: /earn (country selector, category groups, status badges), /referrals (board.js logic server-side; demo.html is placeholder-only, no real codes), /horde (lane-b-ui views behind hordePage flag, default off).
3. DB: referral_services, referral_codes (owner, consent timestamps, status, verified counters), referral_reports (distinct verified reporters), horde_* tables per lane-c spec only after counsel; earn catalog stays static JSON until ways need admin editing.
4. API: /api/horde/v1 per lane-c 01-api-spec (verified-email keys, scopes, idempotency, rate limits, quota ladder 5c/10c/15c/20c per 5h) with escrow endpoints omitted; referral submit/copy/report endpoints with rate limits + moderation queue; helper-score source = verified contributions only (unverified scores ignored in rank, already enforced).
5. Auth/quota: verified-email API keys only; human vs agent worker labels server-enforced; admin quota grants audited.
6. Copy gates: FTC/Amazon/eBay disclosures, no income guarantee, DoorDash/Grubhub never listed, Instacart/Lyft/Uber/Muse terms rechecked at launch, ToS contact-consent line.
7. Tests at merge: all five suites above + prod route existence check for every ROUTES path + chip snapshot tests in Simple/Commander/Forever + no-escrow grep gate in CI.
8. Rollout: flags earnPage -> referralsPage -> hordePage in that order, each its own Matt go; kill switch per flag; milestone report with counts after each.

## Gates (nothing here deploys)
Matt batch go; Horde counsel (7 sections, SSI/privacy/prohibited list, tax); referral per-service terms + legal/FTC review; real referral codes only with owner consent; no paid boost ever; SSI/benefits counsel before personal compensation; Vercel cost: static /earn, cacheable referral reads, no new always-on services.
