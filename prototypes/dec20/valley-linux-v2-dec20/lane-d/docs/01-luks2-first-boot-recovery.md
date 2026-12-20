# LUKS2 first-boot, recovery

## First boot (installer or first power-on, before any user data)
1. Generate per-device secrets on-device (never baked into image, never shared across devices): user passphrase (user-chosen, zxcvbn-style strength hint, min 12 chars encouraged not hard-blocked), 128-bit+ recovery key formatted in groups of 4.
2. `cryptsetup luksFormat --type luks2 --cipher aes-xts-plain64 --key-size 512 --hash sha512 --pbkdf argon2id --iter-time 2000 --key-slot 0` on `data` partition only. Verify target via converter guards (doc 05) first.
3. Add recovery key slot 1 (`luksAddKey`), optional TPM2+PIN slot 2 via `systemd-cryptenroll --tpm2-device=auto --tpm2-with-pin=yes`. TPM without PIN is convenience, not security - label it as such in UI.
4. Header backup: `cryptsetup luksHeaderBackup` -> encrypted file on ESP? No: header backup + recovery key go to user-chosen place (USB/print/QR). Require explicit "I saved it" checkbox + re-type 2 recovery groups before proceeding. A header backup without a key is useless; a key without header after header corruption is useless - ship both, explain both.
5. `/etc/crypttab`: `valley-data UUID=<uuid> none luks,discard` (discard only if SSD + user accepts trim leakage tradeoff; default off for privacy, on for longevity - ask). Initramfs unlock via systemd-cryptsetup; passphrase prompt in UKI initramfs, 3 tries then recovery shell that can only retry/reboot (no root shell pre-unlock).
6. Wipe key material from RAM/installer tmpfs, `cryptsetup close` test-open once to prove passphrase+recovery both unlock before declaring success.

## Recovery paths (in order)
1. Forgotten passphrase -> recovery key slot.
2. TPM cleared / motherboard swap -> passphrase or recovery (TPM slot simply fails, never bricks).
3. Corrupted header -> `luksHeaderRestore` from backup + any key.
4. All keys lost -> data is gone by design. Say so plainly in first-boot UI; offer optional encrypted backup to external drive / GiveGigs (user-key-encrypted, server never sees plaintext).
5. Factory reset = reformat data partition + new keys; root slots untouched. Secure-erase: `cryptsetup luksErase` (kills key slots) is sufficient crypto-erase; full overwrite optional.

## Rules
- Never log passphrases/recovery keys; never transmit them; support can never recover them.
- Key rotation: `luksChangeKey` / add-new-then-remove-old slot; document in settings UI.
- Suspend: lock screen + optionally `cryptsetup luksSuspend` on lid-close for high-security mode (resume needs passphrase).
