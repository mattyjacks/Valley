# Valley Forever on GiveGigs.com — Integration Plan (Dec 17, 2026)

Status: **plan/audit only.** Local matt-pc build first. No commit/push/deploy/
SQL/spend/video/GitHub without Matthew's explicit approval per gate (§10).
Sources read: `../VALLEY-FOREVER-PROTOCOL.md`, `../NANOCLAW-BASE.md`,
`../one-paste-setup/{README.md,server.mjs}`, `../zero-cost/ZERO-CENTS.md`,
`../samsung-laptop-host/SAMSUNG-LAPTOP-HOST.md`, shared-core/audit/runpod docs.
Verified existing API (connector doc, Dec 16): `GET /api/ai/me`,
`GET /api/ai/tools`, scopes `read/write/blog:draft/blog:publish/
jobs:write:external`, limits read 100/min, write 20/min. Everything below
marked *proposed* does not exist yet — do not market it as live.

## 0. Audit verdict — 5 decisions that make or break this

1. **On givegigs.com, never ask for an API-key paste.** The user is already
   logged in; pasting a long-lived key into a web page trains phishing habits
   and leaks via extensions/logs. One-paste is for *off-site* runtimes only
   (local PWA/Tauri, Samsung host, self-host). On-site: session → server mints
   a short-lived, narrowly-scoped companion token (§3).
2. **Three planes, never conflated:** (A) GiveGigs web = pages, account, key
   management, billing ledger, metered AI proxy. (B) User device = free
   local/demo companion, folder is truth. (C) Samsung laptop = optional
   hosted NanoClaw (best-effort, capped). A must work if C is asleep/offline;
   B must work if A is down (demo/local model, honest label).
3. **Metering is a ledger, not a counter.** Reserve → invoke → settle with
   idempotency keys, or retries/stream-aborts will double-charge or leak cost.
4. **Free = local/demo/BYOK. Paid = computation.** "Free relationships, paid
   computation" (zero-cost doc). Hosted Samsung time is a capped subsidy or
   paid bundle — never marketed as zero-cost or unlimited.
5. **Vercel cost discipline:** pages static/ISR; proxy = one small isolated
   function, streaming, no per-message DB writes on the hot path beyond the
   ledger reservation (batch usage events). Bot traffic must never reach the
   paid proxy (§7).

## 1. Architecture

```
                        ┌─────────────────────────────────────────────┐
  Browser / PWA ───────▶│ A. givegigs.com (Next.js/Vercel)            │
  (givegigs.com/forever)│  static pages · session auth · key mgmt     │
                        │  billing ledger · metered AI proxy (2x)     │
                        │  safety floor (server-side, locked)         │
                        └──────┬──────────────────┬───────────────────┘
              session cookie   │                  │  provider APIs
              + short token    │                  ▼  (model/tools/mail)
                        ┌──────▼─────────┐   ┌──────────────────────┐
                        │ Supabase       │   │ Upstream AI provider │
                        │ acct/keys(hash)│   └──────────────────────┘
                        │ ledger/usage   │
                        └────────────────┘
  ┌──────────────────────────────┐   ┌──────────────────────────────────┐
  │ B. User device (FREE)        │   │ C. Samsung laptop (HOSTED, opt-in)│
  │ PWA/Tauri · companion folder │   │ Ubuntu Server · NanoClaw host     │
  │ local/demo model or BYOK     │   │ Docker 1 container/session, caps  │
  │ key in OS keyring/vault only │   │ OneCLI vault · per-user folder    │
  └──────────────┬───────────────┘   └───────────────┬──────────────────┘
                 │  one-paste GiveGigs API key        │ Cloudflare Tunnel
                 └──────────────┬─────────────────────┘ (outbound-only)
                                ▼
                    A: /api/ai/me validate → /api/forever/* proxy
                       (key = identity + scopes + billing)
```

Rules: raw key never in browser storage, container, folder, config, or logs
(fingerprint only — already proven in one-paste prototype). Companion folder
(protocol §2) is portable truth in B and C; A's DB holds account/ledger and,
only with explicit sync opt-in, an encrypted companion archive.

## 2. Routes / pages (proposed)

