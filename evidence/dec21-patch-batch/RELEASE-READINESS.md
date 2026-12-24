# Release-readiness report

Local patch batch only. Stopped before deploy.

## What changed

Shared Valley core for roles, session relock, mode commands, body language, beat, aurora, karaoke, 120 text animations, Mercenary Unit, signed-update verifier, wake consent, and PIN KDF. Local Simple shells for phone/tablet/ValleyBook/ROGZ/PWA/desktop. Desktop pet Wayland drag and click-through. Desktop Hey Valley consent menu and camera deny. GiveGigs Simple Talk/Text, music default off, Valley Forever logo, hash-identical core copy.

## Files changed

Valley: `shared-core/**`, `shells/**`, `desktop/pet/*`, `desktop/main.js`, `desktop/rogz-status.html`, `evidence/dec21-patch-batch/**`

GiveGigs: `v7/public/valley-core/**`, `v7/public/images/valley-forever-logo.png`, `v7/src/components/simple-mode/simple-mode-front-door.tsx`, `v7/src/components/simple-mode/simple-mode.module.css`, `v7/scripts/tests/valley-core-parity.test.cjs`

## Tests run

See TEST-REPORT.md. Shared core 27/27. Pet pass. Hash parity pass.

## Screenshots

See ARTIFACT-REPORT.md and `screenshots/`.

## Artifacts

Local HTML shells and evidence only. No signed APK or installer.

## Parity status

Partial. See PARITY-MATRIX.md.

## Security status

Deny-by-default roles, relock clears owner memory, update fail-closed without public key, camera auto-on denied, wake consent required, PIN PBKDF2, audit redaction. Production signing not performed.

## Blockers

See BLOCKER-REPORT.md.

## Exact next Matt decision

Approve or reject the release-key ceremony, and say whether to pull GiveGigs origin Valley agent 1.2.0 before any later deploy batch. No deploy until that batch is approved.
