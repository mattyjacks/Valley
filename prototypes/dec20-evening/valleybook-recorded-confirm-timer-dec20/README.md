# Setup confirm timers: 2s every page, 10s Master password (2026 AD)
Matt Dec 20 2026: "Master password recorded confirm 10 sec timer" +
"Two sec confirm every setup page."

Local batch only: nothing installed. 9/9 + 39/39 tests pass.

## Rules
- **Every setup page: Continue locked for 2 seconds** (choose
  casual/business Valley, welcome, terms, name, disk, plan, erase
  confirm, Master password, people, guest-default, Wi-Fi, done).
  Anti click-through dwell so each screen is actually seen.
- **Master password recorded-confirm: 10 seconds.** Screen says
  "Write your Master password down now", progress ring + big
  seconds, Valley calm-animated. Then pick how recorded (card /
  manager / envelope / printed), then re-enter from the written copy
  to prove it. Recovery-code recorded-confirm recommended same 10s.
- Timers are **minimum waits, never deadlines**: button stays
  enabled forever after, no expiry, no penalty, early tap = gentle
  shake + seconds left, never an error/lockout.
- **Decline and Back are always instant**, every page, equal weight.
  Terms Accept also needs scroll-to-end on new versions; Decline
  never waits. Erase still needs typed confirm; 2s lock after typing.
- Password/recovery never read aloud. Accessibility: large text,
  reduced-motion static bar, screen reader announces unlock once,
  extra time always allowed.

Gates: Matt batch go; installer wizard wiring with recovery-codes +
custom-installer + one-default-shard packets; pink ASUS dogfood
full setup timing/feel, accessibility check. No install/deploy.
