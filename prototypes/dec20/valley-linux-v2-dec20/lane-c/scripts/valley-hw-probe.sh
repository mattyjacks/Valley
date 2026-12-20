#!/bin/sh
# valley-hw-probe.sh - boot-time wifi/audio/GPU tier selection.
# Writes /run/valley/hw.env (see FALLBACK-MODES.md). Read-only w.r.t.
# hardware; safe to re-run (udev hotplug does). POSIX sh, no bashisms.
#
# Test hooks (never set in production):
#   VALLEY_FIXTURE_DIR  dir with cmdline/drm.txt/renderer.txt/vulkan.txt/
#                       net.txt/audio.txt/iwd.txt fixture files
#   VALLEY_HW_ENV       output path override (default /run/valley/hw.env)
set -eu

OUT=${VALLEY_HW_ENV:-/run/valley/hw.env}
FIX=${VALLEY_FIXTURE_DIR:-}
QUIET=0
[ "${1:-}" = "--quiet" ] && QUIET=1

read_fix() { # $1=name $2=default
  if [ -n "$FIX" ] && [ -f "$FIX/$1" ]; then cat "$FIX/$1"; else printf '%s' "$2"; fi
}

# --- kernel cmdline override: valley.tier=L0..L3 valley.wifi=off ---
if [ -n "$FIX" ]; then CMDLINE=$(read_fix cmdline ""); else CMDLINE=$(cat /proc/cmdline 2>/dev/null || echo ""); fi
TIER_OVERRIDE=""
case " $CMDLINE " in *" valley.tier="*) TIER_OVERRIDE=$(printf '%s' "$CMDLINE" | sed -n 's/.*valley\.tier=\(L[0-3]\).*/\1/p');; esac
WIFI_OFF=0
case " $CMDLINE " in *" valley.wifi=off "*) WIFI_OFF=1;; esac

# --- GPU ---
if [ -n "$FIX" ]; then
  DRM=$(read_fix drm.txt "card0")
  RENDERER_RAW=$(read_fix renderer.txt "llvmpipe")
  VULKAN_RAW=$(read_fix vulkan.txt "none")
else
  DRM=$(ls /sys/class/drm 2>/dev/null | grep -E '^card[0-9]+$' | head -1 || true)
  RENDERER_RAW=""
  if command -v eglinfo >/dev/null 2>&1; then
    RENDERER_RAW=$(eglinfo -B 2>/dev/null | sed -n 's/.*OpenGL renderer string: //p' | head -1 || true)
  fi
  [ -z "$RENDERER_RAW" ] && RENDERER_RAW="llvmpipe"
  VULKAN_RAW="none"
  if command -v vulkaninfo >/dev/null 2>&1; then
    VULKAN_RAW=$(vulkaninfo --summary 2>/dev/null | sed -n 's/.*deviceName *= *//p' | head -1 || true)
    [ -z "$VULKAN_RAW" ] && VULKAN_RAW="none"
  fi
fi

case "$RENDERER_RAW" in
  *iris*|*Iris*|*Intel*)        RENDERER=iris ;;
  *radeonsi*|*AMD*|*Radeon*)    RENDERER=radeonsi ;;
  *nouveau*|*NVK*|*NVIDIA*)     RENDERER=nouveau ;;
  *virgl*|*VirtIO*)             RENDERER=virgl ;;
  *llvmpipe*|*softpipe*|*SwiftShader*) RENDERER=llvmpipe ;;
  *)                            RENDERER=llvmpipe ;;
esac

VULKAN=0
case "$VULKAN_RAW" in none|""|*llvmpipe*|*Lavapipe*) VULKAN=0 ;; *) VULKAN=1 ;; esac

if [ -z "$DRM" ] || [ "$DRM" = "none" ]; then
  TIER=L3; RENDERER=none; VULKAN=0
elif [ "$RENDERER" = "llvmpipe" ]; then
  TIER=L2
elif [ "$VULKAN" = "1" ]; then
  TIER=L0
else
  TIER=L1
fi
[ -n "$TIER_OVERRIDE" ] && TIER=$TIER_OVERRIDE

case "$TIER" in
  L0) FLAGS="--use-gl=egl --enable-features=Vulkan,VulkanFromANGLE" ;;
  L1) FLAGS="--use-gl=egl --disable-features=Vulkan" ;;
  L2) FLAGS="--use-gl=egl --disable-features=Vulkan --disable-gpu-sandbox" ;;
  L3) FLAGS="" ;;
esac

# --- Wifi / network ---
if [ -n "$FIX" ]; then
  NET=$(read_fix net.txt "none")        # wifi|wired|wifi+wired|none
  IWD=$(read_fix iwd.txt "active")      # active|failed
else
  NET=none
  for d in /sys/class/net/*; do
    [ -e "$d" ] || continue
    iface=$(basename "$d"); [ "$iface" = "lo" ] && continue
    if [ -d "$d/wireless" ] || [ -e "$d/phy80211" ]; then
      case "$NET" in wired) NET=wifi+wired ;; none) NET=wifi ;; esac
    else
      case "$NET" in wifi) NET=wifi+wired ;; none) NET=wired ;; esac
    fi
  done
  IWD=failed
  if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet iwd 2>/dev/null; then IWD=active; fi
  # Unblock soft rfkill once; a hardware switch stays respected.
  command -v rfkill >/dev/null 2>&1 && rfkill unblock wifi 2>/dev/null || true
fi

if [ "$WIFI_OFF" = "1" ]; then
  case "$NET" in *wired*) WIFI=W2 ;; *) WIFI=W3 ;; esac
else
  case "$NET" in
    *wifi*) if [ "$IWD" = "active" ]; then WIFI=W0; else WIFI=W1; fi ;;
    wired)  WIFI=W2 ;;
    *)      WIFI=W3 ;;
  esac
fi

# --- Audio ---
if [ -n "$FIX" ]; then
  AUDIO_RAW=$(read_fix audio.txt "none")  # full|sink-only|alsa-only|none
else
  if [ -s /proc/asound/cards ] && ! grep -q "no soundcards" /proc/asound/cards 2>/dev/null; then
    if ls /proc/asound/card*/pcm*c >/dev/null 2>&1; then AUDIO_RAW=full; else AUDIO_RAW=sink-only; fi
  else
    AUDIO_RAW=none
  fi
fi
case "$AUDIO_RAW" in
  full)      AUDIO=A0 ;;
  sink-only) AUDIO=A1 ;;
  alsa-only) AUDIO=A2 ;;
  *)         AUDIO=A3 ;;
esac

mkdir -p "$(dirname "$OUT")"
TMP="$OUT.tmp.$$"
{
  printf 'VALLEY_TIER=%s\n' "$TIER"
  printf 'VALLEY_RENDERER=%s\n' "$RENDERER"
  printf 'VALLEY_VULKAN=%s\n' "$VULKAN"
  printf 'VALLEY_WIFI=%s\n' "$WIFI"
  printf 'VALLEY_AUDIO=%s\n' "$AUDIO"
  printf 'VALLEY_CHROMIUM_FLAGS="%s"\n' "$FLAGS"
} > "$TMP"
mv "$TMP" "$OUT"

[ "$QUIET" = "1" ] || printf 'valley-hw: tier=%s renderer=%s vulkan=%s wifi=%s audio=%s -> %s\n' \
  "$TIER" "$RENDERER" "$VULKAN" "$WIFI" "$AUDIO" "$OUT"
