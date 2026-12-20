# Lane D - Valley Linux v2: Persistence, LUKS, A/B Signed Updates, Secure Boot, Hardening

Local-only design + mock-tested logic. **No real disk was wiped, partitioned, or encrypted.**
No existing `valley-linux-v2-dec20/` packet was present when this lane started, so this is a fresh, self-contained packet other lanes can consume.

## Layout (target, not applied)
```
ESP        512 MiB  FAT32   signed UKI (kernel+initramfs+cmdline), shim/systemd-boot
root_a     8-16 GiB ext4/erofs read-only (verity)  slot A
root_b     8-16 GiB ext4/erofs read-only (verity)  slot B
data       rest     LUKS2 -> ext4/btrfs  /home, /var/lib/valley, models, user files
recovery   2 GiB    ext4 read-only signed recovery UKI + tools (optional, can be ESP-resident)
```
Root is immutable; all mutable state lives on encrypted `data`. That makes A/B update = write inactive slot, flip boot entry, reboot, health-check, commit or roll back. User data is never touched by an OS update.

## Contents
- `docs/01-luks2-first-boot-recovery.md` - first-boot enrollment, recovery key, TPM2+PIN, header backup
- `docs/02-ab-signed-updates-rollback.md` - manifest, signing, slot state machine, anti-rollback, health gate
- `docs/03-secure-boot-measured-boot.md` - shim/UKI/MOK, dbx, TPM PCR policy
- `docs/04-hardening.md` - kernel/sysctl/AppArmor/firewall/services checklist
- `docs/05-converter-safety.md` - converting an existing machine/USB without destroying data
- `src/valley_persist/` - pure-logic Python (no root, no device access): manifest verify, slot machine, converter guards, LUKS plan, hardening audit
- `scripts/` - shell skeletons, **dry-run by default**, destructive path triple-gated and never exercised here
- `config/` - sysctl, nftables, crypttab/initramfs examples (templates, not installed)
- `tests/` - pytest/unittest, mock/temp files only

## Run tests
```sh
cd ~/workspace/valley-linux-v2-dec20/lane-d && python3 -m unittest discover -s tests -v
```

## Safety invariants (enforced in code + tests)
1. Converter/installer refuses: system/root disk, mounted target, too-small disk, missing backup attestation, missing typed confirmation, non-removable disk in USB mode.
2. Update refuses: bad signature, hash mismatch, downgrade below floor (except signed recovery), writing the *active* slot, untested slot marked good without health pass.
3. LUKS: no default/shared passphrase, recovery key shown once + header backup required before first reboot, Argon2id, key slots: 0=passphrase 1=recovery 2=TPM2+PIN(optional).
4. Every destructive shell step needs `VALLEY_ALLOW_DESTRUCTIVE=YES_I_UNDERSTAND` + typed device path + dry-run print first. Default is print-only.

## Open decisions for parent/Matt
- Base distro + update engine: RAUC vs systemd-sysupdate vs custom (recommendation in doc 02: sysupdate+UKI if systemd base, RAUC if Yocto/Buildroot).
- TPM2 required or optional? (Recommend optional-with-PIN; passphrase always works - never lock a user out of their own machine.)
- Signing key custody: offline key + CI signer; who holds recovery signing key.
- Data filesystem: ext4 (simple) vs btrfs (snapshots of /home before updates).
