# Valley Forever — Token-Budget Engine (local prototype)

Zero-dependency Node (≥20) prototype. No model calls, no network, no spend.
It plans a request cheaply *before* any provider call: prune context, tier
memory, lazy-load tool schemas, route the model, key the prompt cache, and
meter per-user/day budget.

```bash
node --test          # 22 tests
node examples/demo.js
```

## Modules

| File | What it does |
|---|---|
| `src/tokenEstimator.js` | Deterministic ~4-chars/token estimator (budgeting, not billing) |
| `src/contextPruner.js` | Keep system + pinned + summary + last N within a token cap; never drops system/pinned (reports `overBudget` instead) |
| `src/memoryTierSelector.js` | Hot (pinned/recent-important) / warm (query-relevant) / cold (archived stub) tiers, scored by overlap·0.6 + importance·0.25 + recency·0.15 |
| `src/modelRouter.js` | `cheap` / `smart` / `local-demo` by task complexity; local-only/offline → local-demo ($0); budget pressure downgrades smart→cheap |
| `src/lazyToolLoader.js` | Loads only intent-relevant schemas from a 305-op registry (demo registry generator included), dedupes versioned variants |
| `src/budgetMeter.js` | Per-user/day token + cost ledger, `ok`/`warning` (≥80%)/`exhausted`, snapshot/restore |
| `src/promptCacheKey.js` | SHA-256 stable-prefix key (system + sorted tools); volatile content stays out of the prefix |
| `src/index.js` | `planRequest()` — all levers in one call + naive-baseline savings report |

## Example

```js
import { planRequest, generateDemoRegistry, BudgetMeter } from './src/index.js';

const meter = new BudgetMeter({ dailyTokenLimit: 100_000, dailyCostLimitUsd: 1 });
const plan = planRequest({
  userId: 'kevin-demo',
  task: 'Help me update my art portfolio and search jobs',
  messages,            // full history, system first; mark key turns { pinned: true }
  memories,            // [{ id, text, importance, ageDays, pinned? }]
  summary: 'Kevin is an artist building a portfolio and job hunting…',
  registry: generateDemoRegistry(305), // swap in the real GiveGigs registry
  meter,
});
plan.route.tier        // 'cheap'
plan.tools.names       // 8 relevant ops, not 305
plan.cache.key         // 'vf_v1_…'
plan.savings           // { baselineTokens, plannedTokens, savingsPct, byLever, … }

// After the real provider call, record ACTUAL usage:
meter.record('kevin-demo', { inputTokens, outputTokens, costUsd });
```

Individual levers also work standalone:

```js
import { pruneContext, selectTools, routeModel } from './src/index.js';
pruneContext({ messages, maxTokens: 4000, keepLastN: 8, summary });
selectTools({ intent: 'send email', registry, maxTools: 8 });
routeModel({ task: 'hi thanks' });                 // cheap
routeModel({ task: 'debug this race condition…' }); // smart
routeModel({ task: 'journal', privacy: 'local-only' }); // local-demo, $0
```

## Measured demo savings (`node examples/demo.js`)

Simulated session: 121 messages, 60 memories, 305 tool ops, task =
"update my art portfolio and search jobs". Baseline = full history + all
memories + all 305 schemas; planned = pruned + tiered + lazy-loaded.

- **21,976 → 1,014 input tokens (95.4% saved, 20,962 tokens)**
- By lever: lazy tools **17,480** · context pruning **2,906** · memory tiers **576**
- Tools loaded: 8 of 305 · memories selected: 12 of 60 (48 cold) · turns dropped: 111 of 120
- Routed to `cheap`; illustrative cost $0.000452 vs $0.0105 on smart (**$0.01009 saved/call** at demo prices)
- Budget after the call: 1,514 / 100,000 daily tokens (1.5%)

The dominant lever is lazy tool loading — schemas are re-paid on every call,
so a 305-op registry must never be loaded wholesale.

## Caveats / next steps

- Estimator is a heuristic; swap in the chosen provider's tokenizer behind
  `tokenEstimator.js` before billing decisions.
- Model prices in `modelRouter.js` are **illustrative demo numbers**, not
  provider quotes.
- Summarization itself is upstream (this engine consumes a `summary` string);
  generate it on the cheap/local tier, infrequently, and cache it.
- `BudgetMeter` is in-memory; persist `snapshot()` (DB/KV) for production.
- Keyword scoring for memory/tools is the zero-dep baseline; embeddings can
  replace `scoreMemory`/`selectTools` scoring without changing interfaces.