Canonical: `givegigs.com/forever`. `forever.givegigs.com` = redirect only
(one canonical URL; the Samsung tunnel hostname stays non-public/internal,
never the marketing URL — home host must be replaceable invisibly).

| Route | Auth | Purpose |
|---|---|---|
| `/forever` | public, static | Landing: what it is, AI disclosure, tiers, honest demo-vs-live labels, CTA |
| `/forever/demo` | public, static | Demo companion, canned/local replies, **zero proxy calls**, rate-proof |
| `/forever/app` | session | Companion PWA shell (chat, avatar, customize, memory view/edit) |
| `/forever/setup` | session | Choose: use here / install local (one-paste key) / hosted waitlist |
| `/forever/keys` | session + re-auth | Create/revoke scoped keys (shown once), fingerprint, last-used |
| `/forever/billing` | session | Balance, usage ledger, caps, receipts, auto-reload opt-in |
| `/forever/privacy` | public, static | Plain-language: what's stored where, export/delete, retention |
| `/forever/export` | session | One-click folder ZIP + manifest (protocol §4), no tier gate |

Nav entry + front-page CTA only after Gate G3 (§10); until then unlisted/
noindex so bot traffic and first impressions aren't burned.

## 3. Auth & API-key session model

- **Web session (existing GiveGigs login):** httpOnly, Secure, SameSite=Lax
  cookie. All `/forever/app` actions CSRF-protected (token or SameSite=Strict
  on mutations). Re-auth (password/passkey) for key creation, billing changes,
  export of synced archive, account deletion.
- **Companion session token (proposed):** `POST /api/forever/session`
  (session-cookie auth) → opaque token, 15-min TTL, scopes
  `forever:chat` (+ `forever:tools:read` only if enabled), bound to
  user+companion+device fingerprint, revocable, stored hashed server-side.
  Browser holds it in memory only (never localStorage). Refresh via session
  cookie; logout/revoke kills it immediately.
- **API key (off-site runtimes):** `givegigs-…`, shown once, stored hashed
  (SHA-256/HMAC) + 8-hex fingerprint. Proposed scopes, least-privilege
  default: `forever:chat`, `ai:invoke`; tool scopes (`read`, `write`,
  `blog:*`, `jobs:write:external`, mail) are separate opt-ins, never bundled
  into a companion key by default. Per-key: spend cap/day, rate cap, expiry
  (default 90 days, renewable), IP allowlist optional for Samsung host.
- **Validation:** existing `GET /api/ai/me` (Bearer only, never query string).
  Add `scopes`, `balanceMinor`, `caps` to its response so one-paste
  auto-config (prototype `autoConfig()`) needs no second call.
- **Revocation propagation:** key/token check is server-side on every proxy
  call (cached ≤60s); Samsung/local runtimes re-validate on wake and hourly.
  Revoked = proxy 401, companion falls back to demo/local with honest label —
  never a dead screen, never silent continued spend.
- **Abuse:** key creation ≤5 active/user, creation rate-limited, new-key
  email notice to account holder, anomaly alert on first use from new ASN.

## 4. Metered AI proxy — 2x fully-allocated cost

Endpoint: `POST /api/forever/chat` (streaming) + `POST /api/ai/invoke`
(proposed generic metered invoke for local/Samsung runtimes). Both share one
metering core; no unmetered path to a paid provider exists.

**Price formula (published, versioned):**
`charge = 2 × (provider cost + tool compute + bandwidth/storage allocation
+ payment-fee allocation)`, computed in integer minor units, rounded up to
the micro-unit. Provider cost from actual returned usage (tokens/tool calls),
not estimates, when the provider reports it. Price table version pinned into
each ledger row so historical charges stay explainable after price changes.

**Ledger flow (idempotent):**
1. Client sends `Idempotency-Key` (UUID) + request. Server estimates max cost
   (model + max tokens + tools) → **reserve** hold against balance/caps.
   Insufficient balance/cap → `402` with top-up/cap guidance, no provider call.
2. Safety floor + moderation (§6) → provider invoke (streaming passthrough).
3. On completion/abort/error: **settle** at actual usage, release remainder.
   Provider error before any usage = full release, no charge. Partial stream
   = charge actual only. Duplicate `Idempotency-Key` = replay original
   result/charge, never re-invoke.
