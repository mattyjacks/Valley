#!/bin/sh
# Apply boot trims to a staged Valley rootfs (run on build host, root).
# Usage: trim_rootfs.sh /path/to/rootfs   (idempotent, local only)
set -eu
R=${1:?rootfs path}; [ -d "$R/etc/systemd/system" ] || { echo "not a rootfs: $R"; exit 1; }
# --- Mask units a read-only kiosk never needs (timers that wake + scan) ---
# NOT masked: NetworkManager, wpa_supplicant, dbus, systemd-logind, udev,
# pipewire/wireplumber (user), valley-kiosk. Wifi/audio/login stay intact.
for u in apt-daily.timer apt-daily-upgrade.timer man-db.timer e2scrub_all.timer \
         fstrim.timer motd-news.timer update-notifier-download.timer \
         ModemManager.service bluetooth.service cups.service avahi-daemon.service \
         plymouth-start.service plymouth-quit.service \
         systemd-journal-flush.service ldconfig.service; do
  ln -sf /dev/null "$R/etc/systemd/system/$u"
done
# ldconfig masked ONLY because cache is prebuilt below; regenerate on update.
chroot "$R" ldconfig 2>/dev/null || true
# Prebuild caches so first boot does not: fontconfig, icon, python bytecode
chroot "$R" fc-cache -f >/dev/null 2>&1 || true
find "$R/usr/lib" -name '*.py' -path '*python3*' -exec python3 -m py_compile {} + 2>/dev/null || true
# --- journald: volatile, capped (no disk sync stalls on USB) ---
mkdir -p "$R/etc/systemd/journald.conf.d"
cat > "$R/etc/systemd/journald.conf.d/valley.conf" <<'EOF'
[Journal]
Storage=volatile
RuntimeMaxUse=32M
ForwardToSyslog=no
EOF
# --- Faster failure, not 90s hangs: cap stop/start timeouts ---
mkdir -p "$R/etc/systemd/system.conf.d"
cat > "$R/etc/systemd/system.conf.d/valley.conf" <<'EOF'
[Manager]
DefaultTimeoutStartSec=20s
DefaultTimeoutStopSec=10s
DefaultDeviceTimeoutSec=15s
EOF
# NetworkManager: do not block boot on connectivity (kiosk starts offline,
# Valley UI shows wifi picker; network-online.target is the classic stall)
mkdir -p "$R/etc/systemd/system/NetworkManager-wait-online.service.d"
cat > "$R/etc/systemd/system/NetworkManager-wait-online.service.d/valley.conf" <<'EOF'
[Service]
ExecStart=
ExecStart=/usr/bin/nm-online -s -q --timeout=5
EOF
# --- sysctl: USB-friendly writeback, swappiness for zram-less kiosk ---
cat > "$R/etc/sysctl.d/99-valley-boot.conf" <<'EOF'
vm.swappiness=10
vm.dirty_background_ratio=5
vm.dirty_ratio=15
kernel.printk=3 4 1 3
EOF
# --- live-config: skip slow/pointless components on every boot ---
mkdir -p "$R/etc/live/config.conf.d"
cat > "$R/etc/live/config.conf.d/valley.conf" <<'EOF'
LIVE_CONFIG_NOCOMPONENTS="locales keyboard-configuration tzdata user-setup sudo"
EOF
echo "trim applied to $R"
