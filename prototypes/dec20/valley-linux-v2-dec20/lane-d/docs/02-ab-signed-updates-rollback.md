# A/B signed updates + rollback

## Bundle + manifest
Update = signed manifest (JSON) + rootfs image + UKI. Manifest fields: `version` (semver+build), `slot_image_sha256`, `uki_sha256`, `min_version_floor`, `created_at`, `channel`, `signer_key_id`. Signature: Ed25519 (minisign/signify style) over canonical manifest bytes; public keys pinned in rootfs + ESP, key rotation via manifest signed by old+new key. **Code in this lane uses HMAC-SHA256 as a test double only** - production must use Ed25519; interface (`verify_manifest`) is identical.

## Flow
1. Download to `data` (resumable, hash-checked in chunks), verify signature -> hashes -> version > current and >= floor.
2. Write **inactive** slot only (guard: refuse active slot), fsync, verify written image hash by re-reading.
3. Install new UKI to ESP as `valley-<version>.efi`, keep previous UKI; set boot entry next-boot = new slot, `boot_tries=3`, state=`pending`.
4. Reboot. Health gate within N minutes: systemd `valley-health.service` checks display/network/Valley app/data-mount; pass -> mark slot good, state=`committed`, tries reset; fail/timeout/crash-loop -> bootloader decrements tries, at 0 falls back to previous slot+UKI automatically.
5. Rollback is just booting the other slot - user data untouched (shared encrypted data, schema migrations must be backward-compatible one version, or snapshot data before first boot of new slot: btrfs snapshot / ext4 file-level backup of Valley DB).

## Anti-rollback vs recovery
`min_version_floor` in signed manifest + TPM NV counter (optional) prevents downgrade to known-vulnerable builds. Signed *recovery* bundle (separate key, explicit user confirmation in recovery UI) may bypass floor - otherwise a bad floor bricks the fleet. Never bypass on silent/auto path.

## Engine choice
- systemd base (Debian/Fedora/Arch): `systemd-sysupdate` + UKI + systemd-boot boot counting (`bootctl` tries-left in entry filename) - least custom code.
- Yocto/Buildroot/embedded: RAUC (signed bundles, slot classes, D-Bus API).
- Custom engine (this lane's state machine) only if neither fits; it mirrors sysupdate semantics so migration stays easy.

## Channels / rollout
stable/beta/dev channels, staged rollout % by device-id hash, halt switch (signed halt manifest), delta updates optional later (casync/zstd patches) - full image first, correctness before bandwidth.
