# QR phone sign-in, passkeys, Valley Hello, Chrome passkeys (Dec 20, 2026)

Local batch only: nothing installed/deployed, no real QR or credential.
15/15 tests pass. Screens casual + business (white suit), actual Valley
Forever logo badge, QR area is an honest placeholder - the real code is
generated at runtime on-device, never invented artwork.

- QR phone: optional setup step after Connect, plus Sign in screen and
  Public session-only. Scan, phone shows ValleyBook 10-char identity,
  approve with phone passkey/biometric, no password typed/saved on the
  machine. 2-minute single-use signed challenge, short-code and
  email-code fallbacks, offline skip.
- Passkeys: FIDO2/WebAuthn discoverable, user verification, private key
  never leaves phone enclave/security key/TPM, origin-bound anti-phishing.
  Loss never locks the machine: Master password + recovery code remain root.
- Valley Hello (Windows Hello equivalent): fingerprint (fprintd, template
  on device), face IR only opt-in local, PIN with TPM rate limiting,
  phone approve, security key tap. Unlocks a session only; first boot,
  vault, and key management still need Master password. Guest never.
  Pink ASUS floor: PIN + phone + passkey, no fake biometric claim.
- Chrome passkeys: givegigs.com in Chrome/Chromium offers passkey first,
  conditional mediation autofill, Google Password Manager sync offered
  never forced, hybrid transport QR + Bluetooth phone passkey, ValleyBook
  Chromium kiosk same stack.

Gates: batch go, GiveGigs WebAuthn backend + QR challenge service,
pink ASUS PIN/phone drill, golden-board fingerprint/IR/TPM matrix,
counsel biometric consent copy.
