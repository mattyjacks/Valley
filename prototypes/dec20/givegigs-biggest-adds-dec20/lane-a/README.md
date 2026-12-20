# Lane A — GiveGigs biggest adds (local batch, Dec 20, 2026)

**Status: prototype only. NO deploy, NO escrow, NO payments, no production data.**
Built in the Dec 20 batch queue; ships only when Matt says go, with the rest of the batch.

## What is here

| File | What |
|---|---|
| `src/reviews.js` | Verified reviews: completed-engagement parties only, double-blind reveal, anti-fake screening, moderation queue, Bayesian aggregate |
| `src/matching.js` | Instant matching: hard gates + explainable 0-100 scoring (skill 35 / rate 20 / availability 20 / location 15 / reputation 10), cascading offer queue with TTL |
| `test/reviews.test.js` | 16 tests |
| `test/matching.test.js` | 14 tests (incl. 10,000-worker ranking < 500 ms) |
| `API-SPEC.md` | Route contract + error codes + events |
| `package.json` | `npm test` → `node --test test/*.test.js` (zero dependencies) |

Reused: scoring philosophy from `~/workspace/autonomous-money-dec18/bench-engine/03-matching-engine.md`
(hard gates before score). No prior reviews/matching packet existed in `~/workspace`.

## Run

```bash
cd ~/workspace/givegigs-biggest-adds-dec20/lane-a && npm test   # 30/30 passing
```

## Design decisions (flagged for Matt, defaults chosen)

1. **Verified = completed engagement party.** No engagement record, no review.
   This is the anti-fake foundation; everything else is screening on top.
2. **Double-blind reveal** (both submit, or 60-day window ends) prevents
   retaliation reviews. Trade-off: ratings appear slower. Alternative is
   immediate publish; one-line config change in spirit, but keep blind — it is
   what Airbnb/eBay converged on.
3. **Screening only holds, never deletes**: contact info, profanity, >5
   reviews/24h by one author, duplicate text across authors, 2 flags.
   Human moderation approves/removes; every action audited.
4. **Bayesian rating** (prior 3.8, weight 5): one 5-star ≈ 4.0, not 5.0.
   Matching consumes this score, so reviews and matching compose.
5. **Matching gates before score**: zero required skills, over max rate,
   onsite distance, insufficient hours, unavailable by start, blocked client,
   unverified email, timezone overlap. Excluded workers carry reasons.
6. **Rate floor** (at-budget = 40% of rate points) avoids race-to-the-bottom.
7. **New-worker boost** (+10% of reputation factor, <3 completed jobs) so
   incumbents do not permanently bury newcomers.
8. **Offer queue**: top candidate offered first (configurable batch), 15-min
   TTL, decline/expiry cascades instantly, max 3 active offers per worker,
   accept withdraws other offers. An offer is an invitation only — no money moves.

## Integration gates (all required before any deploy)

- [ ] Matt approves design decisions 2, 4, 7, 8 above (blind reveal, prior, boost, TTL/batch)
- [ ] Persistence: port in-memory Maps to Supabase tables (`reviews`, `match_jobs`,
      `match_offers`, audit log) with RLS; unique index on `(engagement_id, author_id)`
- [ ] Engagement source of truth: confirm which existing gig/job states count as
      "completed" and who can mark completion (client, worker, admin, timeout)
- [ ] Auth: derive author/worker identity server-side; admin role for moderation routes
- [ ] Abuse pass: Sybil/self-dealing (same person both sides via two accounts),
      review-ring graph checks beyond duplicate text, rate limits per IP/account
- [ ] Notifications via Giggles/Valley for offer/reveal events; respect per-user
      email quota and Micro Money rules — no new unmetered sends
- [ ] UI: review form, rating display with count, match shortlist with reasons,
      moderation screen; Simple Mode smart-chip routing if surfaced there
- [ ] Legal/ToS: review policy, removal/appeal process, defamation handling
- [ ] Batch rule: line up with the rest of the Dec 20 batch, deploy once on Matt's go
- [ ] Explicitly out of scope and still excluded: escrow (Matt, Dec 20 — maybe
      only when GiveGigs is much bigger)

## Known prototype limits

In-memory only (restart loses state), profanity list is a stub, no Sybil
detection, availability is hours/week + start date (no calendar), location is
lat/lng haversine (no geocoding), matching is a full scan (fine to ~100k
workers at measured speed; add skill index beyond that).
