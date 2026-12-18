# Valley Forever — token-efficiency research (Dec 17, 2026)

Scope: context pruning, memory tiers, prompt caching, cheap/smart model
routing, local/demo zero-token paths, lazy tool schemas, summaries,
budgets/meters. Research only — no spend, commit, deploy, or video.

Grounded in: `../VALLEY-FOREVER-PROTOCOL.md` (deterministic prompt
compilation from `companion.json`, plain-text memory folder, provider =
givegigs | BYOK | local | demo), `../NANOCLAW-BASE.md` (per-agent-group
instructions/memory, OneCLI vault, 306-op GiveGigs registry with
confirmation gates), `../one-paste-setup/README.md` (one GiveGigs key,
scope-gated tools), `../zero-cost/ZERO-CENTS.md` (local-first, demo/local
model = $0, GiveGigs metered computation is the revenue tier, priced at
2× allocated cost per Matthew's Dec 16 direction).

**Every percentage and dollar figure below is an estimate** unless it is
plain arithmetic on stated assumptions. Provider prices, cache discounts,
and GiveGigs AI API cache pass-through must be verified against the live
API before any of this becomes a price promise. Token counts are planning
budgets, not measurements — no live model was called for this research.

## 0. The one-sentence design

Never send the model anything it does not need for *this* turn: a small
stable cached prefix (identity + safety + a few tool schemas + pinned
memory), a small fresh suffix (summary + last turns + retrieved facts +
the message), the cheapest model that can do the job, and no model at
all when local code can answer.

## 1. Token budget per message (the target shape)

Optimized turn, planning budget:

| Part | Tokens | Cached? |
|---|---:|---|
| System: identity, personality, safety floor (compiled deterministically from `companion.json`) | 900 | yes |
| Tool schemas actually loaded (core + on-demand, §6) | 900 | yes |
| Pinned memory (name, mission, hard preferences) | 300 | yes |
| **Cached prefix subtotal** | **2,100** | |
| Rolling session summary (§7) | 400 | no |
| Last ~6 turns verbatim | 600 | no |
| Retrieved facts, top-5 (§3) | 250 | no |
| User message | 100 | no |
| Tool-result allowance (average across turns) | 350 | no |
| **Fresh subtotal** | **1,700** | |
| **Total input / LLM turn** | **3,800** | |
| Output cap (default reply) | 250 | — |

Baselines for comparison (same user message):

- **Naive agent** (all 306 tool schemas at an assumed ~180 tokens each =
  55,080; system 2,500; memory dump 5,000; history 8,000; message 100):
  **70,680 input tokens/turn**.
- **Reasonable unoptimized agent** (system 2,500; ~30 tools; memory
  2,000; history ~6,000): **~16,000 input tokens/turn**.

## 2. Worked examples per day (estimate)

Assumes 30% of messages are handled with zero tokens (§5) for light/
typical users, 25% for heavy users (heavier users do more real work).
"Billed-equivalent" = fresh tokens + cached tokens × cache price factor;
two factors shown because providers differ (estimate: some price cache
reads near 10% of input price, others near 50% — verify for the actual
GiveGigs AI API route).

| Profile | Msgs/day | LLM turns | Raw input | Cached | Fresh | Output | Billed-equiv @10% cache | Billed-equiv @50% cache |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Light | 20 | 14 | 53,200 | 29,400 | 23,800 | 3,500 | 26,740 | 38,500 |
| Typical | 50 | 35 | 133,000 | 73,500 | 59,500 | 8,750 | 66,850 | 96,250 |
| Heavy | 200 | 150 | 570,000 | 315,000 | 255,000 | 37,500 | 286,500 | 412,500 |

Typical day vs baselines (estimate, arithmetic on §1 assumptions):

- Raw input: 133,000 vs 800,000 (reasonable) = **83% fewer**; vs
  3,534,000 (naive) = **96% fewer**.
- Billed-equivalent input @10% cache factor: 66,850 = **92% below**
  reasonable baseline, **98% below** naive.
- Typical month (×30): ~3.99M raw input, ~2.01M billed-equivalent
  (@10%), 262,500 output tokens.

Illustrative dollars only (estimate, placeholder prices — **not a
quote**): if blended input were $1/1M billed-equivalent tokens and
output $4/1M, a typical day costs ~$0.102 in provider cost before model
routing, ~$0.045 after routing (§4, blended factor 0.44), i.e. ~$1.34/
month provider cost, ~$2.69/month at the 2×-cost price. Replace the two
placeholder prices with real GiveGigs AI API numbers before using this
anywhere user-facing. Note output tokens are ~1/3 of illustrative cost
despite being ~7% of token count — output caps matter as much as input
pruning.

## 3. Memory tiers (send little, store everything)

The protocol folder already stores everything as text; the trick is
never *sending* most of it.

- **L0 Pinned (≤300 tokens, always sent, in cached prefix):** name,
  mission, hard preferences, safety-relevant facts. Human-confirmed only.
- **L1 Working (≤400 tokens):** rolling summary of current session (§7).
- **L2 Episodic facts (≤250 tokens/turn):** top-5 facts from
  `memory/facts.jsonl` retrieved per message. Retrieval must be local
  and zero-token: SQLite FTS5/BM25 over the text files (state.sqlite is
  already defined as a rebuildable cache), optionally local embeddings.
  Remote embedding calls per message would tax every turn — avoid, or
  batch/cache them.
- **L3 Archive (0 tokens unless asked):** `threads/*.md` transcripts,
  searched on demand ("what did we decide about X?") and only the
  matching excerpt (≤500 tokens) enters context.
- **L4 Knowledge packs (0 tokens unless relevant):** e.g. Kenyago pack;
  retrieve the matching section, never the pack.
- **Write path:** fact extraction by the cheap model, batched (end of
  session or every N turns, idle time), never per-turn on the smart
  model. Dedupe/supersede by fact `id`; draft vs confirmed labels from
  the protocol decide what may enter L0/L2. Cap each tier hard; when L0
  overflows, demote to L2 rather than growing the prefix.
- Estimate: tiered retrieval vs memory dump saves **~90–95% of memory
  tokens** (5,000 → ~550 sent). Risk: retrieval misses the one fact that
  mattered; mitigate with pinned tier + "search memory" tool the model
  can call when unsure (one extra call beats a wrong answer).

## 4. Model routing: cheap/smart cascade

- **T0 zero-token** (§5): rules/local code. No model.
- **T1 cheap/small model:** simple chat, classification, extraction,
  summaries, rewrites, formatting, single read-only tool calls.
- **T2 smart model:** multi-step planning, code, multi-tool chains,
  ambiguous/high-stakes requests, anything touching sends/spend (which
  is human-confirmed anyway per the registry gates).
- **Router itself must be ~free:** deterministic rules first (message
  length, keywords, intent classifier running locally or on T1 with a
  ≤50-token prompt). A smart-model router call per message can erase the
  savings it creates.
- **Escalation triggers:** T1 low confidence / malformed tool call /
  tool failure / user says "think harder" / stakes flags. Escalate with
  the T1 attempt summarized, not the whole context re-sent cold — the
  cached prefix makes re-entry cheap.
- **Retries are the tax:** cap at 1 cheap retry, then escalate; log
  retry rate per task type. If T1 fails >~20% on a task type
  (estimate threshold), route that type straight to T2.
- Estimate: 70% of turns on T1 at ~1/5 the price of T2 (estimate) →
  blended factor 0.44, i.e. **~56% cost reduction on routed turns**,
  **~35–50% net** after retries/extra tokens (estimate). Verify actual
  GiveGigs model price ratios; the math only works if the cheap tier is
  genuinely ≥3–5× cheaper per token.

## 5. Local/demo zero-token paths

The protocol requires demo/local mode to always work; make it the first
responder, not just the fallback. Zero-token handlers (local code,
templates, FTS search):

- Greetings, thanks, small talk from a varied template bank (honestly
  labeled demo behavior when no model is configured; when a model *is*
  configured, template replies to pure greetings are still fine and
  instant).
- All settings/customization commands (name, look, personality sliders),
  avatar state, reminders CRUD, timers, check-in scheduling.
- FAQ/help about the app itself; "what can you do" from the feature
  registry.
- Memory lookup answers that are pure retrieval ("what's my dog's
  name?" → L2 fact, templated) when confidence is exact-match.
- Tool *execution* itself: validation, confirmation UI, API calls, and
  result formatting are code, not model tokens. The model only decides
  and narrates.
- Local small model (Ollama/WebLLM, per ZERO-CENTS) counts as
  zero-*billed*-token but not zero-cost: battery/latency/quality vary by
  device; label honestly, keep as opt-in tier between T0 and T1.
- Estimate: **20–40% of companion messages** are deflectable to T0 in
  casual use (estimate; measure from real transcripts once Kevin is
  using it). Every deflected message also saves its full prefix cost,
  so deflection is the single highest-leverage saving per message.

## 6. Lazy tool schemas (the 306-op problem)

Sending all 306 GiveGigs operation schemas every turn (~55k tokens at
~180/schema, estimate) would dwarf everything else combined. Instead:

1. **Scope-gate first:** the one-paste key's scopes already shrink the
   eligible set; never describe tools the key cannot call.
2. **Category index, not schemas:** ~12 categories with one-line
   descriptions ≈ 150 tokens in the prefix, plus one `find_tools`
   meta-tool.
3. **Load on demand:** intent (rules/T1) picks a category; load only
   3–8 schemas (~900 tokens budget in §1); keep loaded schemas in the
   cached prefix for the session; evict least-recently-used beyond cap.
4. **Progressive detail:** schema = name + one-line purpose + required
   params only; full docs/examples load only after a validation error.
5. **Preload the obvious:** mail/jobs/memory core tools for the user's
   actual habits (learned locally, counts only).
- Estimate: 55,080 → ~1,050 tokens (index + loaded) = **~98% reduction
  of tool-schema tokens**. Risk: wrong category → extra round trip
  (one T1 call) or missed capability; mitigate with good category
  descriptions and letting the model call `find_tools` itself.

## 7. Context pruning + summaries

- **Sliding window:** last ~6 turns verbatim; older turns exist only in
  the rolling summary + L3 archive. Hard cap verbatim history ~600
  tokens regardless of session length — a 500-message session costs the
  same per turn as a 10-message one.
- **Rolling summary (≤400 tokens):** regenerated by T1 every ~10 turns
  or at idle, *not* every turn. Structured, not prose: entities,
  decisions, open loops, user preferences stated, verbatim quotes for
  anything exact (names, numbers, dates). Hierarchical day/week
  summaries for cross-session continuity, same structure.
- **Tool-result pruning (biggest silent leak):** cap each result
  (~350 tokens average budget); strip HTML/boilerplate; return fields,
  not payloads; paginate lists (top-5 + count + "ask for more");
  head/tail truncation with explicit "[truncated, N more]"; reference
  large artifacts by ID/path and fetch slices on demand; diffs instead
  of whole files; never re-send attachments — caption/summarize once,
  cache the caption with the artifact sidecar JSON.
- **Dedupe:** don't repeat system rules in user-turn reminders; don't
  echo the user's message back in scaffolding; strip quoted history
  from email threads before summarizing.
- Estimate: pruning + summaries vs unbounded history saves **~70–90% of
  history tokens** in long sessions (estimate; grows with session
  length). Risks: summary drift (errors compound), lost nuance,
  prompt-injection persistence (malicious text summarized into L1/L2
  and trusted later) — keep provenance labels, let users view/edit the
  summary and facts (protocol already makes them plain text), and
  re-derive summaries from L3 archive if corruption is suspected.

## 8. Prompt caching

- **Stable prefix first, volatile last:** system → tool schemas →
  pinned memory → summary → recent turns → retrieved facts → message.
  Anything that changes per turn (timestamps, UUIDs, counters, "current
  time") goes in the fresh suffix or is omitted; one changed byte early
  invalidates everything after it.
- **Deterministic compilation is already protocol law** (§5: golden-file
  tested) — that is exactly what caching needs. Sort tool lists and
  JSON keys; version the prefix (`prefixVersion`) so a personality edit
  invalidates once, cleanly.
- **Cache breakpoints** after system, after tools, after pinned memory,
  where the provider supports explicit breakpoints.
- **Session affinity:** keep a user's turns on the same provider route
  where possible; cache TTLs (often minutes) mean scheduled check-ins
  hours later are cold — budget them as uncached.
- Estimate: with ~55% of input in the cached prefix (2,100/3,800) and a
  10–50% cache price factor, caching cuts input cost by **~28–50%**
  (estimate) on warm turns. **Open verification:** whether the GiveGigs
  AI API passes through provider prompt caching at all, its TTL, and
  its price factor. If it doesn't, the design still wins on raw token
  count; caching becomes a BYOK-only bonus. Also confirm cache
  isolation between users (a shared cache must never leak one user's
  pinned memory into another's turn — provider-side caches are keyed by
  exact prefix, but verify, don't assume).

## 9. Budgets and meters

- **Per-message:** soft cap ~4,000 input / 250 output tokens default;
  "deep think" mode raises caps explicitly and shows the cost first.
- **Per-day/month:** user-set token or dollar budget with alerts at
  50/80/100%; degradation ladder at cap: prune harder → T1 only →
  T0/local/demo → queue until reset. Never silently overspend; never
  hard-stop mid-task without saving state.
- **Loop guards:** max ~8 tool calls/turn, max 2 retries, max subagent/
  scheduled-task tokens per run — scheduled check-ins get their own
  small budget so background work can't eat the chat budget.
- **Preflight estimate:** count tokens locally before sending
  (tokenizer if available, chars/4 fallback labeled approximate);
  reserve output tokens against the budget.
- **Meter UI:** tokens today/month, cached vs fresh, estimated cost at
  2× allocated cost, per-feature breakdown (chat vs tools vs scheduled).
  Honest labels: "estimated" until reconciled with the API's usage
  response, which is the source of truth.
- **Ledger:** append-only local JSONL per call — timestamp, model tier,
  input/cached/output tokens, tool names, latency, estimated cost.
  No prompt text, no secrets, no keys (fingerprint only, per protocol).
  The ledger is also the dataset that turns every estimate in this doc
  into a measurement.
- Estimate: budgets/meters save **0% directly**; their value is bounding
  worst cases (a runaway loop is 100× a normal day) and making the 2×
  pricing defensible. Treat as safety, not savings.

## 10. Savings summary (all estimates, non-additive)

Techniques overlap; do not sum the percentages. Combined effect is in
§2 (83% fewer raw input tokens vs reasonable baseline, 92%
billed-equivalent at 10% cache factor — estimate).

| Technique | Applies to | Estimated saving |
|---|---|---:|
| Zero-token deflection (T0) | 20–40% of messages | 100% of those turns |
| Lazy tool schemas | tool-schema tokens | ~98% (55,080 → ~1,050) |
| Memory tiers + retrieval | memory tokens | ~90–95% |
| Pruning + rolling summary | history tokens, long sessions | ~70–90% |
| Prompt caching | warm-turn input cost | ~28–50% |
| Cheap/smart routing | routed-turn cost | ~35–50% net |
| Output caps + terse defaults | output tokens | ~30–50% vs uncapped chat |
| Budgets/meters/loop guards | worst-case spend | bounds tail risk, 0% typical |

## 11. Risks

1. **Quality regression is the real cost.** Every technique trades
   context for tokens. Measure tokens per *successful task*, not per
   message; a cheap turn that fails and retries twice is the expensive
   path. Golden-set evals (fixed prompts, expected behaviors) before
   and after each technique ships.
2. **Router misroutes** (hard question → T1 → bad answer or escalation
   loop). Mitigate: escalation triggers, per-task-type failure logging,
   user-visible "think harder" override.
3. **Cache assumptions may not hold** on the GiveGigs AI API route
   (no pass-through, short TTL, different price factor). Design must
   be economical uncached; caching is upside. Verify before pricing.
4. **Summary/memory corruption:** drift, hallucinated facts entering
   L0/L2, injection persistence. Mitigate: confirmed-vs-draft labels,
   user-editable plain text, provenance, periodic re-derivation.
5. **Retrieval misses** feel like the companion "forgot" — trust damage
   worse than token cost. Pinned tier + model-callable memory search.
6. **Lazy tools:** extra round trips, undiscovered capabilities.
   Category descriptions are now load-bearing copy; test them.
7. **Local model variance:** quality/battery/heat on Kevin's device;
   honest labeling, easy opt-out, never the only path for important
   tasks.
8. **Meter/budget friction:** caps that interrupt mid-task or meters
   that disagree with the bill destroy trust in the 2× pricing.
   Reconcile with API usage; label estimates as estimates.
9. **Tokenizer mismatch:** local counts are approximations; budgets
   need headroom (~10%) so estimates never understate spend.
10. **Privacy:** ledger + summaries + facts are sensitive; keep local,
    exportable, deletable (protocol already requires this shape);
    never log prompts or keys.

## 12. Suggested build order

1. Ledger + meter + per-turn caps (measure first; everything else gets
   verified against it).
2. Lazy tool schemas + scope gating (largest single saving, mechanical).
3. T0 zero-token handlers for settings/greetings/FAQ/reminders.
4. Memory tiers with FTS5 retrieval + pinned cap.
5. Sliding window + T1 rolling summary.
6. Cheap/smart routing with escalation logging.
7. Prompt-cache prefix discipline (already mostly free via
   deterministic compilation) + verify GiveGigs API cache behavior.
8. Budgets/degradation ladder UI; golden-set eval gate at each step.

Open verifications before pricing or promises: GiveGigs AI API model
list + per-token prices + cache support/TTL/factor; actual schema token
sizes for the 306 ops; real deflection rate and turn counts from Kevin's
usage; T1 vs T2 quality on companion tasks.
