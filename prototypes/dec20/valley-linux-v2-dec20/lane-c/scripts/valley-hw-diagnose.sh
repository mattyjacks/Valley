#!/bin/sh
# valley-hw-diagnose.sh - read-only support bundle collector.
# Redacts MAC addresses, IPs, SSIDs and serials by default.
# Never uploads anything; prints to stdout for the user to review/share.
# Usage: valley-hw-diagnose.sh [--json] [--no-redact]
set -eu

JSON=0; REDACT=1
for a in "$@"; do
  case "$a" in
    --json) JSON=1 ;;
    --no-redact) REDACT=0 ;;
    *) echo "usage: $0 [--json] [--no-redact]" >&2; exit 2 ;;
  esac
done

redact() {
  if [ "$REDACT" = "1" ]; then
    sed -E \
      -e 's/([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}/<mac>/g' \
      -e 's/([0-9]{1,3}\.){3}[0-9]{1,3}/<ip>/g' \
      -e 's/(SSID|ssid)[=: ]+[^ ]+/\1=<redacted>/g' \
      -e 's/(Serial|serial)[=: ]+[^ ]+/\1=<redacted>/g'
  else
    cat
  fi
}

section() { # $1=title, rest=command
  title=$1; shift
  printf '\n== %s ==\n' "$title"
  if command -v "$1" >/dev/null 2>&1; then
    "$@" 2>&1 | head -n 60 | redact || true
  else
    printf '(not available: %s)\n' "$1"
  fi
}

TIER_LINE="unknown"
[ -f /run/valley/hw.env ] && TIER_LINE=$(tr '\n' ' ' < /run/valley/hw.env)

if [ "$JSON" = "1" ]; then
  # Minimal, dependency-free JSON: tier summary only. Full detail is the
  # text mode; JSON exists for the kiosk support screen to render.
  esc=$(printf '%s' "$TIER_LINE" | sed 's/\\/\\\\/g; s/"/\\"/g')
  printf '{"valley_hw_env":"%s","redacted":%s}\n' "$esc" \
    "$([ "$REDACT" = "1" ] && echo true || echo false)"
  exit 0
fi

printf 'Valley Linux hardware diagnostics (redacted=%s)\n' "$REDACT"
printf 'hw.env: %s\n' "$TIER_LINE"
section "kernel" uname -a
section "pci (display/network/audio)" sh -c 'lspci -nn | grep -iE "vga|3d|display|network|ethernet|audio"'
section "usb" lsusb
section "drm devices" ls /sys/class/drm
section "renderer" sh -c 'eglinfo -B 2>/dev/null | grep -iE "renderer|vendor|version" | head -5'
section "vulkan devices" sh -c 'vulkaninfo --summary 2>/dev/null | grep -E "deviceName|driverName" | head -6'
section "rfkill" rfkill list
section "network devices" nmcli -t device status
section "wifi backend" sh -c 'systemctl is-active iwd NetworkManager; iwctl device list 2>/dev/null | head -10'
section "audio status" wpctl status
section "alsa cards" cat /proc/asound/cards
section "firmware failures (dmesg)" sh -c 'dmesg 2>/dev/null | grep -iE "firmware.*(fail|error|not found)|Direct firmware load.*failed" | tail -20'
printf '\nDone. Nothing was uploaded. Review before sharing.\n'
