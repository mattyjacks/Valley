# Valley Forever — Local Desktop Always-On + Phone Remote + Cloud Agents (Dec 17, 2026)

Swarm design (3 tracks: tunnel/identity, sync/failover, ops/cost) + mock prototype/tests.
**No deploy, no install, no commit.** Builds on: NanoClaw base, extensions v1 bundle,
Valley Forever Protocol (folder truth), Resource Governor, zero-cents, Samsung host,
RunPod scale-to-zero, token-efficient engine. Casual + business = separate agent groups;
emoji text-only, never narrated (TTS strips).

## The answer in one page

Yes — this is the right shape, and it's how Valley Forever beats hosted-only companions:

```
                 ┌──────────────────────── GiveGigs cloud (paid, optional) ───────────────────────┐
                 │  Relay/rendezvous (presence, lease, queue) · encrypted blobs · metered AI     │
                 │  Cloud agent (scale-to-zero NanoClaw) — only under lease + prepaid balance    │
                 └───────▲───────────────────────────────▲───────────────────────▲───────────────┘
              outbound WSS/QUIC, E2E encrypted    push (visible)      lease/queue only
                 ┌───────┴───────────────┐        ┌──────┴──────┐
                 │ HOME DESKTOP (primary)│◄──────►│   PHONE     │  direct P2P upgrade when possible
                 │ NanoClaw host+groups  │ paired │ PWA/native  │  (LAN / WireGuard / WebRTC)
                 │ local SLM + Governor  │ device │ thin client │
                 │ folder truth, vault   │        │ cache+queue │
                 └───────────────────────┘        └─────────────┘
```

- **Desktop left on = your own private cloud.** Phone talks to it from anywhere.
  No port-forwarding, works behind CGNAT, home IP never exposed.
- **Cloud is the understudy, not the owner.** When the desktop is off/asleep/unreachable,
  a cloud agent answers (read-only from last sync by default; full writer only after
  explicit lease transfer) — paid, capped, prepaid. When desktop returns, it reclaims.
- **Zero-cents local stays true:** GiveGigs marginal cost for local-only users ≈ relay
  bytes (included quota). User pays their own electricity (honest: ~$3–9/mo typical,
  see cost table — never claim literally zero total). Cloud/model = paid computation,
  metered 2× fully-allocated cost, reserve→invoke→settle.
- **One setup step preserved:** paste GiveGigs API key on desktop. Phone pairing is a
  QR scan, not a second account/key. Phone **never** holds the GiveGigs key.

## 1. Secure tunnel + identity + phone access

### Default: GiveGigs rendezvous + outbound-only E2E relay, P2P upgrade
Home daemon binds loopback/LAN only, dials **out** (WSS/QUIC) to GiveGigs relay.
Phone dials relay; relay splices two outbound connections — no inbound ports, no
public IP, CGNAT-proof. Payload is end-to-end encrypted (device keys, below) so the
relay sees only metadata (sizes/timing/device IDs/IPs — disclose this).
When both ends can hole-punch (same LAN, friendly NAT), upgrade to direct
WireGuard/WebRTC data channel; relay becomes signaling + fallback. This is the
Tailscale pattern, but inside Valley Forever so setup stays one key + one QR.

