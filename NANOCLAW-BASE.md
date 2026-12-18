# Valley Forever on NanoClaw — adaptation plan (Dec 17, 2026)

Matthew direction: companion based on NanoClaw. Local plan only — no install, commit, push, deploy, or video review.

## What NanoClaw is (verified Dec 17, 2026)
- Official: github.com/nanocoai/nanoclaw, nanoclaw.dev. MIT license, free; model usage paid separately (Claude/Codex subscription or API, OpenCode providers, or local Ollama).
- Lightweight OpenClaw alternative: ~29,300 runtime TS lines / 200 files vs OpenClaw ~434k (official site).
- Architecture: ONE Node host process routes channels → per-session Docker container (Bun + chosen provider/harness: Claude Agent SDK default, Codex, OpenCode, Ollama). Pair of SQLite queues (inbound.db/outbound.db) crosses host↔container. No microservices/brokers.
- Isolation: unprivileged container per active session, only explicitly mounted dirs visible, bash inside container. Per-agent-group instructions/memory/credentials/mounts.
- Credentials: OneCLI Agent Vault by default — raw API keys never enter container; per-agent policies/rate limits.
- Channels as skills (install only what you use): WhatsApp, Telegram, Discord, Slack, Teams, Signal, iMessage, Matrix, email (Resend), local CLI, etc.
- Scheduled tasks, per-group memory/workspace (CLAUDE.md-style instructions), self-registering channel/provider extensions.
- Requirements: macOS/Linux/Windows-WSL2, Node 20+, pnpm 10+, Docker, provider credential. Install: git clone + bash nanoclaw.sh.

## Honest fit for Kevin
NanoClaw is a *host-side agent runtime*, not a phone app. Kevin (Kenya) should NOT need Docker/WSL2/a paid Claude plan to use Zuri. Two deployment shapes:
1. **Hosted for Kevin (recommended first):** NanoClaw runs on matt-pc or a GiveGigs server; Kevin talks via Telegram/WhatsApp/email + the existing PWA as a custom channel. Matthew/GiveGigs pays metered model cost (fits 2x-cost micro-money later); Kevin gets real agent: memory, scheduled check-ins, tools, Kenyago canon work.
2. **Self-hosted later:** Kevin runs his own NanoClaw fork (MIT) when he has a suitable machine; export/import companion JSON + Kenyago pack moves Zuri over. This is the ownership story.

## Integration design (keep what we built)
```
Kevin phone: Telegram/WhatsApp ─┐
PWA (existing companion UI) ────┤ custom "givegigs-web" channel adapter
ai@givegigs.com email ─────────┘        │
                              NanoClaw Node host (matt-pc/server)
                                router → inbound.db → Docker container
                                  agent group: kevin-zuri
                                  mounts: kenyago/ (pack+art briefs), portfolio/ (export only)
                                  instructions: Zuri identity + safety floor (locked)
                                  memory: per-group, inspectable, exportable
                                  tools: GiveGigs API skill (306 ops, risk/confirmation gates)
                                  provider: Claude/Codex/OpenCode/Ollama per group
                                outbound.db → delivery → channel
                              OneCLI vault: model + GiveGigs keys never in container
```
- PWA stays the customization studio (look/personality/mission/notes) and becomes a NanoClaw channel: config JSON compiles to agent-group instructions; chat goes host→container when online, demo replies offline (honest label preserved).
- GiveGigs API as a NanoClaw skill/toolset with existing 526-feature registry risk flags: read ops free, write/send/pay ops human-confirmation, mirroring approval queue.
- Safety floor (AI disclosure, no romantic/human claim, crisis branch) lives in locked instructions + host-side filter, not user-editable config.
- Scheduled tasks = morning art/job sprint check-ins, portfolio nudges — opt-in, quiet hours.
- Multi-user path: one agent group per user (Zuri template), container per session = GiveGigs companion hosting with real isolation; meter provider cost per group.

## Risks / costs to decide
- Model cost per active user (hosted shape) — cap with rate limits + cheap provider/Ollama fallback; SSI/monetization gate applies before charging.
- Docker on matt-pc (WSL2) vs small Linux server; uptime if matt-pc sleeps.
- WhatsApp channel = ban-risk review (official routes only per Matthew rule); Telegram/email safer first.
- OneCLI dependency vs own credential gateway; audit before keys go in.
- Fork maintenance: pin version (v2026.11.0 current), upstream merges deliberate.

## Phased build (each phase Matthew-approved, local first)
1. Spike: clone NanoClaw on matt-pc WSL2, local CLI channel, Zuri instructions + Kenyago pack mount, Ollama or existing credential. Text/screenshot report only.
2. GiveGigs-web channel adapter: PWA chat ↔ host; offline demo fallback intact.
3. GiveGigs API skill with confirmation gates; scheduled check-ins.
4. Telegram channel for Kevin; invite after Matthew/Kevin review.
5. Hosted multi-user only after cost/safety review.

Sources: nanoclaw.dev (crawled Dec 17, 2026), github.com/nanocoai/nanoclaw.
