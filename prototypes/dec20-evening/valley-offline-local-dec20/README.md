# Valley operates locally, no Wi-Fi (2026 AD)
Matt Dec 20 2026: Valley able to operate locally even when not signed into Wi-Fi.

## Promise
Power on, log in Master/Subadmin/User/Public, talk to Valley with zero network. No sign-in gate, no quota burn, no dead screen. Offline pill honest: "Offline - Valley local".

## Works offline
- Voice in: Moonshine local STT + Silero VAD, barge-in.
- Voice out: Kokoro Heart local (af_heart), browser speechSynthesis fallback.
- Brain: local model sized to hardware. Pink ASUS 4GB floor: small Gemma/Hermes-class quantized model, short context, Tier0 dispatcher commands zero-token (open app, volume, music, timers, files). Golden 8GB+: bigger local model. Honest: local brain is smaller than cloud; Valley says so plainly, never fakes cloud knowledge.
- Animated Valley: 2D poses/morphs/dance, backgrounds, outfit choice, 1-10 FPS governor 4GB.
- Local data: files, notes, calendar cached, contacts, documents, music, photos, search local index/embeddings, GiveGigs cached gigs/earn list read-only.
- Create offline: drafts, gigs, tasks, emails, applications queued in outbox shard, clearly labeled "will send when online", Master approves sends on reconnect per outbound rules. Nothing auto-sends silently.
- System: Wi-Fi join screen from Public, firmware bundled, settings, recovery codes, terms, help QR cached, stick swap/pull-safe, swarm paused (no earning offline, honest).

## Needs network (queued or paused, never broken)
Web search, live GiveGigs, email send/receive, cloud models/voices, payments/Micro Money purchase, swarm jobs, updates, heartbeat. Each shows queued/paused state + what happens on reconnect.

## Sync on reconnect
Outbox review -> send approved; calendar/notes conflict newest-wins with copy kept; quota meter reconciles (offline local = free, Tier 0); updates offered not forced; heartbeat resumes. Post-quantum hybrid transport when online per pq packet.

## Privacy/security
Offline = nothing leaves machine. Local model, local voice, encrypted shards LUKS. Public offline wipes logout same. No telemetry queued secretly; diagnostics opt-in only.

## Hardware tiers
4GB pink ASUS: STT tiny/base, Kokoro, small LLM, 2D 10FPS, one app. 8GB golden: base STT, mid LLM, 30FPS. 16GB+: large local, 3D. Model packs on stick/installer, signed hashes, swap model via Valley Stick.

Gates: Matt batch go, installer bake model packs (size vs 8GB stick), pink ASUS airplane-mode dogfood voice/chat/files/outbox, local model license/quality test, reconnect sync drills.
