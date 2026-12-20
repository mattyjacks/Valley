# Secure Boot + measured boot

Chain: firmware db -> shim (Microsoft-signed, distro/Valley MOK) -> systemd-boot/GRUB signed -> UKI signed (kernel+initramfs+cmdline in one signed PE binary, so cmdline/initramfs cannot be tampered) -> dm-verity rootfs (root hash in signed cmdline) -> LUKS data.
- Enroll Valley MOK via shim MokManager on first install (user physically confirms with one-time code) or ship pre-enrolled on Valley hardware. Never ask user to disable Secure Boot; if firmware lacks it, warn + continue with LUKS-only (user's machine, user's call).
- Kernel lockdown=confidentiality when Secure Boot on; module signing enforced; `dbx` revocation updates via fwupd/LVFS + signed update channel.
- Measured boot: TPM2 PCRs 0,2,4,7 (+11 for UKI sections via systemd-stub). TPM LUKS slot sealed to PCR7 (+PIN) so firmware/bootloader changes require passphrase fallback, not data loss. Remote attestation optional later; local policy first.
- Recovery UKI signed with same key, boots to recovery UI only (no general root shell unless user unlocks data with passphrase/recovery key first).
- Key custody: offline root signing key, CI intermediate with short expiry, revocation manifest procedure documented + drilled before first release.