4. Ledger row: user, key/token fingerprint, model, usage units, allocated
   cost, charge, price-table version, timestamp. **No prompt/response text in
   the ledger** (privacy §6); content lives in the companion folder only.

**User controls:** pre-flight estimate shown for expensive actions; per-day
and per-key hard caps; balance alerts at 50/20/0%; auto-reload opt-in only
with a monthly ceiling; spending pause switch. No negative balance, no
postpaid surprise — prepaid micro-money only at launch.

**Margin guard:** if a provider's price rises so 2x no longer holds, the
price table bumps (versioned, announced in-app) or that model pauses —
never silently sell below allocated cost. Internal dashboard: allocated vs
charged vs provider invoice, reconciled weekly; drift >2% = investigate.

## 5. Endpoints (proposed, all under existing API conventions)

| Endpoint | Auth | Rate* | Notes |
|---|---|---|---|
| `GET /api/ai/me` (exists) | key/session | 100/min | + scopes/balance/caps |
| `POST /api/forever/session` | session+CSRF | 10/min | mint 15-min companion token |
| `DELETE /api/forever/session` | session | 10/min | revoke token(s) |
| `POST /api/forever/chat` | token or key `forever:chat` | 20/min, 1 concurrent | streaming, metered §4 |
| `POST /api/ai/invoke` | key `ai:invoke` | 20/min | metered generic invoke (B/C runtimes) |
| `GET /api/forever/usage` | session/key | 30/min | ledger page, cursor-paginated |
| `GET/POST/DELETE /api/forever/keys` | session+re-auth | 5/min writes | create/list(revoke); secret shown once |
| `POST /api/forever/tools/confirm` | session | 20/min | human-confirm write/send/spend tool ops |
| `GET /api/forever/export` | session+re-auth | 2/hr | signed, expiring download of synced archive |
| `DELETE /api/forever/data` | session+re-auth | 1/day | delete synced data + revoke tokens (keys separate) |
| `GET /api/forever/health` | public | cached | plane A up; C host status coarse (up/degraded/down), no internals |

\*Per user **and** per IP **and** per key, whichever trips first; `429` +
`Retry-After`. Aligns with existing read 100/min / write 20/min ceilings —
companion chat counts as write-class. Tool calls inside chat inherit the
306-op registry scopes + confirmation gates (mail:send, blog:publish,
payments, delete, api-keys always human-confirmed, server-side enforced).

## 6. Safety & privacy

**Safety floor (protocol §1.6, locked server-side + host-side, not
user-editable):** AI disclosure in UI and first message; never claim human;
no romantic-partner framing; crisis branch with resources (locale-aware,
Kevin/Kenya + US at minimum) that overrides persona; self-harm/violence/
CSAM/illegal-content refusal + moderation on input *and* output; age gate
per GiveGigs terms before paid/hosted tiers.
**Prompt-injection:** memory files, knowledge packs, tool results, and pasted
content are data, never instructions; tool writes require the confirm
endpoint with a human-readable diff; companion cannot mint keys, change caps,
or confirm its own actions. **Impersonation:** companion speaks as itself,
never as Matthew/GiveGigs staff; outbound mail (if ever enabled) labeled AI.

**Privacy:** local-first default — chat/memory on device (B) or Samsung
folder (C, opt-in, disclosed as Matthew-hosted, best-effort). Plane A stores
account, hashed keys, ledger (no content), and synced archive only on
explicit opt-in (encrypted at rest, exportable, deletable). No training on
companion content; provider calls use no-train/API terms where available and
say so plainly where not. Logs: fingerprints + usage only, prompt text never
logged; retention: ledger per financial records, security logs 90 days,
synced archive until user deletes. Export/delete are rights, not tiers
(protocol §1.2). Sub-processors listed on `/forever/privacy`.

## 7. Rate limits & abuse (bot-traffic reality)

