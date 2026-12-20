# Chromebook swarm offload scheduler (Dec 20, 2026, local batch, no deploy)
Matt: "Make it so that we can offload computing work to the Chromebook swarm."
Builds on `valleybook-swarm-dec20` (opt-in consent/caps/sandbox/credits 14/14)
+ Ubuntu build farm lanes. Engine `scheduler.js`, tests `test.mjs` 12/12.

## Routing (fallback chain, never silent cloud spend)
1. **Swarm first** for batch jobs: 2 replicas on distinct devices AND distinct
   accounts (quorum hash verify), or 1 trusted device (rep >=0.95) + spot check.
   Scored by reputation, load, thermals, tier/RAM fit; eligibility re-checked
   per placement (consent, plugged, idle, thermal, metered, caps).
2. **Samsung build farm fallback** when swarm unavailable, and always for
   `trustedOnly` jobs (secrets/private code never leave house hardware).
   Capacity-gated (default 3 parallel, governor reserves cores per farm design).
3. **Cloud = proposal only**, `requiresMattApproval:true`. Full swarm+Samsung
   never auto-spends (Vast/cloud rule). Else queue-wait.
Interactive Valley voice/chat and QuickTalk (Matt hold) NEVER offload - latency
and hold. Batch Valley jobs offload: embeddings, STT/TTS batch, image batch,
render frames, transcode, Horde verify, web builds, test runs.

## Mechanics
- Chunking: jobs >60 est CPU-min split into <=60-min chunks with unit ranges
  (render frames 0-100/100-200...), parallel across swarm.
- Leases 90s + heartbeat/checkpoint (60s per swarm spec); expiry (unplug,
  revoke, vanish, thermal kill) requeues with checkpoint resume, quadratic
  backoff, dead-letter after 3 attempts for human review, never auto-ban.
- Priority queue + per-account fairness (least-served first within priority),
  idempotency keys on submit, global + per-type kill switches.
- Completion: quorum verify, then settle credits (contributor <=50% gross,
  2x model) - **shadow mode default**: credits simulated, no ledger writes,
  until Matt lifts after dogfood. Samsung completions credit nobody (house).
- API wiring sketch: build farm queue submits chunks; Valley Commander tools
  `swarm.offload/status/kill`; heartbeat endpoint returns lease or none;
  result endpoint feeds `complete()`. Verified-email keys, signed manifests,
  digest-pinned images inherited from swarm packet.

## Gates
Matt batch go; golden-board dogfood (kill latency/thermals); sandbox escape
review; prod DB queue/ledger; counsel consent/credits; shadow-mode metrics
(quorum mismatch, false quarantine, completion rate) before real credits.
