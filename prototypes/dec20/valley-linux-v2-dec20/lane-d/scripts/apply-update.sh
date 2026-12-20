#!/bin/sh
# Skeleton: verify -> write inactive slot -> set pending boot. Dry-run default.
set -eu
echo "1. verify manifest signature + image hash (valley_persist.manifest.check_update)"
echo "2. write INACTIVE slot only, fsync, re-read + hash"
echo "3. install UKI to ESP, keep previous UKI, boot tries=3, state=pending"
echo "4. health gate commits or bootloader rolls back (docs/02)"
[ "${VALLEY_ALLOW_DESTRUCTIVE:-}" = "YES_I_UNDERSTAND" ] || { echo "Dry run only."; exit 0; }
echo "Refusing in lane packet: execution belongs in the signed updater service."
exit 1
