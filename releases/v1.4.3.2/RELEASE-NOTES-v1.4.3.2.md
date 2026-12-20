# Valley Forever v1.4.3.2

Improved the heck out of it before publishing, per Matt.

- Ubuntu uninstaller: in-app menu, `valley uninstall [--purge]`, and
  `ValleyForever-Ubuntu-Uninstall.sh` release asset. Keep-settings default,
  purge deletes settings + saved credential + libsecret entry. Removes
  package, autostart, CLI/alternatives links, AppArmor profile, stops
  processes (verified, escalates), AppImage siblings.
- Real-time video call window (Ubuntu + Windows): consent-first camera/mic,
  self-view, mic/camera toggles, persistent Mute Valley, audio-only
  fallback, low-CPU 512 pose video (no orb/laptop/star poses anywhere,
  pet included), nothing recorded.
- Electron media permission allowlist: camera/mic only for Valley's own
  call/local origin; everything else denied by default.
- Login three ways: GiveGigs OAuth (PKCE S256), email + password (sent
  once over HTTPS, never stored/logged), or API key. Token stored in OS
  keychain. Backend auth endpoints fail closed with a clear message until
  live; API key path works today.
- Micro Money meter: 1,000,000 mM = $1, Talk $5/hour = 5,000,000 mM/hour
  settled per second with fractional carry (3600s sums exactly), $100 max
  pack, $250 balance cap, 2x compute cost.
- Fixed pre-existing broken auth test path; new v1.4.3.2 test suite in CI
  plus uninstaller smoke test (package + AppArmor gone after removal).
- Fresh-Ubuntu one-download installer, seamless self-update, desktop pet,
  CLI, and SIGTRAP fixes from v1.4.3.1 all carried forward.

Four-part display version 1.4.3.2 (internal semver 1.4.3-2), climbing
toward the 1.4.20 North Star. Free relationships. Paid computation.
DIE TRYING!!!
