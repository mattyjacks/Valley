#!/bin/sh
# Install Lane B kiosk files into a rootfs/DESTDIR. Dry-run by default:
# prints what would happen; pass --apply to actually copy. Local only.
#   scripts/install.sh [--apply] [--destdir DIR] [--prefix /usr/local]
set -eu
APPLY=0; DESTDIR="${DESTDIR:-}"; PREFIX=/usr/local
while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    --destdir) DESTDIR=$2; shift ;;
    --prefix) PREFIX=$2; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
  shift
done
SRC=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SHARE="$DESTDIR$PREFIX/share/valley-kiosk"
run() { if [ "$APPLY" = 1 ]; then "$@"; else echo "would: $*"; fi; }

run mkdir -p "$SHARE/www" "$SHARE/bridge" "$SHARE/kiosk" \
             "$DESTDIR$PREFIX/bin" "$DESTDIR$PREFIX/lib/systemd/user"
run cp "$SRC/www/index.html" "$SRC/www/styles.css" "$SRC/www/app.js" "$SHARE/www/"
run cp "$SRC/bridge/valley_bridge.py" "$SHARE/bridge/"
run cp "$SRC/apps.json" "$SHARE/"
run cp "$SRC/kiosk/valley-kiosk.sh" "$SHARE/kiosk/"
# Entry point on PATH; VALLEY_HOME pins it to the installed share dir.
if [ "$APPLY" = 1 ]; then
  printf '#!/bin/sh\nexport VALLEY_HOME=%s\nexec %s/kiosk/valley-kiosk.sh "$@"\n' \
    "$PREFIX/share/valley-kiosk" "$PREFIX/share/valley-kiosk" \
    > "$DESTDIR$PREFIX/bin/valley-kiosk.sh"
  chmod +x "$DESTDIR$PREFIX/bin/valley-kiosk.sh" "$SHARE/kiosk/valley-kiosk.sh"
else
  echo "would: write $DESTDIR$PREFIX/bin/valley-kiosk.sh (VALLEY_HOME=$PREFIX/share/valley-kiosk)"
fi
run cp "$SRC/systemd/valley-kiosk.service" "$DESTDIR$PREFIX/lib/systemd/user/"
echo "install: $([ "$APPLY" = 1 ] && echo done || echo dry-run) -> $SHARE"
echo "packages the image still needs: cage chromium python3 foot thunar firefox-esr (see README)"
