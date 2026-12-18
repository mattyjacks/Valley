# Valley Forever — steerability + routing prototype

Zero-dependency Node (>=18) prototype for `../steerability-routing.md`.
No downloads, no installs, no network, no spend.

```sh
npm test        # node --test
npm run demo    # routing decisions for sample turns
```

- `src/steering.js` — steering profile parser/validator (safety floor is
  frozen code, rejected if a profile/command tries to set it), slash +
  natural in-conversation steering commands with session/persistent scope,
  and the L0→L3 prompt-layer compiler with prefix hashes for KV-cache reuse.
- `src/router.js` — pure local-first router: zero-token deflection →
  local SLM default → GiveGigs cloud only for hard tasks / context
  overflow / low local confidence, with offline + privacy + budget caps
  that ask or fall back instead of silently spending. Includes budget
  meter entries (JSONL-ready).

Prices in `router.js` are illustrative placeholders; replace with live
GiveGigs AI API rates before any user-facing cost claim.
