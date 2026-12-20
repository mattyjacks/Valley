#!/bin/sh
# Desktop preview: bridge in demo mode (launches simulated, nothing spawned).
# Then open http://127.0.0.1:8765/ in any browser. Ctrl+C to stop.
set -eu
SRC=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
PORT="${VALLEY_PORT:-8765}"
STATE="${VALLEY_STATE_DIR:-$(mktemp -d /tmp/valley-kiosk-demo.XXXXXX)}"
echo "Valley kiosk demo: http://127.0.0.1:$PORT/  (state: $STATE)"
exec python3 "$SRC/bridge/valley_bridge.py" --demo --port "$PORT" --state-dir "$STATE"
