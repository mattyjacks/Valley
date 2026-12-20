#!/bin/sh
# Rebuild out/esp-fast.img from prototype ESP: timeout=0 grub + zstd19 initrd.
set -eu
SRC=${SRC:-$HOME/workspace/valley-usb-dec20/valley-linux/out/esp.img}
mkdir -p out; cp "$SRC" out/esp-fast.img; chmod +w out/esp-fast.img
cat > out/grub.cfg.bench-fast <<'EOF'
set timeout=0
set timeout_style=hidden
terminal_output console
menuentry "Valley Linux" {
  linux /live/vmlinuz console=ttyS0,115200 quiet loglevel=3 nowatchdog nmi_watchdog=0 audit=0 random.trust_cpu=on
  initrd /live/initrd
}
EOF
export MTOOLS_SKIP_CHECK=1
mcopy -o -i out/esp-fast.img out/grub.cfg.bench-fast ::/EFI/BOOT/grub.cfg
mcopy -o -i out/esp-fast.img out/initrd-fast.zst19 ::/live/initrd
cp /usr/share/OVMF/OVMF_VARS_4M.ms.fd out/vars-fast.fd; chmod +w out/vars-fast.fd
echo "out/esp-fast.img ready"
