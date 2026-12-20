#!/bin/sh
# Valley Forever Ubuntu uninstaller. Keep settings by default; --purge removes them.
# Usage: sh ValleyForever-Ubuntu-Uninstall.sh [--keep|--purge] [--yes]
set -eu
MODE="keep"; YES=0
for a in "$@"; do case "$a" in
  --keep) MODE="keep";; --purge) MODE="purge";; --yes|-y) YES=1;;
  -h|--help) echo "Usage: $0 [--keep|--purge] [--yes]"; exit 0;;
  *) echo "Unknown option: $a" >&2; exit 2;; esac; done
if [ "$YES" -ne 1 ]; then
  printf 'Uninstall Valley Forever (%s settings)? [y/N] ' "$MODE"; read ans
  case "$ans" in y|Y|yes|YES) ;; *) echo "Cancelled."; exit 0;; esac
fi
echo "Stopping Valley Forever..."
pkill -f 'valley-forever|Valley Forever|backend/app.py' 2>/dev/null || true
for i in 1 2 3 4 5; do pgrep -f 'valley-forever|backend/app.py' >/dev/null 2>&1 || break; sleep 1; done
pkill -9 -f 'valley-forever|backend/app.py' 2>/dev/null || true
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"
if command -v apt-get >/dev/null 2>&1 && dpkg -s valley-forever >/dev/null 2>&1; then
  if [ "$MODE" = purge ]; then $SUDO apt-get purge -y valley-forever || true
  else $SUDO apt-get remove -y valley-forever || true; fi
fi
# AppImage / portable leftovers + autostart + desktop entries (user scope)
rm -f "$HOME/.config/autostart/valley-forever.desktop"
rm -f "$HOME/.local/share/applications/valley-forever.desktop" "$HOME/Desktop/valley-forever.desktop"
if [ -n "${APPIMAGE:-}" ]; then rm -f "$APPIMAGE" "$APPIMAGE.previous" "$APPIMAGE.new"; fi
# CLI symlink if it points at us (postrm also does this; belt and braces)
if [ -L /usr/bin/valley ]; then case "$(readlink /usr/bin/valley)" in "/opt/Valley Forever/"*) $SUDO rm -f /usr/bin/valley;; esac; fi
# AppArmor profile cleanup if package scripts did not run
if [ -f /etc/apparmor.d/valley-forever ]; then
  command -v apparmor_parser >/dev/null 2>&1 && $SUDO apparmor_parser -R /etc/apparmor.d/valley-forever 2>/dev/null || true
  $SUDO rm -f /etc/apparmor.d/valley-forever
fi
if [ "$MODE" = purge ]; then
  rm -rf "$HOME/.config/Valley Forever" "$HOME/.config/valley-forever" "$HOME/.local/share/valley-forever" "$HOME/.valley-forever"
  if [ -L "$HOME/.local/bin/valley" ]; then case "$(readlink "$HOME/.local/bin/valley")" in *valley-forever*) rm -f "$HOME/.local/bin/valley";; esac; fi
  command -v secret-tool >/dev/null 2>&1 && secret-tool clear service valley-forever account givegigs 2>/dev/null || true
  echo "Valley Forever uninstalled and settings purged."
else
  echo "Valley Forever uninstalled. Settings kept in ~/.config/Valley Forever (reinstall restores them)."
fi
