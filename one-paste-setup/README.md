# Valley Forever — one-paste setup prototype (local only)

App name: **Valley Forever** everywhere. NanoClaw-based. Single setup step:
paste a GiveGigs API key (`givegigs-…`); model/tools/memory/channels
auto-configure. Spec: `../VALLEY-FOREVER-PROTOCOL.md`.

## Run
```
node server.mjs          # http://127.0.0.1:4177 (loopback only)
node test.mjs            # fake keys + mock upstream; ALL TESTS PASS
```

## Security handling
- Browser: password field, cleared on submit, key never in
  localStorage/cookies/logs/URL; CSP + no-store.
- Host (NanoClaw host role): validates `GET /api/ai/me` (Bearer header only),
  rate-limited (5/min), 4 KB body cap, binds 127.0.0.1.
- Storage: Vault adapter interface — prototype in-memory only; production
  OneCLI Agent Vault (NanoClaw default) / OS keyring (Tauri) / GiveGigs
  server proxy (hosted). Raw key never enters container, bundle, config
  JSON, or logs. State keeps only SHA-256 fingerprint (8 hex) + scopes.
- Disconnect deletes the vault entry and all configured state.

## Auto-config from the key alone
Model: GiveGigs AI API (metered; no second key). Tools: 306-op registry
gated by key scopes; mail:send/blog:publish/payments/delete/api-keys always
human-confirmed. Memory: local-first portable folder (protocol §2), sync
off. Channels: PWA on; Telegram/email post-setup opt-ins. Safety floor locked.

## Honest limits
Prototype vault is in-memory (restart = re-paste; by design until OneCLI/
keyring wired). Not committed/pushed/deployed. No real key was used in tests.
