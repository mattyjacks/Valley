# Valley Forever — NanoClaw Extensions, Skills, Channels & Tools (Dec 17, 2026)

Swarm research (4 tracks: official NanoClaw, community/MCP, tool categories, security/token audit). **No install/commit.** Ranked for: GiveGigs API key = only setup step, local-first, super token-efficient, casual+business modes baked in, emoji text-only (never narrated), local SLM w/ resource cap, zero-cents/user goal.

## Verdict in one paragraph
NanoClaw (MIT, github.com/nanocoai/nanoclaw, ~31k stars, 54 host skills: 20 channels/4 providers/12 tools/16 ops/2 Slack + 4 container skills) is the right forkable core — trunk ships only infra + CLI channel, `/add-*` skills copy in only what you pick. But stock NanoClaw does NOT meet one-key/zero-cost: setup wants Docker/Node/pnpm + credential gateway + model credential + channel pairing. Valley Forever must pre-bundle and hide all of that behind the single GiveGigs key. Anything needing a second key/OAuth breaks the promise unless GiveGigs proxies it server-side or it's an explicit optional add-on. Winners are zero-key local.

## Tier 1 — Adopt for v1 bundle
| # | Extension | Why | License/cost | Token | Security |
|---|---|---|---|---|---|
|1|`/add-opencode` provider|Routes OpenAI-compatible endpoints incl. local SLM + (if GiveGigs exposes compat API) GiveGigs itself; per-group model, small-model routing|MIT-ish/$0 sw; tokens=GiveGigs/local|Small-model = main saver|Key in vault only; pin SDK+CLI together|
|2|Templates + separate agent groups (nanoclaw-templates)|Casual vs business = 2 groups, isolated persona/memory/mounts/containers; templates carry no secrets|MIT/$0|Short mode prompts; detail on demand|Group=blast radius; never share memory casual↔business|
|3|Credential gateway `/add-iron-proxy` (alt `/add-onecli`)|GiveGigs key never in container; Iron adds egress lockdown + approval cards + allowlists|$0 self-host|0|Egress lockdown OFF by default — must enable. OneCLI Nov 2026 GHSA-j39m-796j-gjm3 CVSS 9.0 default Postgres pw — verify rotated, DB unreachable from containers|
|4|Built-in `cli` + vendor `local-web` channel|Zero-credential desktop/web chat, 127.0.0.1|$0|Lowest|Localhost only, auth/TLS before any exposure|
|5|`/add-telegram`, `/add-discord`|Free bots, no public URL; Kevin/first users|$0|Cap Discord history|Pair-code, strict sender policy|
|6|`/add-rtk`|Bash output token compression, claimed 60–90% dev savings|$0|Negative (dev)|Pin/audit binary|
|7|`/add-anydoc` / MarkItDown|Local doc→Markdown, no hosted parser|MIT/$0|Net saver; chunk docs|Converted docs = untrusted (injection)|
|8|Agent Skills SKILL.md standard (curated pack)|Progressive disclosure: metadata always, body <5k tok on activation|Apache-2.0 examples; check per-skill|Best-in-class|Malicious skills exfiltrate — ship audited only, sandbox scripts|
|9|llama.cpp embed / Ollama detect|Local SLM zero-token tier: routing, summary, casual chat; escalate hard turns to GiveGigs|MIT/$0 local; vet model weights separately|Biggest lever|Loopback only, no auth by default; resource-cap % for gaming|
|10|SQLite+FTS5+sqlite-vec+local embeddings (alt Qdrant MCP)|Memory/RAG, 2-tool Qdrant MCP ~857 schema chars smallest measured|MIT/Apache, $0|300–1,500 tok/recall, top 3–8 chunks|Provenance-tag; memory poisoning is the risk|
|11|whisper.cpp STT + Kokoro-82M TTS|Offline voice, zero/min; emoji stripped before TTS|MIT / Apache-2.0, $0|0 LLM tok|Loopback only. Avoid Piper GPL-3.0 voices, F5/XTTS non-commercial weights|
|12|TalkingHead+three.js+owned GLB/VRM|Realtime word-synced avatar, mode outfits|MIT; asset rights separate|0|Sample avatars may be CC BY-NC — ship owned Valley only|
|13|MCP Fetch + Filesystem read-only + Time (fork/harden)|Cheapest web/files; Fetch 1 tool ~1,449 chars|Apache/MIT $0|Low; Filesystem ro 10 tools/12k chars|Reference = not production; allowlist folders, container is boundary|
|14|Deterministic policy layer + local OTel traces|Approval gates, spend/send caps, audit; prove token efficiency|Own code $0|0|Stronger than any classifier; redact prompts|

