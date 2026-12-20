#!/bin/sh
# Valley kiosk: cage (Wayland) + Chromium fullscreen to the local Valley UI.
#
# Flow: start valley_bridge.py on 127.0.0.1:$VALLEY_PORT (serves www/ and the
# allowlisted app-launcher API), wait for its health endpoint, then run
# Chromium --kiosk under cage. If the bridge cannot start (no python3, port
# taken), fall back to the same UI over file:// - backgrounds, outfits,
# settings and basic chat still work offline; only app launching is disabled.
# If cage is missing but a Wayland/X session already exists (desktop preview),
# Chromium kiosk runs directly. Exit codes: 127 = required binary missing.
set -u

VALLEY_PORT="${VALLEY_PORT:-8765}"
# Install layout: <prefix>/share/valley-kiosk/{www,bridge,kiosk,apps.json}
# Dev layout:     lane-b/{www,bridge,kiosk,apps.json}  (script in kiosk/)
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
VALLEY_HOME="${VALLEY_HOME:-$(dirname -- "$SCRIPT_DIR")}"
VALLEY_STATE_DIR="${VALLEY_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/valley-kiosk}"
export VALLEY_STATE_DIR VALLEY_PORT
mkdir -p "$VALLEY_STATE_DIR/chromium-profile"

log() { printf 'valley-kiosk: %s\n' "$*" >&2; }

CHROMIUM=""
for bin in chromium chromium-browser google-chrome-stable google-chrome; do
  if command -v "$bin" >/dev/null 2>&1; then CHROMIUM=$bin; break; fi
done
[ -n "$CHROMIUM" ] || { log "no chromium/chromium-browser found"; exit 127; }

# --- bridge (optional but preferred) ---------------------------------------
BRIDGE_PID=""
URL="file://$VALLEY_HOME/www/index.html?offline=1"
if command -v python3 >/dev/null 2>&1 && [ -f "$VALLEY_HOME/bridge/valley_bridge.py" ]; then
  python3 "$VALLEY_HOME/bridge/valley_bridge.py" --port "$VALLEY_PORT" \
    >>"$VALLEY_STATE_DIR/bridge.log" 2>&1 &
  BRIDGE_PID=$!
  # Wait up to ~5s for health; python3 is guaranteed present in this branch.
  if python3 - "$VALLEY_PORT" <<'PY'
import sys, time, urllib.request
port = sys.argv[1]
for _ in range(50):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1) as r:
            sys.exit(0 if r.status == 200 else 1)
    except Exception:
        time.sleep(0.1)
sys.exit(1)
PY
  then
    URL="http://127.0.0.1:$VALLEY_PORT/"
  else
    log "bridge did not become healthy; using offline file:// fallback"
    kill "$BRIDGE_PID" 2>/dev/null || true
    BRIDGE_PID=""
  fi
else
  log "python3/bridge missing; using offline file:// fallback"
fi

cleanup() { [ -n "$BRIDGE_PID" ] && kill "$BRIDGE_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

# --- chromium flags ----------------------------------------------------------
# --ozone-platform=wayland only when we are actually on Wayland (cage or an
# existing Wayland session); forcing it under X11 breaks startup.
CHROMIUM_FLAGS="--kiosk --no-first-run --noerrdialogs --disable-infobars
  --disable-session-crashed-bubble --disable-dev-shm-usage
  --user-data-dir=$VALLEY_STATE_DIR/chromium-profile
  --autoplay-policy=no-user-gesture-required
  --check-for-update-interval=31536000 --disable-features=Translate"
case "${VALLEY_GPU:-auto}" in
  swiftshader) CHROMIUM_FLAGS="$CHROMIUM_FLAGS --use-gl=angle --use-angle=swiftshader" ;;
  egl)         CHROMIUM_FLAGS="$CHROMIUM_FLAGS --use-gl=egl" ;;
  auto)        : ;;  # let Chromium/mesa pick; safe-graphics boot entry sets swiftshader
  *) log "unknown VALLEY_GPU=$VALLEY_GPU (auto|egl|swiftshader)"; exit 2 ;;
esac

log "starting $CHROMIUM at $URL"
if command -v cage >/dev/null 2>&1 && [ -z "${WAYLAND_DISPLAY:-}" ] && [ -z "${DISPLAY:-}" ]; then
  # Bare console (the stick): cage owns the display. -s keeps VT switching
  # (Ctrl+Alt+F2 support console) available.
  if [ -z "${XDG_RUNTIME_DIR:-}" ]; then
    XDG_RUNTIME_DIR="/run/user/$(id -u)"
    if [ ! -d "$XDG_RUNTIME_DIR" ]; then
      XDG_RUNTIME_DIR="$VALLEY_STATE_DIR/runtime"
      mkdir -p "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR"
    fi
    export XDG_RUNTIME_DIR
  fi
  # shellcheck disable=SC2086  # CHROMIUM_FLAGS is a deliberate word list
  cage -s -- "$CHROMIUM" $CHROMIUM_FLAGS \
    --enable-features=UseOzonePlatform --ozone-platform=wayland "$URL"
elif [ -n "${WAYLAND_DISPLAY:-}" ]; then
  # shellcheck disable=SC2086
  "$CHROMIUM" $CHROMIUM_FLAGS \
    --enable-features=UseOzonePlatform --ozone-platform=wayland "$URL"
elif [ -n "${DISPLAY:-}" ]; then
  # shellcheck disable=SC2086
  "$CHROMIUM" $CHROMIUM_FLAGS "$URL"
else
  log "no cage, Wayland, or X session available; cannot start kiosk"
  exit 127
fi
