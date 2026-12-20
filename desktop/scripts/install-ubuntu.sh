#!/bin/sh
# Valley Forever one-download Ubuntu installer (fresh install friendly).
# Handles stale apt lists: runs apt-get update, then installs the .deb
# through apt so every dependency resolves automatically. No manual
# apt update, no hunting package names. Usage:
#   sh ValleyForever-Ubuntu-Install.sh [path-or-url-to-deb]
set -eu
VERSION="1.4.3.1"
DEB_URL="https://github.com/mattyjacks/Valley/releases/download/v${VERSION}/ValleyForever-${VERSION}-amd64.deb"
SRC="${1:-$DEB_URL}"
TMP=""
cleanup() { if [ -n "$TMP" ]; then rm -rf "$TMP"; fi; return 0; }
trap cleanup EXIT
case "$SRC" in
  http://*|https://*)
    TMP="$(mktemp -d)"; DEB="$TMP/valley-forever.deb"
    echo "Downloading Valley Forever $VERSION..."
    if command -v curl >/dev/null 2>&1; then curl -fL "$SRC" -o "$DEB";
    elif command -v wget >/dev/null 2>&1; then wget -O "$DEB" "$SRC";
    else echo "Need curl or wget to download. Install one, or pass a local .deb path." >&2; exit 1; fi
    ;;
  *) DEB="$SRC" ;;
esac
[ -f "$DEB" ] || { echo "Deb not found: $DEB" >&2; exit 1; }
case "$DEB" in /*|./*|../*) ;; *) DEB="./$DEB" ;; esac
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"
echo "Refreshing package lists (fresh Ubuntu safe)..."
$SUDO apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 update
echo "Installing Valley Forever and all dependencies..."
# apt install of a local .deb resolves Depends/Recommends automatically.
if ! $SUDO apt-get install -y "$DEB"; then
  echo "Retrying with dpkg + dependency fix..."
  $SUDO dpkg -i "$DEB" || true
  $SUDO apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 update
  $SUDO apt-get install -f -y
fi
echo "Valley Forever $VERSION installed. Launch: valley-forever  (CLI: valley help)"
