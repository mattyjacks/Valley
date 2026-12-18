# Valley Forever — Shared Core Architecture Spec

**Status:** Design spec for local prototype → PWA → Tauri desktop/mobile. No commit/deploy/store submission implied.
**Grounded inputs:** Kevin companion prototype (`index.html`, default companion “Zuri”), `CROSS-PLATFORM.md`, and Kenyago summary (`~/workspace/kenyago-kevin-summary-dec17.md`, Kevin's corrections still awaited).
**Product rule:** A customizable AI *software* companion for creativity, gaming, and productivity. Always disclosed as AI; never presented as human, girlfriend/romantic partner, or a real person. Kevin owns his creative direction and final artwork.

---

## 1. Architecture in one picture

```text
┌──────────────────────── Shells (thin, replaceable) ────────────────────────┐
│ Web/PWA          Tauri desktop (Win/macOS/Linux)     Tauri/Capacitor mobile │
│ install, SW      tray, pet overlay, notifications    push, share, camera   │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ platform adapter interface only
┌───────────────────────────────▼────────────────────────────────────────────┐
│ SHARED CORE (@valleynet/companion-core, framework-free TypeScript)         │
│ config schema+migrations · chat engine · prompt compiler · knowledge packs │
│ memory policy · sync engine · offline outbox · privacy/consent gates       │
│ AI provider interface · avatar render model · import/export · telemetry*   │
└──────────────┬──────────────────────────────┬──────────────────────────────┘
               │                              │
┌──────────────▼──────────────┐  ┌────────────▼───────────────────────────────┐
│ Local store (source of      │  │ Remote services (optional, consent-gated)  │
│ truth offline)              │  │ GiveGigs AI API / sync API (server proxy)   │
│ IndexedDB (+ SQLite/Tauri)  │  │ BYOK provider via proxy · local model      │
└─────────────────────────────┘  └────────────────────────────────────────────┘
* telemetry off by default; see §8.
```

**Principles**

1. **Local-first:** every feature except live AI and multi-device sync works with no account and no network.
2. **Core has zero DOM/framework imports.** Shells render; core decides. This is what makes Web/Tauri/mobile one product instead of three rewrites.
3. **Config is data, not code.** A companion is a versioned JSON document; presets (Valley, Kevin's Zuri, user-made) are just documents.
4. **Canon is data with provenance.** Kenyago facts carry status (`confirmed | draft | open-question`) so the AI never invents canon silently.
5. **Provider is an interface.** Demo replies, GiveGigs AI, BYOK, and local models are interchangeable adapters.
6. **Consent before egress.** Nothing leaves the device — chat, config, art, telemetry — without an explicit, revocable per-category opt-in.

**Suggested layout**

```text
packages/companion-core/
  src/schema/      companion.schema.json, types.ts, migrate.ts, validate.ts
  src/chat/        engine.ts, prompt-compiler.ts, modes.ts, safety.ts
  src/knowledge/   pack-loader.ts, kenyago.pack.json
  src/providers/   types.ts, demo.ts, givegigs.ts, openai-compatible.ts, local.ts
  src/store/       store.ts (interface), indexeddb.ts, sqlite.ts, memory.ts (tests)
  src/sync/        engine.ts, oplog.ts, merge.ts, crypto.ts
  src/avatar/      layers.ts, render-model.ts
  src/privacy/     consent.ts, export.ts, delete.ts, redact.ts
apps/web/  apps/desktop/  apps/mobile/     # thin shells
```

---

## 2. Companion config schema

Versioned JSON Schema (draft 2020-12), `schemaVersion` integer, forward migrations only. Unknown fields preserved on round-trip (forward compatibility), never silently dropped.

```jsonc
{
  "schemaVersion": 1,
  "id": "cmp_01J...",              // ULID, client-generated, stable across sync
  "ownerId": null,                 // null = local-only; set when account linked
  "createdAt": "2026-12-17T00:00:00Z",
  "updatedAt": "2026-12-17T00:00:00Z",
  "identity": {
    "name": "Zuri",                // 1–32 chars
    "pronouns": null,              // optional, free text ≤24
    "tagline": "Kenyago forge guardian",
    "disclosure": "AI software companion — not a human."  // immutable floor, see below
  },
  "appearance": {
    "renderer": "layered-svg",     // layered-svg | sprite | image | live2d (future)
    "skinTone": "#8d5524", "hairColor": "#111827",
    "outfitColor": "#0ea5e9", "backdropColor": "#3b145e",
    "stylePreset": "afrofuturist-artist",
    // enum: afrofuturist-artist | kenyago-forge-guardian | game-world-guide
    //       | minimal-productivity-coach | storybook-illustrator | custom
    "layers": [],                  // [{slot, assetId, tint, z}] for sprite/image renderers
    "assetPackId": "kevin-default-v1"
  },
  "personality": {
    "preset": "warm-bold-encouraging",
    // enum: warm-bold-encouraging | calm-wise-thoughtful
    //       | playful-funny-energetic | direct-coach | custom
    "traits": { "warmth": 80, "humor": 50, "directness": 60, "creativity": 80 },
    // each 0–100; creativity maps to provider temperature band, not raw value
    "voiceStyle": "short, vivid, action-first",
    "languages": ["en"],           // BCP-47; greeting localization is shell-level
    "boundaries": { "romanticRoleplay": false, "claimHuman": false }  // locked false
  },
  "mission": {
    "primary": "kenyago-art-worldbuilding",
    // enum: kenyago-art-worldbuilding | art-portfolio-commissions
    //       | game-design | productivity-job-search | custom
    "customText": null,            // ≤500 chars when primary=custom
    "goals": []                    // [{id, text, done}] user-owned, syncable
  },
  "modes": ["kenyago", "art", "gaming", "productivity"],  // enabled chat modes
  "knowledgePacks": [{ "packId": "kenyago", "version": "0.1.0", "enabled": true }],
  "memory": {
    "enabled": true,
    "scope": "this-companion",     // this-companion | shared-profile | off
    "retentionDays": 365,          // null = until user deletes
    "facts": []                    // [{id, text, source: user|inferred, confirmed, createdAt}]
  },
  "provider": {
    "adapter": "demo",             // demo | givegigs | openai-compatible | local
    "model": null,                 // adapter-specific; null = adapter default
    "temperatureBand": "creative"  // precise | balanced | creative
  },
  "privacy": {
    "syncEnabled": false,
    "shareForImprovement": false,
    "telemetry": false
  },
  "extensions": {}                 // namespaced: {"kevin.artLinks": [...]}
}
```

**Rules**

- **Validation:** schema-validate on load, import, and sync-apply. Invalid → quarantine copy + fall back to last-known-good; never crash the shell, never overwrite good data with bad.
- **Locked fields:** `disclosure`, `boundaries.romanticRoleplay=false`, `boundaries.claimHuman=false` are enforced by the prompt compiler regardless of config/import tampering. A user can rename/restyle the companion; they cannot configure it to claim to be human or a romantic partner.
- **Migrations:** `migrate(doc, from, to)` pure functions, unit-tested with golden files per version. Downgrade = export-only (older shell opens read-only with a clear notice).
- **Presets:** `presets/valley.json`, `presets/kevin-zuri.json`, `presets/blank.json`. “Surprise me” = randomize appearance fields only, never identity/mission/privacy.
- **Portability:** Export = single JSON (config + optional memory + optional chat). Import validates, shows a diff/preview, and requires confirmation before replacing. “Copy companion prompt” compiles §3's system prompt to clipboard — the zero-infrastructure portability path already in the prototype.

---

## 3. Chat engine

```ts
interface ChatEngine {
  send(threadId: string, text: string, opts?: { mode?: Mode }): AsyncIterable<ChatEvent>;
  // ChatEvent: {type:'token',text} | {type:'message',message}
  //          | {type:'tool-request',call} | {type:'error',code,retryable}
  //          | {type:'queued'}            // offline: stored in outbox
}
interface Message {
  id: string; threadId: string; role: 'user'|'assistant'|'system-note';
  text: string; mode: Mode; createdAt: string;
  status: 'sent'|'queued'|'streaming'|'failed'|'demo';
  providerMeta?: { adapter: string; model?: string; latencyMs?: number };
  // never store raw provider payloads or keys in messages
}
```

**Prompt compilation (deterministic, testable)** — assembled in this order, highest priority first:

1. **Safety/disclosure floor** (hard-coded, not configurable): AI disclosure, no human/romantic framing, no impersonation of real people, refusal/redirect behavior.
2. **Identity + personality** from config (name, preset, traits → prose, voice style).
3. **Mission + active mode** instructions (Kenyago / Art / Gaming / Productivity).
4. **Knowledge pack excerpts** relevant to the turn (see §4), each tagged with provenance status.
5. **Confirmed memory facts** only (`confirmed=true`); inferred facts are proposed to the user, never silently used.
6. **Thread history**, windowed by token budget with oldest-first summarization note.

**Modes** are instruction packs, not separate companions: `kenyago` (worldbuilding/art direction), `art` (concept sheets, portfolio), `gaming` (mechanics/quests), `productivity` (plans, job search). Mode switch is a UI state + system-note in thread, so history stays coherent.

**Tool/action requests** (future: create task, save art brief, open portfolio) are *proposals*: engine emits `tool-request`, shell shows approval UI, core executes only on approval — same approval-gated pattern as Valley Commander. No autonomous sends, posts, purchases, or file writes.

**Demo adapter parity:** the built-in keyword replies in the prototype become the `demo` provider (§7), so offline/no-key chat still answers Kenyago/art/productivity prompts and is honestly labeled `status:'demo'` in UI (“built-in replies — no live AI connected”).

---

## 4. Kenyago knowledge pack

Separate versioned data pack, **not** baked into prompts or code, so Kevin's corrections update data, not software.

```jsonc
{
  "packId": "kenyago", "version": "0.1.0", "owner": "Kevin",
  "status": "draft-awaiting-owner-corrections",
  "entities": [
    { "id": "village-love", "kind": "village", "name": "Village of Love",
      "summary": "Where the girls are.", "status": "draft" },
    { "id": "village-luck", "kind": "village", "name": "Village of Luck",
      "summary": "Where the gold is.", "status": "draft" },
    { "id": "village-wisdom", "kind": "village", "name": "Village of Wisdom",
      "summary": "Books and knowledge; Saladin's home village.", "status": "draft" },
    { "id": "village-courage", "kind": "village", "name": "Village of Courage",
      "summary": "You have to be a good fighter.", "status": "draft" },
    { "id": "village-happiness", "kind": "village", "name": "Village of Happiness",
      "summary": "A lot of drinking — Kevin's picture of happy.", "status": "draft" },
    { "id": "bogwa", "kind": "character", "name": "Bogwa",
      "summary": "Blacksmith; hammer weapon; few legendary swords for dangerous men; not pure of heart; River of Knowledge vision of his grandpa; his weapons can pierce the automatons; his son is the chosen one.",
      "status": "draft" },
    { "id": "degwa", "kind": "character", "name": "Degwa",
      "summary": "Son of Bogwa and Jerry; the chosen one; hidden as a baby from Saladin; grows strong among soldiers.",
      "status": "draft" },
    { "id": "jerry", "kind": "character", "name": "Jerry",
      "summary": "Very poor, beautiful; Bogwa fell in love with her; Degwa's mother.", "status": "draft" },
    { "id": "saladin", "kind": "character", "name": "Saladin",
      "summary": "Wizard of Wisdom, once good, turned villain after repeated betrayals; soul magic + artificery; self-reproducing automatons; learned more from the Voodoo Queen.",
      "status": "draft" },
    { "id": "rango", "kind": "character", "name": "Rango",
      "summary": "Saladin's best friend who betrayed him, stealing his girlfriend and his horse.", "status": "draft" },
    { "id": "voodoo-queen", "kind": "character", "name": "Voodoo Queen",
      "summary": "One of three sisters; taught Saladin more magic on the mountain.", "status": "draft" }
  ],
  "openQuestions": [
    "Which villages are Bogwa and Jerry from?",
    "Who leads each of the five villages?",
    "Names/details of the three sisters; what exactly did the Voodoo Queen teach Saladin?",
    "Who ordered Bogwa's most dangerous legendary sword?",
    "Who hides/protects baby Degwa, and where? Who trains him?",
    "How does the story end?",
    "Concept-art priorities: which characters/villages first?"
  ],
  "tone": "Many main characters; good villains, many formerly good. All African themed."
}
```

**Canon rules**

- Retrieval is keyword/entity match in v1 (no embeddings needed); excerpts injected with status tags.
- `draft` facts: companion may use them but phrases ownership correctly (“in your current draft…”). `openQuestions`: companion *asks Kevin* or offers options labeled as suggestions — it must not present invented answers as canon. This turns the companion into the tool that collects Kevin's corrections.
- When Kevin confirms/corrects a fact, status flips to `confirmed` and pack version bumps; user edits are stored as an overlay diff, so upstream pack updates never clobber Kevin's decisions.
- Art-brief generation is a first-class Kenyago output: `{subject, scene, palette, composition, variants[], status}` saved as a user-owned artifact, exportable for games.givegigs.com concept work. Generated imagery (if a provider offers it) is labeled AI-generated; Kevin's own art is never relabeled.

---

## 5. Sync

**Model: local-first, opt-in, account-optional.** Sync is off until the user links an account *and* enables it per companion (`privacy.syncEnabled`).

- **Unit of sync:** operation log, not whole documents.
  ```ts
  interface Op { opId: string; companionId: string; deviceId: string;
    lamport: number; wallAt: string; path: string;   // e.g. "personality.traits.creativity"
    value: unknown; tombstone?: boolean; }
  ```
- **Merge:** per-field last-write-wins by `(lamport, deviceId)` for config scalars; set-union with tombstones for lists (goals, memory facts, messages). Chat messages are append-only and merge by `id`. This avoids a full CRDT dependency while handling the real conflict cases (same field edited on phone + desktop).
- **Conflict surfacing:** if both sides changed identity/mission text since last sync, keep winner but stash loser in `conflicts[]` and show a one-tap “keep mine / keep theirs” — never silent loss of creative work.
- **Transport:** HTTPS REST against GiveGigs sync API: `POST /sync/push {ops[]}` → `{accepted, serverCursor}`; `GET /sync/pull?since=cursor`. Idempotent by `opId`; safe to retry. Auth = GiveGigs API key / session token held by shell in OS keyring (desktop) or httpOnly cookie (web) — **never in config JSON, never in the app bundle**.
- **Encryption:** TLS in transit always. Optional end-to-end: per-account key derived from passphrase (Argon2id) + XChaCha20-Poly1305 per op payload; server stores ciphertext + routing metadata only. Trade-off stated in UI: E2E on = no server-side AI memory/search and no recovery if passphrase lost. Default for v1: server-readable sync **only with explicit consent copy**, E2E as fast-follow; do not claim E2E until shipped.
- **What never syncs:** provider API keys, device-local paths, telemetry identifiers, demo-mode transcripts unless user includes them.

---

## 6. Offline

- **PWA:** service worker precaches shell + core + knowledge packs; runtime cache for avatar assets. Installable on Android/desktop; iOS via Add to Home Screen with documented push/storage limits.
- **Storage:** IndexedDB (web/mobile webview), SQLite via Tauri (desktop). `localStorage` only for tiny shell prefs — the prototype's `localStorage` config migrates into the store on first run of the core.
- **Outbox:** messages composed offline (or when provider unreachable) persist as `status:'queued'` with full context snapshot; on reconnect they send in order, or the user can convert them to demo replies / delete. Sync ops queue identically.
- **Degradation ladder, always labeled in UI:** live AI → queued → demo replies → read-only history. The companion never pretends a demo reply came from a live model.
- **Quota safety:** cap stored threads (configurable, default keep-all with size meter); export-before-prune prompt; art attachments stored as files/blobs with references, not base64 in JSON.

---

## 7. AI provider abstraction

```ts
interface AIProvider {
  id: 'demo' | 'givegigs' | 'openai-compatible' | 'local';
  capabilities: { streaming: boolean; tools: boolean; images: boolean;
                  maxContextTokens: number; offline: boolean };
  chat(req: { system: string; messages: Msg[]; temperatureBand: Band;
              signal: AbortSignal }): AsyncIterable<ChatEvent>;
  health(): Promise<'ok'|'unreachable'|'unauthorized'|'quota'>;
}
```

| Adapter | Use | Keys / cost | Notes |
|---|---|---|---|
| `demo` | Default, offline, first run | none | Keyword/rule replies (prototype logic), labeled demo |
| `givegigs` | Hosted default once approved | server-side only, via GiveGigs AI APIs | Metered; aligns with GiveGigs micro-money model; rate-limit + quota errors surfaced honestly |
| `openai-compatible` | BYOK power users | user key → server proxy, or OS keyring on desktop; never bundled, never synced | Base URL + model configurable; provider's own policy applies, disclosed |
| `local` | Privacy/offline later | none | Ollama on desktop / WebLLM in browser; capability-gated, quality caveat in UI |

**Rules:** core compiles the prompt; adapters only transport. Temperature band → adapter-specific value. Errors are typed (`unauthorized | quota | rate-limited | unreachable | content-policy`) with user-readable copy and a fallback offer (queue or demo), never a raw stack trace. No provider receives memory facts, knowledge excerpts, or history beyond the compiled prompt, and the privacy screen shows exactly what a send includes (“What gets sent” preview). Model/provider name shown in chat footer when live.

---

## 8. Privacy & safety

- **Data classes:** (a) config/appearance — low sensitivity, syncable with consent; (b) chat + memory facts — sensitive, local by default; (c) art files — user IP, local by default; (d) credentials — keyring/cookie only, never in core store; (e) telemetry — off by default, aggregate-only if ever enabled, no chat content ever.
- **Consent:** separate toggles for sync, hosted AI, improvement-sharing, telemetry. Each toggle states what leaves, to whom, and how to revoke. Revoking sync stops pushes and offers server-delete.
- **User rights in-app:** export everything (JSON + art files), delete companion, delete all local data, delete server data (when account exists), view/edit/delete every memory fact. No dark patterns; delete is one confirmation, not a maze.
- **Disclosure:** persistent AI badge in shell; companion self-identifies as AI when asked; generated text/images labeled where exported. No romantic/girlfriend framing in presets, marketing, or defaults; no impersonation of real people (including Kevin or Valley-as-human).
- **Minors/age:** store-readiness phase must set age rating and, if minors can access, stricter defaults (no memory persistence, hosted-AI gating). Flagged as a decision for Matthew before any store submission — not assumed here.
- **Security basics:** schema-validate all imports/sync payloads; sanitize rendered markdown/HTML (no raw HTML from model output); CSP in web shell; Tauri capability allowlist minimal (tray/notify/fs-scoped); dependency + secret scanning in CI; keys server-side only.

---

## 9. Kevin customization (first preset, not a fork)

Kevin's companion is **preset + knowledge pack + asset pack** on the shared core — proving the platform by being its first real configuration:

- **Preset `kevin-zuri`:** name Zuri (Kevin can rename), Afrofuturist-artist style, warm/bold/encouraging, mission Kenyago concept art & worldbuilding, modes all four enabled, creativity 80 — matching the current prototype defaults.
- **Appearance:** color controls now; layered asset pack next so Kevin's own concept art can become avatar layers/backgrounds (his art, credited, replaceable). “Surprise me” randomizes colors only.
- **Kenyago pack** (§4) preloaded as draft; companion's job includes asking the open questions and recording Kevin's answers as confirmed canon.
- **Portfolio bridge:** art mode can draft titles/descriptions/commission status for pieces and export a portfolio manifest matching the ai.mattyjacks.com structure (`users/kevin/portfolios/art/`) — export only, publishing stays a human-approved step.
- **Starter quests** as `mission.goals` seed: five-villages sketch set; one character concept sheet (Bogwa/Degwa/Saladin/Voodoo Queen); 7-day art + job-search sprint.
- **Ownership:** Kevin can export his companion + Kenyago overlay + art briefs at any time and recreate the companion elsewhere via copy-prompt or JSON import. Nothing about Kevin is hard-coded in core; a second user gets the same product with a different preset.

---

## 10. Build order & verification gates

1. **Extract core** from prototype: schema + validate + migrate, prompt compiler, demo provider, IndexedDB store. Gate: prototype behavior reproduced; golden-file tests for prompt compilation and migrations.
2. **Knowledge pack loader** + Kenyago pack v0.1.0 + art-brief artifacts. Gate: open questions asked, never hallucinated as canon (test prompts).
3. **PWA shell** (manifest/SW already stubbed): offline chat with demo provider, export/import. Gate: airplane-mode test; iOS home-screen test.
4. **GiveGigs provider adapter** behind consent + “what gets sent” preview. Gate: no keys in bundle (scan), typed error states, Matthew/Kevin review before enabling for anyone.
5. **Sync** (oplog push/pull, conflict UI). Gate: two-device edit test, offline-queue replay test, server-delete test.
6. **Tauri desktop** reusing valleynet-pet learnings (tray, always-on-top pet mode optional). Gate: Windows first (matt-pc), then macOS/Linux; GUI live-verified, not just compiled.
7. **Mobile** (Tauri 2 or Capacitor) and **store readiness** only on Matthew's explicit approval: privacy policy, AI disclosure review, age rating, icons.

**Explicit non-goals for now:** accounts required to use the app, romantic-companion positioning, voice/video embodiment, autonomous tool execution, public companion marketplace/sharing (needs moderation design first), E2E-sync claims before implementation.

**Open decisions for Matthew/Kevin:** hosted-AI default on/off at first run; E2E sync in v1 or fast-follow; Kevin's final companion name/look; Kenyago canon answers (Kevin); age-rating posture; whether Valley herself ships as a preset alongside Zuri.
