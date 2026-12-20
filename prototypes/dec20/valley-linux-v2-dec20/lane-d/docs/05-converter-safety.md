# Converter safety (existing PC / USB -> Valley Linux)

The converter is the most dangerous tool in the product: it runs on a machine full of someone's life. Rules, enforced in `converter.py` + tests:
1. **Inventory first, write nothing**: list disks (model/serial/size/removable/mounted/filesystems), identify system disk, show plain-language plan + exactly what will be erased/kept.
2. **Refuse**: target == system disk (in-place mode requires separate explicit flow + backup), target mounted, target too small (<32 GiB), target contains the installer itself, serial mismatch between plan and execute (disk swapped mid-flow).
3. **Backup gate**: require attestation + spot-check (backup destination exists, recent timestamp, size plausible) or offer to make backup first. Dual-boot shrink-filesystem mode: fsck + shrink only with free-space headroom, never move partition start.
4. **Typed confirmation**: user types the disk model/serial suffix, not just clicks Yes. Countdown + cancel.
5. **Dry-run default** in every script; execute path prints each destructive command before running, logs to USB/installer media.
6. **Power**: refuse on battery <50% / no AC for laptops; refuse if SMART failing (warn + require override typed).
7. Post-install verify: boot entry present, LUKS unlock test, previous OS still bootable in dual-boot, recovery key saved - only then offer to remove installer media.
