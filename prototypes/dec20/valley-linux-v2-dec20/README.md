# Valley Linux v2 - way better swarm Dec 20 2026
Local batch, no order/deploy/spend. 75 tests total lanes A-D (31+14+19+11).
- Lane A boot/QEMU: UEFI Secure Boot 9.308s->8.081s (-13.2% TCG), zstd squashfs profile, trim scripts.
- Lane B kiosk/apps: cage/Chromium, offline fallback, launcher, a11y, backgrounds/outfit hooks.
- Lane C hardware: firmware matrix, wifi/audio/GPU fallback ladders, probe/diagnose.
- Lane D persistence/security: LUKS2, A/B signed updates rollback, Secure Boot/verity, hardening, converter guards.
Gates: full Debian squashfs root build, real stick/KVM test, cage secondary apps, signing custody, Matt batch/order approval. Do not order sticks yet.