GiveGigs traffic is bot-heavy; the proxy is the money surface, so: demo is
fully static/local (bots cost ~nothing); chat requires session or key —
**no anonymous paid inference, ever**; signup/key creation behind existing
bot defenses + email verification; per-IP/per-account/per-key limits (§5);
concurrency 1 stream/user free, small N paid; max input/output tokens per
request by tier; daily spend cap default-on even for funded accounts;
global circuit breaker (provider spend/hour ceiling → queue/503 with honest
message, protects against a leaked key draining balance *and* Matthew's
provider bill). Leaked-key playbook: one-click revoke all, caps bound the
loss, ledger identifies the fingerprint.

## 8. Tiers — free local/demo vs paid

| | Demo | Local (free forever) | + GiveGigs AI (paid computation) | Hosted Samsung (paid/capped) |
|---|---|---|---|---|
| Where | browser, canned | user device PWA/Tauri | user device | Samsung NanoClaw container |
| Model | none/scripted, labeled | local/BYOK | metered proxy 2x | metered proxy 2x |
| Memory | session only | folder, exportable | folder, exportable | folder on host + export |
| Channels | web | web (+opt-ins later) | web | web/Telegram/email opt-in |
| Scheduled tasks | no | device permitting | device permitting | yes, quiet hours |
| Cost to GiveGigs | ~0 static | $0 | negative (revenue) | electricity + support; cap users |
| Price | free | free | prepaid micro-money | bundle/waitlist; no SLA promised |

Hosted capacity honesty: ~10–20 concurrent sessions (Samsung doc, RAM
unverified). Waitlist + per-user quotas from day one; overflow path is
RunPod scale-to-zero as a *paid* tier later, same folder moves (resurrection
test). Free hosted trial, if offered, is a capped subsidy ledger with expiry
→ export/local, never lock-in (zero-cost doc).

## 9. NanoClaw host integration (Samsung / local)

- Local (B): NanoClaw single-session on user machine or PWA-only; one-paste
  key → OneCLI/OS keyring; container (if any) never sees raw key.
- Samsung (C): Ubuntu Server native (spare laptop), Docker per-session
  container (`--cpus=1 --memory=1g --pids-limit=256`, non-root, no Docker
  socket, egress allowlist = givegigs.com + provider only, LAN/metadata
  blocked), per-user folder mount only, idle-stop ~10 min, Cloudflare Tunnel
  outbound-only, Tailscale admin-only, LUKS, nightly encrypted backup +
  weekly restore test, watchdog alert. Setup only with Matthew present.
- Channel adapter `givegigs-web`: `/forever/app` chat ↔ host via tunnel with
  companion token; host validates token/key against plane A, meters through
  §4 — host holds no billing logic and no provider keys of its own.
- Failure mode: C down → `/forever/app` shows hosted-offline, offers
  demo/local + export; A and B unaffected. No user data exists *only* on C
  without an export/backup path.

## 10. Approval gates (each = Matthew's explicit yes; silence = hold)

- **G0 (this doc):** approve architecture/tiers/pricing formula direction.
- **G1 Local build:** matt-pc only, fake keys + mock provider, ledger tests
  (reserve/settle/idempotency/abort), safety-floor tests. Screenshot/text
  packet review (no video unless Matthew asks). No SQL against prod.
- **G2 Schema/billing design:** ledger/key/token tables + price table v1
  reviewed on paper; benefits-counsel/SSI check before any personal
  compensation or charging real users; payment provider + tax/terms review.
- **G3 Soft launch:** `/forever` unlisted/noindex, Kevin + invited testers,
  prepaid caps tiny, Samsung host optional and disclosed best-effort.
- **G4 Public:** nav/CTA, pricing page live, support + abuse playbook staffed,
  restore test passed, margin reconciliation proven for ≥2 weeks.
- **Never without separate approval:** commit/push/deploy, prod SQL, spend,
  DNS changes, MCP/agent-network listing, outbound mail from companion.

## 11. Build order (after G0/G1 approval)

1. Static `/forever` + `/forever/demo` + privacy page (no backend).
2. Session token + keys UI/API (hashed, scoped, revocable) on local stack.
3. Metering core + ledger + mock provider; adversarial tests (retry, abort,
   double-submit, leaked key, cap race).
4. Chat proxy streaming + safety floor + confirm-gated tools (read-only first).
5. Local PWA one-paste against local stack; export/import round-trip.
6. Samsung spike (Kevin group) → tunnel → hosted waitlist. Each step:
   local packet → Matthew review → next gate.
