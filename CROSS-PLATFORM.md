# Valley Forever — Cross-Platform Roadmap

Goal: one companion experience on Web, Android, iOS, Windows, macOS, Linux. No store submission/payment in this phase.

## Recommendation
Shared web core (HTML/CSS/JS or React) + PWA now; Tauri 2 wrapper for desktop + mobile next; Capacitor fallback if native plugins/store review demand it. Reuse valleynet-pet Tauri overlay as desktop shell research, not as mobile base. Avoid Expo rewrite unless native performance becomes blocker — would duplicate web core.

## Layers
- `core/` companion schema (name, look, personality, mission), chat engine interface, Kenyago prompts, local storage, export/import JSON.
- `web/` PWA: manifest + service worker, installable Android/desktop, iOS Add to Home Screen.
- `desktop/` Tauri: tray, always-on-top pet mode, notifications, file access.
- `mobile/` Tauri 2 Android/iOS or Capacitor: push, share sheet, camera for art uploads.
- `ai/` provider abstraction: local demo replies → GiveGigs AI APIs → user-chosen model; keys server-side only, never in app bundle.
- Sync later: account + encrypted companion config; offline-first, conflict = last-write with export backup.

## Phases
1. Local prototype (now): Valley Forever page (Kevin preset), PWA manifest/SW, video review. No commit/deploy.
2. Extract shared core, add companion gallery (Valley, Kevin's, user-made), import/export.
3. Tauri desktop build from valleynet-pet learnings; Windows first (matt-pc).
4. Android PWA/Tauri test device; iOS PWA limits documented (push/storage).
5. Store readiness only on Matthew approval: icons, privacy policy, AI disclosure, age rating, no romantic framing.

## Guardrails
AI disclosure everywhere; not human/girlfriend; no impersonation; official APIs only; secrets server-side; Matthew/Kevin review before commit/deploy/store.