### Alternatives — when each fits
| Option | Verdict |
|---|---|
| **GiveGigs relay (default)** | One-key setup, lease/presence/queue/push in one place, E2E payload. We operate it; cost = tiny text relay. |
| Tailscale / Headscale | Excellent power-user/admin path (Matthew's own machines). Free Personal: 6 users, unlimited user devices, non-commercial (Dec 2026 checks; verify live). But per-user tailnet signup breaks one-step setup for customers; never put customers on Matthew's tailnet. Headscale = self-host escape hatch. |
| Cloudflare Tunnel | Great for Matthew's Samsung host / public hostname (outbound-only, 1,000 tunnels/account included Dec 2026 checks). TLS terminates at Cloudflare = they see plaintext HTTP unless app-layer E2E on top; needs domain on Cloudflare. Use for hosted tier, not as the customer-phone default. |
| Self-host WireGuard / frp | Sovereign/BYOK tier. frp/WireGuard need a public-IP VPS or port-forward; support burden. Document, don't default. |
| ngrok-like | Dev only. Free limits/interstitials, third-party plaintext, breaks zero-cost at scale. |
| Direct IPv6 / port-forward | **Never default.** Exposes home IP + listening service to internet scanning; CGNAT breaks it anyway. |

### Identity & pairing
- **Desktop** holds GiveGigs key in vault (Iron Proxy/OneCLI pattern; key never in
  container, folder, logs, or phone). Key is scoped/revocable/spend-capped server-side.
- **Device keys:** each device (desktop, phone, cloud agent) generates Ed25519 identity
  + X25519 encryption keypair; private keys in OS keychain/Keystore/Secure Enclave
  where available. Companion master key wrapped per-device (age-style envelope).
- **Pairing:** desktop shows QR (single-use, 10-min expiry, hashed at rest) + short
  compare-code; phone scans, both show same code, user confirms. Optional passkey/
  WebAuthn for GiveGigs account recovery — never the only path (lockout risk).
- **Sessions:** phone gets short-lived scoped tokens (`chat`, `memory:read/append`),
  refreshed via device-key signature. Confirm-required scopes (send/pay/delete/
  publish/api-keys) are **not** in phone session by default; each such action needs
  live approval card (biometric on phone or desktop confirm).
- **Revocation:** device list in app; revoke = relay rejects device key + master-key
  re-wrap + session kill. Lost phone ≠ lost companion (desktop/cloud still hold folder).
- **Mode isolation:** casual/business are separate NanoClaw groups (separate memory/
  mounts/grants). Phone session is bound to one mode at a time; switching mode =
  switching group + token, not a prompt swap. Flirty emoji set casual-only.

### Push & phone reality
- PWA first (installable, home-screen). iOS Web Push: iOS 16.4+, Home Screen web app
  only, user-gesture permission, **every push must show a visible notification**
  (no silent push; Apple revokes otherwise). Android Chrome Web Push is more capable.
  Native app later for reliable background voice/APNs-FCM — same protocol underneath.
- Push payload = "Valley has something" + opaque ID only. Content fetched E2E after open.
- Phone is thin: avatar/TTS/STT on phone, cached snapshot for offline reading,
  outbox queue for offline sending. Heavy agent/SLM work stays desktop/cloud.

## 2. Sync, failover, offline queue, wake

### Event log + single-writer lease (not full CRDT)
One human, append-mostly memory → immutable intent events + one materializer.
- **Desktop = default writer.** Only lease holder materializes into folder truth
  (`companion.json`, `memory/facts.jsonl`, `notes.md`, thread Markdown, `MANIFEST`).
- **Phone = proposer.** Signed proposal events; never edits canonical files directly.
- **Cloud = proposer/reader by default.** Writer only after explicit lease transfer.
  Desktop unreachable → cloud answers **read-only from last synced snapshot** and
  queues proposals. Useful, incapable of split-brain.
- Event: `{id:UUIDv7, device_id, device_seq, hlc, base_manifest_sha256, type, payload,
  class, expires_at, signature}`. Writer assigns `writer_seq` = total order.
- Lease `{holder, epoch, expires_at}` renewed 30s / TTL 90s. `epoch` = fencing token;
  relay + writer reject old-epoch writes. Partitioned ex-writer cannot overwrite successor.

States: `DesktopWriter → DesktopSuspect (heartbeat missed 90s) → CloudReadOnly |
CloudWriter (lease expired + user confirms / preauthorized policy + grace) →
Handover (desktop returns, epoch+1, MANIFEST verified) → DesktopWriter`.
`LocalOnly` (relay down, desktop up) = full local function, sync queued — safe failure.
Divergence after partition → `ConflictReview`: events preserved as proposals, surfaced,
never silently merged/dropped.

### Conflict rules
| Data | Rule |
|---|---|
| Threads | Append-only turns by event ID; edits/deletes = new events; delete wins, history kept |
| `facts.jsonl` | Append-only + `supersedes`/`retracts`; contradictions flagged, not auto-resolved |
| `notes.md` | Section 3-way merge vs base manifest; same-section clash → `notes.conflict-<id>.md` for review |
| Settings | Per-key LWW by `(hlc, device_id)`, desktop wins ties; safety keys (caps/permissions/mode locks) need writer or explicit phone confirm |
| Forget/delete | Tombstone events → caches; relay blobs crypto-shredded (destroy per-snapshot keys) |

### Encrypted relay/archive
GiveGigs relay: Durable-Object-style per-companion coordinator (lease/presence/queue)
+ object storage (R2-class) for encrypted event/snapshot blobs. Free-tier object
storage (10 GB-mo, free egress class) makes text companions ~zero marginal; meter
bytes/ops vs balance with generous included quota. E2E regardless of host:
ChaCha20-Poly1305, master key wrapped to each device X25519 (age envelope fits).
Snapshots content-addressed by ciphertext SHA-256 = `MANIFEST` chain.
Optional mirrors: user Drive/private Git (archive, bad queue), Syncthing LAN mirror
(conflict copies — mirror only, never arbiter). **Reject IPFS** for private sync
(pinning persistence, public CIDs, no forced deletion).

### Offline queue
Outbox per device, at-least-once + dedupe by event ID = exactly-once effect.
Per-device FIFO, per-thread causal order, backoff+jitter, UI-visible states
`queued → sent → acked → materialized/rejected/expired`.
- **Class A auto-replay:** chat, fact proposals, notes appends, reads. Idempotent.
- **Class B never auto-replay:** send/spend/publish/delete/permission changes.
  Expire (default 1h), re-present with fresh context for human confirm on reconnect.
  Pass event ID as external idempotency key; unknown outcome → `uncertain`, ask,
  never blind-retry a send. (Prototype enforces: confirm ops rejected from queue.)

### Wake — honest version
Primary strategy is **don't sleep**: plugged-in host, display off, prevent system
sleep while Valley Forever host mode is on (Governor caps protect games/work),
scheduled RTC wake for daily maintenance, WoL best-effort only.
- WoL magic packets don't cross routers; remote wake needs an always-on LAN sender
  (router/NAS/Pi/phone-at-home). Cloud cannot wake a home PC directly.
- Windows WoL from sleep/hibernate, not Fast Startup/shutdown; Modern Standby varies.
  macOS "wake for network access" ≠ guaranteed agent reachability; closed-lid laptops
  unreliable. Linux `ethtool wol g` + firmware, persisted.
- Phone UX tells truth: "Desktop asleep — answering from last sync 21:04, 3 messages
  queued" + buttons [Wake attempt] [Use cloud] [Wait]. Never fake live desktop.

## 3. Always-on desktop ops, updates, Governor

### Supervised native service
Tiny native **supervisor** separate from NanoClaw/SLM worker: owns boot, health,
updates, rollback, safe mode. Worker crash/update never takes down pairing/relay.
- Windows: service or Task Scheduler at logon/boot + WSL2/Docker for NanoClaw
  containers (native worker where possible; WSL2 memory balloon + Update reboots
  are the known pain — supervisor drains + auto-resumes after reboot).
- macOS: launchd LaunchAgent/Daemon; Linux: systemd user/system unit,
  `Restart=always`, watchdog heartbeat, resource caps (`CPUQuota`, `MemoryMax`).
- Health: supervisor pings worker + relay; crash-loop → safe mode (chat read-only,
  diagnostics bundle local, user notified) instead of infinite restart.
- Power: host mode = prevent sleep on AC, allow display off; on battery (laptop)
  default pause heavy SLM + warn; charge-limit guidance 60–80% for always-plugged
  laptops, battery inspect yearly, never run swollen battery. BIOS AC-recovery =
  power on. Wired ethernet preferred; DHCP reservation if Wi-Fi.
- Thermal: monitor temps, Governor shrinks duty cycle/context before throttling
  the user's foreground; alert on sustained >85°C (Samsung host guidance).

### Resource Governor integration (already built/tested)
Gaming 25% CPU/20% GPU/35% RAM/30% VRAM, Balanced 50/50/60/60, Max 90/95/85/90;
one slider sets caps; game detection auto-switches to Gaming, pauses heavy
generation; `mlock` off so foreground reclaims RAM; duty-cycle GPU throttle
(no portable hard GPU-% limiter — honest). Phone-remote turns obey same caps:
remote user never makes desktop owner's game stutter. Idle: SLM unloads,
containers stop (~10 min), folder on disk = $0 idle. Wake-on-message seconds locally.

### Updates
Signed releases (Ed25519), staged rollout (1%→10%→100%), A/B install dirs +
atomic switch, auto-rollback on health-check fail, protocol `schemaVersion`
compat window (additive changes; major = migration + 2-version overlap per
Protocol), update window user-chosen (default overnight, never mid-game/mid-call),
changelog in-app, "pause updates" honored except critical security (still notified).
Skills/tools: pinned version+hash, updates = new installs, auto-update OFF for
community skills (extensions doc vetting checklist). Diagnostics off by default;
no phoning home beyond relay presence + update check (both disclosed, disable-able
with honest loss of phone-remote/update safety).

### Backup / resurrection
Nightly encrypted snapshot → relay archive + optional user Drive/external drive;
weekly restore drill prompt; resurrection test = clean machine + Protocol spec +
archive + recovery phrase. Backups exclude raw GiveGigs key (re-paste on restore —
one step again). Export folder/ZIP anytime, no account needed to read it.

## 4. Cost — zero local, paid cloud (honest math)

Prototype-verified arithmetic (`local-cloud-hybrid/`, 9/9 tests):
| Shape | Cost/mo | Notes |
|---|---|---|
| Desktop already on for other reasons | ~$0 marginal | Valley idle ≈ unloaded; relay included quota |
| Desktop left on for Valley: 25W idle / 65W active 4h/day @ $0.30/kWh | **$6.94** (23.1 kWh) | User's electric bill, not GiveGigs. Mini-PC/laptop 10–15W idle → ~$3–5 |
| Samsung spare host (Matthew) | est. $2–6 | 15–40W class; verify watt meter |
| Cloud agent asleep (10GB volume only) | $0.70 | Scale-to-zero; or $0 if snapshot-only archive, no volume |
| Cloud agent 2h/day (2 vCPU @ $0.03/vCPU-hr + volume) | $4.35 | + metered model |
| Cloud agent 24/7 | $44.53 | Why home desktop wins; sell cloud as convenience/overflow |
| GiveGigs AI model turns | metered 2× fully-allocated cost | Prepaid $10–25, caps, reserve→invoke→settle; local SLM turns $0 |

Pricing shape: **Local free forever** (own hardware + local SLM + relay quota) →
**+GiveGigs AI** paid computation → **Hosted/cloud agent** paid-or-capped
(prepaid balance hard-stop; no balance = queue + read-only snapshot, never surprise bill).
SSI gate: no charging/payouts structure until benefits counsel/WIPA review (standing rule).

When cloud beats home: no spare machine, travel, desktop dead, heavy burst
(big model/tool jobs), team/shared companion, SLA need. When home wins: privacy,
cost, local files/tools/games, offline, ownership story. Hybrid = both, user chooses
per-turn policy: `local-only | local-first | cloud-when-away | cloud-always`.

## 5. What else to add (Matthew asked "what else")

1. **Presence & honesty UI:** desktop awake/asleep/offline, last-sync time, queue
   count, route badge per message (Local SLM / Desktop+GiveGigs AI / Cloud / Queued).
2. **Approval cards everywhere:** phone approve/deny send/spend/publish with diff;
   silence = hold, never consent (efficiency system rule).
3. **Scheduled autonomy with guardrails:** morning brief, check-ins, watchers —
   run on desktop if awake, cloud if leased, else queue; quiet hours; spend caps.
4. **Multi-desktop:** home + office + Samsung host as device set; one writer lease,
   others proposers; "make this the primary" explicit transfer.
5. **Family/team companions:** separate groups/folders/keys per person on one host;
   admin ≠ read access to others' memory (E2E per companion).
6. **LAN superpowers:** when phone is home, direct LAN path + local file/tool access
   (approval-gated), printer/NAS/home devices via curated skills only.
7. **Voice continuity:** start call on phone, desktop does heavy reasoning, avatar
   lip-sync on phone; emoji stripped before TTS; barge-in; offline whisper/Kokoro.
8. **Dead-man / legacy:** recovery phrase, trusted-contact export, inactivity policy
   user-set (Protocol hundreds-of-years goal) — opt-in, never default sharing.
9. **Abuse/spend brakes:** per-device rate limits, daily caps, relay quota, cloud
   balance hard-stop, anomaly alerts; compromised phone revoke in one tap.
10. **Migration both ways:** desktop→cloud→desktop folder move with MANIFEST verify;
    "leave GiveGigs" export that actually works (trust feature, churn reducer).

## 6. Build order (each Matthew-approved, local first)

1. **Relay spike:** rendezvous + E2E echo desktop↔phone PWA, QR pairing, presence.
2. **Queue/lease core:** event log, outbox, Class A/B, read-only cloud snapshot answers.
3. **Supervisor installers:** Win/mac/Linux service, Governor wiring, signed updates.
4. **Cloud agent:** scale-to-zero NanoClaw under lease, prepaid caps, handover drill.
5. **Hardening:** revocation, conflict review UI, backup/restore drill, red-team
   (stolen phone, partitioned desktop, relay compromise = metadata only).
No deploy/DNS/charging without explicit approval; SSI counsel before paid tiers.

## Prototype
`local-cloud-hybrid/` — zero-dep Node mock: route decision (desktop/cloud/queue/hold),
idempotent offline queue (confirm ops rejected), event merge, setting LWW,
power/cloud cost math, phone session scope. **Tests 9/9 pass.** Demo shows
desktop-fresh→desktop, desktop-off→cloud lease, desktop-off+mail:send→hold,
home $6.94/mo, cloud $0.70/$4.35/$44.53.

## Sources (verify live before shipping/pricing)
NanoClaw/extensions/protocol/Governor/Samsung/zero-cents docs in this folder ·
Tailscale pricing checks Dec 2026 (Personal free 6 users/unlimited devices,
non-commercial) · Cloudflare Tunnel outbound-only/1,000 tunnels checks Nov–Dec 2026 ·
Apple Web Push docs (iOS 16.4+ Home Screen, visible-notification rule) ·
Cloudflare R2 pricing (10 GB-mo free class) · age encryption spec ·
Syncthing syncing docs (conflict copies) · Microsoft WoL / Apple wake docs.
Vendor/free-tier claims are dated Dec 17, 2026 snapshots, not guarantees.
