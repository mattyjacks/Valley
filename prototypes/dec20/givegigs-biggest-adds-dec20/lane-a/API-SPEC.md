# Lane A API spec (prototype contract, not deployed)

Auth: existing GiveGigs session/API key. Author/subject IDs are ALWAYS derived
server-side from the authenticated user + engagement record; client-supplied
`authorId`/`subjectId` are ignored in production (prototype passes them
explicitly only because it has no auth layer). Errors: `{ error: { code, message } }`
with the codes thrown by `src/reviews.js` / `src/matching.js`.

## Verified reviews

| Method | Route | Body / notes | Success |
|---|---|---|---|
| POST | `/api/reviews` | `{ engagementId, rating: 1-5 int, text, tags? }` — server checks engagement completed + caller is a party + 60-day window + no prior review | `201` review (`revealed:false` until double-blind lifts; `status:"held"` if screened) |
| PATCH | `/api/reviews/:id` | `{ rating?, text? }` — author only, pre-reveal, 48h window | `200` review |
| POST | `/api/reviews/:id/flag` | `{ reason }` — any non-author; 2 flags auto-hold | `200` |
| GET | `/api/users/:id/reviews` | public: published + revealed only | `200 { reviews[], aggregate }` |
| GET | `/api/users/:id/rating` | Bayesian aggregate `{ count, average, score, distribution, verifiedOnly:true }` | `200` |
| GET | `/api/admin/reviews/moderation` | admin only: held queue with `holdReasons`, flags | `200` |
| POST | `/api/admin/reviews/:id/moderate` | admin only `{ action: "approve" \| "remove" }`, audited | `200` |

Error codes: `ENGAGEMENT_NOT_FOUND` 404, `NOT_A_PARTY` 403, `NOT_COMPLETED` 409,
`DUPLICATE_REVIEW` 409, `WINDOW_EXPIRED` 410, `INVALID_RATING`/`INVALID_TEXT` 422,
`ALREADY_REVEALED`/`EDIT_WINDOW_EXPIRED` 409, `SELF_FLAG` 422.

Review object: `{ id, engagementId, kind: "gig"|"job", authorId, subjectId,
rating, text, tags, status: "published"|"held"|"removed", revealed, verified: true,
verification: "completed-engagement-party", createdAt, editedAt }`.

## Instant matching

| Method | Route | Body / notes | Success |
|---|---|---|---|
| POST | `/api/matches/preview` | `{ gig }` — rank without offering (client sees explainable shortlist) | `200 { matches[{workerId, score, breakdown}], excluded[{workerId, gateFailures}] }` |
| POST | `/api/matches` | `{ gigId }` — enqueue + immediately offer top candidate(s) | `201 { gigId, status, offers[] }` |
| GET | `/api/matches/:gigId` | status; lazily expires stale offers and cascades | `200` |
| POST | `/api/matches/:gigId/accept` | worker only, must hold a live offer; withdraws other offers | `200` |
| POST | `/api/matches/:gigId/decline` | worker only; instantly cascades to next-ranked | `200` |
| POST | `/api/matches/:gigId/cancel` | client only | `200` |

Breakdown factor: `{ score, max, reason }` for `skill|location|rate|availability|reputation`
(weights 35/15/20/20/10). Clients/workers see reasons, never a bare number.
Error codes: `GIG_NOT_FOUND` 404, `ALREADY_QUEUED` 409, `NO_LIVE_OFFER` 409.

## Events (for Valley/Giggles notifications, later)
`review.created`, `review.revealed`, `review.held`, `match.offered`,
`match.accepted`, `match.declined`, `match.expired`, `match.exhausted`.
Prototype records these in each service's in-memory `audit` array.
