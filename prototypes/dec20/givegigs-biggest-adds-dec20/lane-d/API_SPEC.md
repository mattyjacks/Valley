# Scam Shield API spec (prototype, NOT deployed)

Base: `https://givegigs.com/api/v1/scam-shield` (future). Auth: GiveGigs API key
(verified-email accounts only, per Dec 20 quota rules); internal surfaces use a
service token. Metering: scan is cheap regex - bundle into existing Micro Money
quota, no per-scan surcharge proposed. No escrow involved anywhere.

## POST /scan
Request:
```json
{"surface":"gig|message|payment_note|profile|application",
 "text":"... up to 20000 chars ...",
 "context":{"prior_paid_contract":false,"sender_account_age_days":3,
            "sender_verified":"unverified|agent|human","recipient_id":"..."}}
```
Response 200:
```json
{"tier":"allow|warn|flag|quarantine","score":0,
 "findings":[{"rule_id":"gift_card_codes","category":"gift_card","weight":80,
   "evidence":"...snippet...","explanation":"...","tip":"..."}],
 "suppressed":["crypto_pay_offer:on_platform_payment"],
 "action":"hold_for_human_review; notify sender with appeal path; do not deliver/publish",
 "surface":"message","scan_id":"ss_...","rules_version":"0.1.0"}
```
Tiers: allow <20 deliver; warn 20-39 tip + proceed allowed; flag 40-69 deliver
with banner + human-review queue; quarantine >=70 hold delivery/publication,
appealable, never auto-ban/auto-delete.

## POST /scan/batch
`{"items":[{surface,text,context}, ... up to 100]}` -> `{"results":[...]}` same order.
For gig-listing sweeps / inbox backfill. Rate limit + quota apply per item.

## POST /feedback  (false-positive / missed-scam loop - required before enforcement)
`{"scan_id":"ss_...","verdict":"false_positive|confirmed_scam|missed_scam","note":"..."}`
Feeds a labeled corpus; a rule that produces a confirmed false positive on a
benign case is demoted to warn-only until fixed and re-tested. This is the
mechanism that keeps the "no false positives" promise honest over time.

## Admin (internal only)
- `GET /admin/queue?tier=quarantine|flag` - review queue, oldest first.
- `POST /admin/queue/{scan_id}/decision` `{"decision":"release|remove|warn_sender"}`.
- Appeal: sender sees rule explanation + tip (never raw weights/thresholds in UI),
  one-tap appeal; release restores delivery, decision logged.

## Privacy / safety gates
- Store scan_id, tier, rule_ids, hashed text; raw text only for quarantined
  items under review, auto-purged after decision + 30 days. No training on user
  text without consent. Evidence snippets redacted for codes/keys in logs.
- Fail-open for allow/warn surfaces if scanner errors (log + alert); fail-closed
  only for payment_note surface. Scanner must never block a payment already
  contracted on-platform (no escrow, no funds held by this system).
- Shadow mode first: log-only for >=2 weeks, measure false-positive rate on
  real traffic, enforce quarantine only if benign FP rate < 0.1% and Matt approves.
