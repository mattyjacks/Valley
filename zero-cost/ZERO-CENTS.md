# Valley Forever — zero cents/month/user (Dec 17, 2026)

## Honest answer
**$0.00 platform cost per user, asleep and active, is achievable — only by not
running their companion on our servers.** Compute moves to the user's device,
storage to the user's device/accounts, model to local/BYOK. Anyone promising
unlimited hosted AI compute+storage at literally $0 forever is hiding a payer:
free-tier subsidy (capped), ads, investors, or the user. We label each payer.

Three different "zeros" — never conflate in marketing:
1. **Zero to GiveGigs** (our bill): local-first + BYOK. ✅ design below.
2. **Zero to user**: only with local/demo model + own device/storage. GiveGigs
   metered key = user pays for computation (our 2x-cost model) — that's the
   business, not zero. Say "free relationships, paid computation."
3. **Zero total system cost**: impossible; electricity/device/model exist.
   We minimize + assign honestly.

## Architecture: local is the server
```
User phone/PC (PWA/Tauri, NanoClaw single-session locally)
 ├─ companion folder (protocol): IndexedDB/SQLite + export ZIP
 ├─ avatar/TTS/STT: on-device (WebSpeech/local voices)
 ├─ model: local small model/WebLLM/Ollama OR BYOK (GiveGigs key / own provider)
 ├─ tools: GiveGigs API direct from device with user key (scoped, confirm-gated)
 └─ sync (optional): user-owned Drive/Git/WebDAV, or P2P device-to-device
Optional thin relay (signaling/push/wake hints only, no companion state):
 Cloudflare Workers free tier, hard-capped; degrades to offline/local if capped.
Hosted RunPod pod = PAID convenience tier only, never the free default.
```
- Asleep: no pod, no volume, no server process. Folder sits on user disk = $0.
- Active: user's CPU/battery/data. Our marginal cost = $0 (direct API calls
  are metered to their key, revenue not cost, when they choose GiveGigs AI).
- One-paste GiveGigs key still the only setup; key in OS keyring/vault,
  never our DB. No key = demo/local mode still works.

## Kill the $0.70: delete volumes, snapshot to user storage
RunPod design paid $0.70/user/mo for a 10GB network volume while asleep.
Zero design: **no per-user volume ever.**
- Hosted session (paid tier): on idle, flush companion folder → encrypted
  archive → user's own storage (Drive/Git/download) or ephemeral object
  storage with TTL → terminate pod AND delete volume. Wake = restore archive.
- Archive is small: protocol folder target ≤50MB typical (text/JSON/SQLite;
  art/media referenced or user-stored, not duplicated centrally).
- Central archive hosting is a capped freebie, not a promise (math below).

## Free tiers: real limits, used only for relay
Checked Dec 17, 2026 (verify before relying; providers change terms):
- Cloudflare Workers Free: 100,000 req/day/account, 10ms CPU/invocation.
  Relay/signaling only fits; companion logic does not (by design — it's local).
- Cloudflare R2 free: 10GB-month, 1M Class A + 10M Class B ops/mo, no egress.
- Oracle Always Free: Ampere A1 2 OCPU/12GB total (halved Jun 2026 — proof
  free tiers shrink), 200GB block, 20GB object, idle-reclaim risk, capacity
  often unavailable, home-region only. One shared box, not per-user VMs.
- Rule: **never multi-account free-tier farming** (ToS/ban risk, Matthew's
  no-ban rule). One account, hard caps, graceful degrade, paid tier beyond.

## Cost proof (script: cost-proof.mjs, assumptions stated)
Local-first: compute $0 + storage $0 + model $0 (local/demo) + relay $0
(within cap) = **$0.00/user/mo at 100 / 1k / 10k / 100k users** — because
nothing per-user runs or sits on our infra. Scaling limit is support/relay,
not per-user infra.

If we centrally archived 50MB/user in R2 instead: 100 users=5GB (free),
1,000=50GB (over 10GB free), 10,000=500GB. Relay at 20 req/user/day:
1,000 users=20k/day (free), 10,000=200k/day (over Workers free).
→ Central storage/relay free only to ~200 archived / ~5,000 relay users.
Beyond: user storage (zero) or paid tier. That's the honest cliff.

RunPod hosted comparison (prior spec): asleep $0.70, 2h/day $4.35,
8h/day $15.31, 24/7 $44.53 per user/mo. Hosted = paid bundle territory
($10–25 prepaid), never free-default.

## Shared multi-tenant packing (bridge, not zero at scale)
One Oracle-free/shared box (2 OCPU/12GB) can pack many *mostly-idle*
sessions as processes (not VMs): e.g. 50–200 light sessions if each ≤50MB
RAM and model is remote/BYOK. Cost $0 while free tier lasts, but: finite,
idle-reclaim, weaker isolation, noisy neighbors, one abuse incident hurts
all. Use as capped beta/waitlist bridge with per-user quotas + export-first
design so eviction = move local, lose nothing. Not the hundreds-of-years base.

## P2P
Device-to-device sync/chat via WebRTC data channels; signaling through the
capped relay. Direct connection = $0 marginal. Honest catch: NAT traversal
sometimes needs TURN relay = bandwidth cost; fallback = user storage sync
(Drive/Git) or paid relay. P2P helps sync, doesn't create free model compute;
volunteer compute pools = trust/safety/abuse minefield, rejected for v1.

## Ads/subsidy accounting (separate ledger, never called zero cost)
If hosted free tier offered: cost/user (RunPod math) booked as subsidy,
funded by ads/affiliates/bundle margin; cap hours/storage; show internally
CAC + subsidy/user/mo; kill switch. "Free to user, subsidized by X" is
honest. "Zero cost" for hosted is not.

## Product tiers this implies
- **Valley Forever Local (free forever):** local compute/storage, demo/local
  model or BYOK, P2P/user-storage sync. $0 to us, $0 to user (own device).
- **Valley Forever + GiveGigs AI:** same local app, one-paste key, metered
  computation paid by user at 2x allocated cost. Our revenue tier.
- **Valley Forever Hosted (paid):** RunPod scale-to-zero pod, archive restore,
  always-reachable channels/scheduled tasks while paid. Bundle-priced.
- Free hosted trial: capped subsidy ledger, expiry → export/local, no lock-in.

## Risks/gates
Local model quality/perf varies by device (label honestly, demo fallback);
mobile background limits (scheduled tasks need hosted or OS notifications);
key security on device (keyring, scopes, confirm writes); free-tier terms
change (relay degradable); support burden is the real per-user cost at scale.
No spend/deploy in this design. Next: local NanoClaw spike + archive
export/import round-trip test (resurrection test from protocol).
