# Valley Forever Protocol — open living spec v1.0.0 (Dec 17, 2026)

**App name: Valley Forever** (everywhere; formerly "Valley Companion /
Kevin Companion" in Dec 17 working docs). NanoClaw-based runtime.
**Single setup step:** paste a GiveGigs API key. Everything else auto-configures.

Design goal: a companion a person can keep, move, and revive for **hundreds
of years** — longer than any company, model, framework, or file format fad.
Therefore: documents over databases, plain text over binaries, boring
formats over clever ones, and the user owns the artifacts outright.

## 1. Principles (the constitution — change only by major version)
1. **User-owned documents.** A Valley Forever companion IS a folder of
   plain-text/JSON/Markdown files + optional SQLite. No account, server, or
   vendor required to read, move, back up, or resurrect it.
2. **No vendor lock.** GiveGigs key = convenience (model/tools/mail), never
   custody. BYOK, local models (Ollama), or fully offline demo mode must
   always work. Export is a right, not a feature tier.
3. **Boring formats only:** UTF-8 text, JSON (RFC 8259), Markdown
   (CommonMark), SQLite (single-file, public-domain format), PNG/WebP/SVG,
   WAV/Opus. No proprietary containers; ZIP/TAR only as transport wrappers.
4. **Unknown fields preserved.** Readers must round-trip fields they don't
   understand. Forward compatibility is mandatory, not polite.
5. **Secrets never in documents.** Keys live in vault/keyring/server proxy
   (OneCLI on NanoClaw), referenced by fingerprint only. A leaked companion
   folder leaks memories, never credentials.
6. **Safety floor is protocol, not preference:** AI disclosure, never claim
   human, never romantic-partner framing, crisis resources. Locked in every
   conforming implementation regardless of config tampering.
7. **Honest labels:** demo vs live model, draft vs confirmed canon,
   AI-generated vs human-made art — provenance travels with the data.

## 2. The companion folder (canonical layout)
```
valley-forever/
  companion.json        # identity/appearance/personality/mission (schema §3)
  PROTOCOL.md           # copy of this spec version used — self-describing
  memory/
    facts.jsonl         # one fact/line: {id,text,source,confirmed,createdAt}
    notes.md            # human-readable pinned notes
  knowledge/            # packs, e.g. kenyago.pack.json (draft/confirmed/open)
  threads/              # YYYY-MM-DD-<id>.md transcripts (Markdown, append-only)
  artifacts/            # art briefs, exports; media files + .json sidecars
  state.sqlite          # OPTIONAL index/cache — always rebuildable from text
  MANIFEST.json         # file list + SHA-256 per file + protocol version
  SIGNATURES.txt        # OPTIONAL detached signatures (§6)
```
Rule: delete `state.sqlite` and nothing is lost. Text is truth; DB is cache.

## 3. Versioning & migrations
- Semantic versioning of the protocol: `protocolVersion: "1.0.0"` in
  `companion.json` + `MANIFEST.json`. Major = breaking, minor = additive,
  patch = clarifying. Additive changes are the norm; majors need a migration
  tool + 2-version overlap support.
- Migrations are **pure, published, testable functions** `migrate(doc,from,to)`
  with golden files in the spec repo. Forward-only; downgrade = export-only
  (older reader opens read-only with a clear notice, never corrupts).
- Every document carries `schemaVersion`; validators quarantine invalid docs
  and fall back to last-known-good — never overwrite good data with bad.
- Dates: ISO 8601 UTC. IDs: ULID/UUIDv7 (sortable, no central registry).
  Numbers: JSON numbers; money as integer minor units + currency code.

## 4. Export / import / archival
- **Export** = the folder, optionally zipped: `valley-forever-<name>-<date>.zip`
  + `MANIFEST.json` checksums. One click, no account, includes PROTOCOL.md so
  a future reader needs nothing else.
- **Import** validates schema + checksums, shows a diff/preview, requires
  confirmation before replacing; merges memory by fact `id`, threads by file.
- **Archival profile:** also emit a single-file `companion-archive.json`
  (everything inline, media as files alongside) and a human-readable
  `companion.md` summary — readable with zero software, printable on paper.
  Recommended: yearly archive copy on two media, one off-site (3-2-1).
- **Resurrection test (conformance):** a clean machine + this spec + an
  archive must reproduce the companion (identity, memory, canon, safety
  floor) with any conforming runtime — NanoClaw today, unknown runtimes later.

## 5. Runtime contract (NanoClaw today, replaceable forever)
- Host routes channels → per-session container; companion folder mounted
  read/write per agent group; instructions compiled from `companion.json`
  (deterministic prompt compilation, golden-file tested).
- **One-paste setup:** paste GiveGigs API key → host validates
  `GET /api/ai/me` → key to vault (OneCLI/keyring/proxy; never container,
  bundle, config, or logs; fingerprint only in state) → auto-config:
  model = GiveGigs AI API (metered, no second key), tools = 306-op registry
  gated by key scopes (writes/sends/spend human-confirmed), memory =
  local-first folder above, channels = PWA instantly (Telegram/email are
  post-setup opt-ins, since they need a bot/mailbox link).
- Provider is an interface: givegigs | openai-compatible BYOK | local | demo.
  Swapping provider never changes the companion documents.

## 6. Cryptographic signing (optional, never required)
- `MANIFEST.json` SHA-256 per file detects corruption/tampering.
- Optional detached signatures in `SIGNATURES.txt`: minisign/Ed25519 or
  age-style keys; sign the manifest hash. Proves "this archive is mine /
  unmodified since <date>" across decades without a CA or blockchain.
- Optional encryption-at-rest for archives: age (X25519) passphrase or
  recipient keys. Trade-off stated in UI: lose the passphrase, lose the
  archive. Default off for portability; on for sensitive memory.
- Keys for signing are the user's; Valley Forever never holds them.

## 7. Governance (living, but slow where it matters)
- Spec lives in a public repo (MIT/CC-BY), plain Markdown, with a CHANGELOG
  and RFC folder. Anyone may implement; conformance = passing the published
  test vectors (schema, migration goldens, resurrection test, safety floor).
- Changes: patch/minor by maintainer review + 30-day comment; major needs an
  RFC, migration tooling, and reference-implementation support before adoption.
- Stewardship: MattyJacks/GiveGigs is initial steward, not owner of user
  data. If stewardship ends, the spec + archives remain fully usable —
  that is the point. Forks are legal and expected; name "Valley Forever"
  trademark (if any) protects users from impostors, never locks the format.
- Deprecation policy: nothing removed without 2 minor versions of warning
  and a migration path; readers keep accepting v1 documents indefinitely.

## 8. Backward-compatibility promises
1. A v1.0.0 archive opens in every future conforming reader (read-only if
   needed), forever.
2. Safety floor and provenance labels survive every migration.
3. Secrets are never required to read an archive.
4. Plain-text truth: no future version may make SQLite (or any DB) the only
   copy of identity, memory, or canon.

## 9. Prototype status (Dec 17, 2026)
- `one-paste-setup/` implements §5 setup: localhost host, vault-adapter
  interface (in-memory prototype; OneCLI/keyring/proxy in production),
  scope-driven auto-config, fake-key test suite passing, no key echoed/
  logged/stored in browser. Local only — no commit/push/deploy.
- Next: folder export/import (§2/§4), manifest+checksums, NanoClaw spike.

Emoji: companion uses emojis occasionally; flirty set casual/private mode only.
Modes baked in: casual + business, distinct personas, emoji/laugh casual only.
Companion TTS strips emojis, never narrates them.
