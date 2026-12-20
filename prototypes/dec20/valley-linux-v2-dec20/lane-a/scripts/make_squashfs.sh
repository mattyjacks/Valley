#!/bin/sh
# Squashfs profiles for Valley root (build host; needs squashfs-tools).
# Default FAST: zstd level 3, 256K blocks. Decompress speed is ~flat across
# zstd levels; level mainly trades build time + size. On USB2 (read-bound)
# smaller wins -> COMPAT/USB2 profile level 15. 1M blocks compress better but
# a single small file read decompresses 1M: worse random-read latency.
set -eu
R=${1:?rootfs}; OUT=${2:-valley-root.squashfs}; PROFILE=${PROFILE:-fast}
command -v mksquashfs >/dev/null || { echo "mksquashfs missing (apt install squashfs-tools)"; exit 2; }
case "$PROFILE" in
  fast)  OPTS="-comp zstd -Xcompression-level 3 -b 256K" ;;
  usb2)  OPTS="-comp zstd -Xcompression-level 15 -b 256K" ;;
  max)   OPTS="-comp zstd -Xcompression-level 19 -b 1M" ;;
  *) echo "PROFILE=fast|usb2|max"; exit 1;;
esac
# Exclude caches/logs that bloat image and slow mount scan:
# shellcheck disable=SC2086
mksquashfs "$R" "$OUT" $OPTS -noappend -no-xattrs \
  -e "$R/var/cache/apt" "$R/var/log" "$R/tmp" "$R/root/.cache"
ls -lh "$OUT"
