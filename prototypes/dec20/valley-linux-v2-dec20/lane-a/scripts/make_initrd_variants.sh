#!/bin/sh
# Build initrd variants from the existing prototype busybox tree (local only).
# Fast init: no `busybox --install -s` (skips ~300 symlink creations);
# call applets via busybox directly, echo is a shell builtin.
set -eu
SRC=${SRC:-$HOME/workspace/valley-usb-dec20/valley-linux/out}
OUT=${OUT:-out}; mkdir -p "$OUT" /tmp/valley-lane-a-rootfs
R=/tmp/valley-lane-a-rootfs; rm -rf "$R"; mkdir -p "$R/bin" "$R/proc" "$R/sys" "$R/dev"
zcat "$SRC/initrd.gz" | (cd "$R" && cpio -idm --quiet)
cp "$R/init" "$OUT/init.orig"
cat > "$R/init" <<'EOF'
#!/bin/busybox sh
/bin/busybox mount -t proc proc /proc
/bin/busybox mount -t sysfs sys /sys
/bin/busybox mount -t devtmpfs dev /dev
echo "VALLEY-LINUX-BOOT-OK" > /dev/console
echo "VALLEY-LINUX-BOOT-OK" > /dev/ttyS0
/bin/busybox sleep 3600
EOF
chmod +x "$R/init"; cp "$R/init" "$OUT/init.fast"
cd "$R"; find . | cpio -o -H newc --quiet > "$OLDPWD/$OUT/initrd-fast.cpio"; cd "$OLDPWD"
gzip -9 -c "$OUT/initrd-fast.cpio" > "$OUT/initrd-fast.gz"
zstd -3  -q -f "$OUT/initrd-fast.cpio" -o "$OUT/initrd-fast.zst3"
zstd -19 -q -f "$OUT/initrd-fast.cpio" -o "$OUT/initrd-fast.zst19"
ls -l "$SRC/initrd.gz" "$OUT"/initrd-fast.*
