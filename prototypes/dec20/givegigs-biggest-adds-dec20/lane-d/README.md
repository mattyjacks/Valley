# Lane D - GiveGigs Scam Shield (local batch prototype, Dec 20 2026)

**Status: local only. NO deploy, NO escrow, no GitHub push.** Part of the
biggest-adds batch; ships only when Matt says go, with the rest of the batch.

Matt's directive: Valley must never get scammed - scam protection for Valley
Commander + Valley Forever, **without false positives**, many benign cases.

## What it does
Scans gigs / messages / payment notes / profiles / applications for scam
patterns: gift-card codes, seed-phrase/OTP/password asks, overpay-refund,
fake checks, money-mule/reshipping, advance fees, crypto-to-wallet and
wallet-connect claims, off-platform payment funnels, irreversible rails
(wire/Zelle/Cash App/Western Union), impersonated support, malware-to-apply,
early sensitive-data demands, secrecy/urgency pressure, too-good-to-be-true pay.

Tiers: **allow** (<20) deliver - **warn** (20-39) tip, proceed allowed -
**flag** (40-69) banner + human review - **quarantine** (>=70) held for human
review, appealable, never auto-ban/delete.

Anti-false-positive design: topic mentions never score (designing a gift card,
writing about crypto, security articles); educational/negated context suppresses;
explicit on-platform payment defuses medium offers; prior paid contract defuses
contact-sharing; weak signals (urgency, too-good) only warn alone and escalate
in combination.

## Files
- `scam_shield/detector.py` - 21 rules, scoring, combo escalation, explainable findings
- `scam_shield/commander.py` - Commander/Forever inbound+outbound adapter, smart-chip payloads
- `tests/test_scam_shield.py` - 83 labeled cases (50 benign / 20 quarantine / 8 flag / 5 warn)
- `API_SPEC.md` - scan/batch/feedback/admin endpoints, privacy + shadow-mode gates
- `COMMANDER_INTEGRATION.md` - surfaces, voice/chip behavior, non-goals
- `examples/demo.py`

## Run
```
python3 -m unittest discover -s tests -v
python3 examples/demo.py
```
Stdlib only, Python 3.10+.

## Gates before any deploy (all required)
1. Matt approves batch deploy (currently held).
2. Shadow/log-only mode >=2 weeks on real traffic; benign false-positive rate
   measured, quarantine enforcement only if <0.1% FP and Matt re-approves.
3. Human review queue + appeal UI staffed (quarantine without review = lockout).
4. Feedback loop live: confirmed-FP rule auto-demotes to warn-only until fixed.
5. Privacy: hashed storage, raw text only for quarantined-under-review, purge policy.
6. Port rules to the GiveGigs stack (TS) with this test corpus as the parity suite;
   Forever ships the same pack offline via signed rules bundle.
7. No escrow, no fund-holding, no auto-ban - ever, without a separate Matt decision.