## Tier 2 — Optional / opt-in per group
- `/add-ollama-tool`, `/add-atomic-chat-tool`: local SLM as tool (summarize/classify). Leave `OLLAMA_ADMIN_TOOLS` off.
- `/add-tavily-tool`: keyless search; best via GiveGigs proxy metering. Queries leave device — disclose. SearXNG fallback AGPL-3.0 separate service only.
- `/add-mnemon`, `/add-karpathy-llm-wiki`: graph/wiki memory; adds tokens every turn, cap recall.
- Playwright CLI+Skills > Playwright MCP (25 tools ~3,940 schema tok + snapshots); opt-in, isolated profile, containerised. Stagehand hybrid next; Browser Use exploratory only, budget-capped.
- DuckDB MCP (MIT, 4 tools): personal analytics; ro ≠ sandbox, container + data folder only.
- BullMQ (MIT) queues; Temporal (MIT) durable workflows later; Cal.diy (MIT) booking links.
- Approval-gated email/calendar MCP pattern (drafts default, never autonomous send; inbound = untrusted). GigaMail/Metis AGPL — copy pattern, don't bundle.
- ComfyUI (GPL-3.0 separate service) + FLUX schnell/klein or Qwen-Image (Apache-2.0). Never FLUX dev commercial w/o license.
- Stripe hosted checkout/payment links, restricted keys, human approval; never raw cards, LLM never payment authority. Hyperswitch/BTCPay/Lago later.
- NeMo Guardrails / Guardrails AI (Apache-2.0), deterministic rails first; Prompt Guard small optional (Llama license review).
- Phoenix (ELv2) local traces / Langfuse (MIT core) multi-user later / Opik (Apache).
- gVisor hardening Linux; E2B/Firecracker microVM for untrusted multi-tenant scale.
- Channels defer: Signal, Delta Chat, Matrix, Mattermost (privacy, setup friction). Business-only: Slack/Teams/GChat/Webex/Linear/GitHub/Resend/WeChat/Emacs (webhooks, plan costs; managed Slack sees IDs+300 chars instructions — avoid default).

## Tier 3 — Avoid / gate hard / do not use
- `/add-whatsapp` Baileys: unofficial WhatsApp Web, ban risk (Matthew no-ban rule). WhatsApp Cloud official but business verification/cost.
- Claude default / `/add-codex` / `/add-cursor` as default: subscription/key each, breaks one-key/zero-cost. BYOK power-user only.
- `/add-ollama-provider`: legacy/broken on current main per docs. Use OpenCode+local endpoint.
- `/add-dial` phone/SMS/voice, `/add-vercel`, `/add-dashboard` telemetry pusher, container `agent-browser`/`self-customize` for all users: spend/creds/telemetry/token-heavy. Per-agent + approval only; disable self-customize for end users.
- GitHub MCP default: 46 tools ≈32k tok, all 116 ≈80k. Single toolset ro opt-in only. Context7 dev-only, own key, private backend.
- Basic Memory AGPL+telemetry, Mem0 hosted, Letta as runtime (competes w/ NanoClaw), reference Memory/Sequential Thinking MCP (heavy/token-burning), LLM Guard archived Jul 2026, Wav2Lip non-commercial, Daytona AGPL.
- `npx -y pkg@latest` runtime installs: supply-chain rug-pull (postmark-mcp Sep 2025). Pin version+hash, bundle audited.

