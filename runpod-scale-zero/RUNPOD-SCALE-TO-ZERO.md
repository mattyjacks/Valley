# Valley Forever — RunPod CPU scale-to-zero (Dec 17, 2026)

Matthew: start VM on login, stop when idle, not running all the time.
**Answer: yes.** Local spec + mock only — no spend/deploy/video.

## Critical architecture correction
NanoClaw normally = Node host spawning a Docker container per session.
**RunPod Pods cannot run Docker inside** (RunPod runs Docker for you; no
privileged mode — docs.runpod.io/migrate/lambda, /migrate/paperspace).
So invert it: **the Pod IS the NanoClaw session container.**
- Image `valley-forever:nanoclaw-session`: NanoClaw agent runtime in
  single-session mode (no inner Docker), companion folder at `/workspace`,
  HTTP/WebSocket server on 8080, health `/ping`.
- Isolation = one Pod per user (stronger than inner containers: separate
  host assignment, own network volume, own credentials scope).
- Self-hosted NanoClaw (matt-pc/WSL2) keeps host+inner-Docker shape;
  same companion folder/protocol both ways (hundreds-of-years portability).

## Two RunPod shapes compared
| | CPU Pod per user (recommended) | Serverless CPU flex |
|---|---|---|
| Rate | ~$0.03/vCPU-hr | ~$0.036/vCPU-hr |
| Scale-to-zero | Orchestrator terminates on idle | Native, idle timeout (5s default) |
| Session | Long-lived, WebSocket, scheduled tasks while awake | Request/job shaped; LB endpoint drops when busy, 5.5-min timeout |
| State | Network volume mounted | Network volume mountable |
| Fit | Companion session (chat+tools+memory) | Stateless bursts (embeddings, batch) later |

Use Pods for the companion; Serverless later for stateless jobs.

## Lifecycle
```
asleep ──login (prewarm) or first message──▶ warming ──/ping 200──▶ awake
  ▲                                                                    │
  └──── idle 10 min (no heartbeat/message/tool) ── terminate ◀─────────┘
        safety: stopAt = start+8h (RunPod auto-stop even if we die)
```
- **Orchestrator** (always-on, tiny): GiveGigs backend function/cron —
  NOT a VM. Holds user→podId lease in DB, RunPod API key server-side only.
- `ensureSession(userId)` idempotent + per-user lock: login prewarm and
  first-message race create exactly ONE pod (mock-tested).
- **Terminate, don't stop:** CPU Pods can't have a persistent volume disk;
  state lives on a **network volume** (survives terminate, DC-scoped,
  ~$0.07/GB-mo). Stopped pods stay pinned to one host with restart-capacity
  risk; terminate frees it and next wake creates fresh in same DC on same
  volume. Container disk is ephemeral — never store state there.
- Idle: client heartbeat 60s while app open + message/tool activity;
  10-min idle → graceful flush (memory/threads to volume, manifest
  checksum) → terminate. Scheduled tasks (morning check-in) = orchestrator
  wakes pod, delivers, idle-sleeps. Quiet hours respected.
- **Cold start:** image pull (cached on host when lucky) + boot + mount +
  NanoClaw start. Budget UX for ~30s–3min worst case (measure in spike;
  FlashBoot claims are Serverless, don't promise). UX: avatar "waking up"
  thinking state, message queued client-side, streamed when awake;
  login-prewarm hides most of it. Slim image, no model weights (model =
  GiveGigs API), lazy feature registry.
- Capacity failure on create: retry other DC only if volume replicated
  there (v1: single DC, queue + honest "waking queue" message, demo-mode
  replies meanwhile). Never silently lose the message.

## Session affinity
- Lease record: `{userId, podId, volumeId, dc, state, createdAt, lastSeen,
  stopAt}`. All traffic via orchestrator-issued signed session token →
  pod proxy URL (`https://{podId}-8080.proxy.runpod.net` pattern; verify
  exact proxy host in spike). Client never holds RunPod key or raw pod
  credentials. Reconnect = same lease while awake; new podId after sleep
  is invisible to client (token reissued).
- One active pod per user enforced by lock + DB unique constraint;
  multi-device = same pod, channel fan-out inside session.

## API lifecycle (REST v2, verify fields in spike)
- Create: `POST https://api.runpod.io/v2/pods` (CPU flavor via
  `GET /v2/catalog/cpus`, image, ports `8080/http`, network volume mount,
  `stopAt`). Auth: `Authorization: Bearer <RUNPOD_KEY>`, scope `pods:write`.
- Poll: `GET /v2/pods/{id}` until RUNNING + own `/ping` 200.
- Stop/terminate: `POST /v2/pods/{id}/action {"action":"terminate"}`
  (also `start|stop|restart`; DELETE = terminate).
- Volumes: `/v2/network-volumes`. Billing check: `/v2/billing/*`.
- Reconciler cron (5 min): list pods vs leases → kill orphans, fix drift,
  enforce max-session + daily spend cap per user + global kill switch.

## Cost model (2 vCPU, $0.06/hr; 10 GB volume $0.70/mo)
| Use | Compute/mo | Total/user/mo |
|---|---|---|
| Asleep all month | $0 | **$0.70** |
| 1 hr/day | $1.83 | $2.53 |
| 2 hr/day | $3.65 | $4.35 |
| 4 hr/day | $7.31 | $8.01 |
| 8 hr/day | $14.61 | $15.31 |
| 24/7 (no scale-zero) | $43.83 | $44.53 |
- 4 vCPU doubles compute. Model/API cost separate (GiveGigs metered,
  2x-cost rule). At $4.35/user/mo infra, a $10–25 prepaid bundle covers
  compute+storage with margin before model costs — price after spike
  measures real cold-start/idle waste. SSI/monetization gate before charging.
- Shared-pod alternative (one 4-vCPU pod, many users, process isolation):
  ~$29/mo at 8 hr/day total, but weaker isolation + no inner Docker either;
  rejected for v1 trust story, revisit if per-user cost blocks free tier.

## Security
- RunPod key: orchestrator only, scoped, rotatable; never in client/pod.
- User GiveGigs key: one-paste setup → vault (OneCLI/server proxy);
  pod gets short-lived bootstrap token, exchanges for scoped session
  credentials; raw key never in env/image/volume/logs (protocol rule).
- Pod ingress: only 8080/http via proxy + signed session token, expiry
  = lease; no SSH port in prod. Egress allowlist: GiveGigs API + model
  provider only. Tool writes (mail/pay/delete) human-confirmation gated.
- Volume per user; encryption at rest per RunPod + optional age-encrypted
  archive export (user-held key). Delete account = terminate + volume
  delete + export offered first.
- Abuse: per-user daily compute cap, max pods global, rate-limit wake
  (login spam = cost attack), CAPTCHA/account gate before first wake.

## Mock prototype (this folder, tests pass)
`orchestrator.mjs` + `test.mjs`: login/message race → one pod, heartbeat
keeps awake, idle terminate, re-wake fresh pod same volume, capacity
failure clean, cost model. `node test.mjs` → ALL PASS. No network calls.

## Spike gates (Matthew approval + spend cap before any)
1. Verify CPU flavor/price/DC + network volume attach on CPU pod live.
2. Measure cold start p50/p95 (create→/ping) ×20, idle billing = volume only.
3. Confirm proxy URL/auth, stopAt behavior, terminate billing stop.
4. NanoClaw single-session image boots <1 GB RAM on 2 vCPU.
Sources: runpod.io articles/blog Dec 2026; docs.runpod.io API v2 pods,
migrate/lambda, migrate/paperspace (read Dec 17, 2026). Prices verify live.