## Security architecture (non-negotiables)
1. Assume injection succeeds; bound compromised agent. Host skills = host-privilege LLM-executed code — installing one = running untrusted code on host. Curated first-party packs only at launch, zero community skills/MCP default.
2. Egress lockdown ON (`--internal`, gateway sole hop, refuse spawn if unavailable); no Docker socket, no `--privileged`, cap-drop ALL, no-new-privileges, rootless/userns where feasible.
3. Casual/business = separate groups (workspace/memory/grants), mode switch = group switch, not prompt swap.
4. Scoped revocable quota-capped GiveGigs key server-side (host+path allowlist, spend ceiling) — vault use-not-extract still allows abuse; server scoping is real brake. Diagnostics off: `NANOCLAW_NO_DIAGNOSTICS=1`.
5. Lethal trifecta split: private data + untrusted content + outbound channel never un-gated in one session; approval cards for send/delete/pay/publish; sender policy strict.
6. Vetting checklist: provenance/astroturf check, exact version+SHA/digest, ≥3-day release age, no lifecycle scripts except allowlist, read every file incl. SKILL.md/tool descriptions, hash-pin descriptions (change=quarantine), permission manifest, throwaway-group sandbox trial + injection red-team, token cost measured, updates = new installs, auto-update OFF.
7. Resource caps: `--cpus/--memory/--pids-limit 256–512`, SLM systemd CPUQuota/MemoryMax — gaming coexistence.

## Token budget design
Catalog stub, never catalog: deterministic router + local index (0 tok), schemas only for ≤5 tools/1 pack per turn, evict after. Tier0 always ~900–1,200 tok (identity/safety ~500 + one mode ~250 + router stub ~150 + memory summary ~300); pack ≤800 tok gateway-consolidated tools; results capped 500–1,000 tok structured; rolling summary at 50% window. Schema ≤15% window. Measured: 5 MCP servers ≈55k tok eager; GitHub alone 18–26k; deferred loading preserves ~85% + raises accuracy 49→74%. Local 8–32K SLM makes lazy loading mandatory.

## Recommended bundles
- **v1:** Fork + OpenCode (GiveGigs primary, local SLM small/fallback) + Iron Proxy egress-locked + diagnostics off + CLI/local-web + Telegram/Discord optional + rtk + anydoc + curated SKILL.md pack + SQLite memory + whisper/Kokoro + TalkingHead + Fetch/ro-Filesystem + policy/traces + 2 template groups casual/business + emoji-text-only TTS stripper.
- **v2:** BullMQ, approval email/calendar, ComfyUI optional, Stripe hosted, Phoenix.
- **Scale:** Qdrant/pgvector, Temporal, Firecracker, Langfuse/Opik, Hyperswitch — only when revenue proves need.

## Sources
Official: https://github.com/nanocoai/nanoclaw · https://docs.nanoclaw.dev/reference/skills-catalog · https://docs.nanoclaw.dev/extend/providers · https://docs.nanoclaw.dev/channels/overview · https://docs.nanoclaw.dev/concepts/security · https://docs.nanoclaw.dev/extend/tools · https://docs.nanoclaw.dev/extend/overview · https://github.com/nanocoai/nanoclaw-templates · https://nanoclaw.dev/terms
Community/MCP: https://github.com/qdrant/mcp-server-qdrant · https://github.com/modelcontextprotocol/servers · https://github.com/microsoft/markitdown · https://github.com/motherduckdb/mcp-server-motherduck · https://github.com/basicmachines-co/basic-memory
Security/token: https://github.com/onecli/onecli · https://www.zeroagency.ai/blog/nanoclaw-onecli-default-password · https://dev.to/ismaestro/what-an-mcp-server-actually-costs-you-in-tokens-2a29 · https://mcpplaygroundonline.com/blog/mcp-context-bloat-tool-search · https://aiagentthreats.com/posts/lethal-trifecta/
Tools: https://github.com/met4citizen/TalkingHead · https://github.com/adecubed/gigamail · https://github.com/trymetis/metis
Full per-track evidence in swarm handoffs Dec 17, 2026; vendor claims (rtk 60–90%, stars/counts) labeled unverified where applicable. Verify licenses/prices live before shipping any item.
