#!/bin/sh
# Valley Forever Ubuntu installer + in-place upgrader (Matt, Dec 20 2026:
# "make it so that I don't have to uninstall").
# One script, auto-detected: fresh install, in-place upgrade over ANY
# existing Valley Forever (deb or AppImage), repair reinstall.
# Never removes/purges first. Settings, API key credential, pet data live
# in ~/.config/Valley Forever (never package-owned) and are backed up
# before an upgrade; on any failure the previous version is reinstalled
# automatically (rollback). Fresh Ubuntu safe: runs apt-get update itself.
# Usage:
#   sh ValleyForever-Ubuntu-Install.sh [path-or-url-to-deb]
#     [--force] [--allow-downgrade] [--no-rollback] [--no-launch] [--yes]
# Exit: 0 ok/already current, 2 refused, 3 failed+rolled back, 4 rollback failed.
set -eu
VERSION="1.4.3.4"
DEB_VERSION="1.4.3~4"
DEB_SHA256="__DEB_SHA256__"
DEB_URL="https://github.com/mattyjacks/Valley/releases/download/v${VERSION}/ValleyForever-${VERSION}-amd64.deb"
SRC=""; FORCE=0; ALLOW_DOWN=0; NO_ROLLBACK=0; NO_LAUNCH=0
for a in "$@"; do case "$a" in
  --force) FORCE=1;; --allow-downgrade) ALLOW_DOWN=1;;
  --no-rollback) NO_ROLLBACK=1;; --no-launch) NO_LAUNCH=1;; --yes) ;;
  --*) echo "Unknown flag: $a" >&2; exit 2;;
  *) SRC="$a";;
esac; done
[ -n "$SRC" ] || SRC="$DEB_URL"

# Resolve the real user even under sudo/pkexec (never back up /root).
REAL_USER="${SUDO_USER:-$(id -un)}"
REAL_HOME="$(getent passwd "$REAL_USER" | cut -d: -f6)"
[ -n "$REAL_HOME" ] || REAL_HOME="$HOME"
CONFIG="${XDG_CONFIG_HOME:-$REAL_HOME/.config}"
USERDATA="$CONFIG/Valley Forever"
STATE="$REAL_HOME/.local/state/valley-forever"
CACHE="$REAL_HOME/.cache/valley-forever/releases"
mkdir -p "$STATE/backups" "$CACHE"
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"
log() { echo "[valley-install] $*"; }
die() { echo "[valley-install] ERROR: $*" >&2; exit "${2:-2}"; }

exec 9>"$STATE/upgrade.lock"
if command -v flock >/dev/null 2>&1; then
  flock -n 9 || die "another Valley install/upgrade is already running"
fi

download() { # url dest
  if command -v curl >/dev/null 2>&1; then curl -fL --retry 2 "$1" -o "$2";
  elif command -v wget >/dev/null 2>&1; then wget -O "$2" "$1";
  else die "need curl or wget to download"; fi
}
sha256_of() { sha256sum "$1" | cut -d' ' -f1; }

# --- acquire + authenticate the new .deb before touching anything ---
TMP=""; cleanup() { [ -n "$TMP" ] && rm -rf "$TMP"; return 0; }; trap cleanup EXIT
case "$SRC" in
  http://*|https://*)
    TMP="$(mktemp -d)"; DEB="$TMP/ValleyForever-${VERSION}-amd64.deb"
    log "Downloading Valley Forever $VERSION..."
    download "$SRC" "$DEB" ;;
  *) DEB="$SRC"; case "$DEB" in /*|./*|../*) ;; *) DEB="./$DEB" ;; esac ;;
esac
[ -f "$DEB" ] || die "deb not found: $DEB"
DEB="$(cd "$(dirname "$DEB")" && pwd)/$(basename "$DEB")"
PKG="$(dpkg-deb -f "$DEB" Package)"; NEW_VER="$(dpkg-deb -f "$DEB" Version)"
ARCH="$(dpkg-deb -f "$DEB" Architecture)"
[ "$PKG" = "valley-forever" ] || die "not a Valley Forever package: $PKG"
[ "$ARCH" = "amd64" ] || die "wrong architecture: $ARCH"
# Checksum: pinned hash injected by the release workflow; local/CI debs
# built from source carry the placeholder and skip the pin (apt/dpkg still
# validate package integrity), downloaded release debs must match.
case "$DEB_SHA256" in
  __*) case "$SRC" in http*) log "note: no pinned checksum in this copy; verifying package metadata only";; esac ;;
  *) [ "$(sha256_of "$DEB")" = "$DEB_SHA256" ] || die "checksum mismatch; nothing was installed" ;;
esac
NEW_DISPLAY="$(echo "$NEW_VER" | tr '~' '.')"
log "Package: valley-forever $NEW_VER (Valley $NEW_DISPLAY)"

# --- detect existing install, any version, any form ---
OLD_VER="$(dpkg-query -W -f='${Version}' valley-forever 2>/dev/null || true)"
OLD_STATUS="$(dpkg-query -W -f='${Status}' valley-forever 2>/dev/null || true)"
case "$OLD_STATUS" in *"install ok installed"*) ;; *) OLD_VER="" ;; esac
APPIMAGE=""
for d in "$REAL_HOME/Applications" "$REAL_HOME/Downloads" "$REAL_HOME/.local/bin" "$REAL_HOME"; do
  for f in "$d"/ValleyForever*.AppImage; do [ -f "$f" ] && APPIMAGE="$f" && break 2; done
done
if [ -n "$OLD_VER" ]; then log "Existing install detected: valley-forever $OLD_VER (upgrading in place, no uninstall)"
elif [ -n "$APPIMAGE" ]; then log "Existing AppImage detected: $APPIMAGE (migrating to deb, settings carry over)"
else log "No existing install: fresh install"; fi

verify() { # expected deb version, display version
  [ "$(dpkg-query -W -f='${Version}' valley-forever 2>/dev/null || true)" = "$1" ] || return 1
  [ -x "/opt/Valley Forever/valley-forever" ] || return 1
  [ "$(stat -c '%U:%a' '/opt/Valley Forever/chrome-sandbox' 2>/dev/null || echo x)" = "root:4755" ] || return 1
  [ -f /etc/apparmor.d/valley-forever ] || return 1
  if [ -f "$USERDATA/settings.json" ]; then
    python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$USERDATA/settings.json" 2>/dev/null || return 1
  fi
  return 0
}

# Idempotent rerun: already current and healthy = no-op success.
if [ -n "$OLD_VER" ] && [ "$FORCE" -eq 0 ] && dpkg --compare-versions "$OLD_VER" eq "$NEW_VER"; then
  if verify "$NEW_VER" "$NEW_DISPLAY"; then
    log "Valley Forever $NEW_DISPLAY already installed and healthy. Nothing to do."
    exit 0
  fi
  log "Same version installed but unhealthy: repair reinstall in place."
fi
if [ -n "$OLD_VER" ] && dpkg --compare-versions "$OLD_VER" gt "$NEW_VER" && [ "$ALLOW_DOWN" -eq 0 ]; then
  die "installed $OLD_VER is newer than $NEW_VER; refusing downgrade (use --allow-downgrade)"
fi

# --- secure rollback target (previous .deb) before mutating ---
PREV_DEB=""
if [ -n "$OLD_VER" ] && [ "$NO_ROLLBACK" -eq 0 ] && ! dpkg --compare-versions "$OLD_VER" eq "$NEW_VER"; then
  OLD_DISPLAY="$(echo "$OLD_VER" | tr '~' '.')"
  PREV_DEB="$CACHE/$OLD_DISPLAY/ValleyForever-${OLD_DISPLAY}-amd64.deb"
  if [ ! -f "$PREV_DEB" ]; then
    mkdir -p "$CACHE/$OLD_DISPLAY"
    log "Fetching previous version $OLD_DISPLAY as rollback safety net..."
    download "https://github.com/mattyjacks/Valley/releases/download/v${OLD_DISPLAY}/ValleyForever-${OLD_DISPLAY}-amd64.deb" "$PREV_DEB" \
      || { rm -f "$PREV_DEB"; PREV_DEB=""; }
  fi
  if [ -n "$PREV_DEB" ] && [ "$(dpkg-deb -f "$PREV_DEB" Version 2>/dev/null || echo x)" != "$OLD_VER" ]; then
    log "WARNING: rollback deb version mismatch; discarding it."; PREV_DEB=""
  fi
  [ -n "$PREV_DEB" ] || die "could not obtain previous version for rollback; rerun with --no-rollback to proceed anyway"
  log "Rollback safety net ready: $PREV_DEB"
fi

# --- stop running Valley gracefully (main + detached backend) ---
WAS_RUNNING=0
if pgrep -f '^/opt/Valley Forever/valley-forever( |$)' >/dev/null 2>&1; then
  WAS_RUNNING=1
  log "Stopping running Valley Forever..."
  timeout 10 "/opt/Valley Forever/valley-forever" --shut-off >/dev/null 2>&1 || true
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    pgrep -f '^/opt/Valley Forever/valley-forever( |$)' >/dev/null 2>&1 || break; sleep 1
  done
  pkill -TERM -f '^/opt/Valley Forever/valley-forever( |$)' 2>/dev/null || true
  sleep 2
  pkill -KILL -f '^/opt/Valley Forever/valley-forever( |$)' 2>/dev/null || true
fi
pkill -TERM -f 'resources/backend/app.py' 2>/dev/null || true
sleep 1

# --- back up settings / credential / pet data subset ---
BACKUP=""
if [ -d "$USERDATA" ]; then
  BACKUP="$STATE/backups/pre-${OLD_VER:-fresh}-to-${NEW_VER}-$(date +%Y%m%d%H%M%S)"
  mkdir -p "$BACKUP"; chmod 700 "$BACKUP" 2>/dev/null || true
  for f in settings.json givegigs-credential.bin givegigs-account.json automation-token.txt admin.json; do
    [ -f "$USERDATA/$f" ] && cp -a "$USERDATA/$f" "$BACKUP/$f"
  done
  [ -f "$USERDATA/updates/update-state.json" ] && cp -a "$USERDATA/updates/update-state.json" "$BACKUP/" || true
  (cd "$BACKUP" && sha256sum -- * > manifest.sha256 2>/dev/null) || true
  log "Settings/API key/pet data backed up: $BACKUP"
fi
CRED_BEFORE=""; [ -f "$USERDATA/givegigs-credential.bin" ] && CRED_BEFORE="$(sha256_of "$USERDATA/givegigs-credential.bin")"

rollback() {
  log "Upgrade failed. Rolling back to $OLD_VER (settings untouched)..."
  pkill -TERM -f '^/opt/Valley Forever/valley-forever( |$)' 2>/dev/null || true
  pkill -TERM -f 'resources/backend/app.py' 2>/dev/null || true
  sleep 1
  if $SUDO apt-get install -y --allow-downgrades -o DPkg::Lock::Timeout=120 "$PREV_DEB" \
     && verify "$OLD_VER" "$(echo "$OLD_VER" | tr '~' '.')"; then
    log "Rolled back to Valley $(echo "$OLD_VER" | tr '~' '.'). Backup: $BACKUP"
    exit 3
  fi
  echo "[valley-install] ROLLBACK FAILED. Previous deb: $PREV_DEB  Backup: $BACKUP" >&2
  exit 4
}

# --- install in place: apt upgrades the package, userData never touched ---
log "Refreshing package lists (fresh Ubuntu safe)..."
$SUDO apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 update \
  || log "apt-get update had trouble; trying install with existing lists."
log "Installing Valley $NEW_DISPLAY in place (no uninstall, settings preserved)..."
APT_FLAGS="-y -o DPkg::Lock::Timeout=120"
# Same-version repair: apt would no-op without --reinstall.
if [ -n "$OLD_VER" ] && dpkg --compare-versions "$OLD_VER" eq "$NEW_VER"; then APT_FLAGS="$APT_FLAGS --reinstall"; fi
[ "$ALLOW_DOWN" -eq 1 ] && APT_FLAGS="$APT_FLAGS --allow-downgrades"
if ! DEBIAN_FRONTEND=noninteractive $SUDO apt-get install $APT_FLAGS "$DEB"; then
  log "apt install failed; repairing package state and retrying once..."
  $SUDO dpkg --configure -a || true
  DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -f -y || true
  if ! DEBIAN_FRONTEND=noninteractive $SUDO apt-get install $APT_FLAGS "$DEB"; then
    [ -n "$PREV_DEB" ] && rollback
    die "install failed and no rollback copy available" 3
  fi
fi

# --- verify, or roll back ---
if ! verify "$NEW_VER" "$NEW_DISPLAY"; then
  log "Post-install verification failed."
  [ -n "$PREV_DEB" ] && rollback
  die "installed but verification failed; no rollback copy available" 3
fi
if [ -n "$CRED_BEFORE" ]; then
  [ "$(sha256_of "$USERDATA/givegigs-credential.bin")" = "$CRED_BEFORE" ] \
    || { log "Credential file changed during upgrade!"; [ -n "$PREV_DEB" ] && rollback; die "credential changed" 3; }
  log "API key credential preserved byte-for-byte."
fi
[ -f "$USERDATA/settings.json" ] && log "Settings preserved: $USERDATA/settings.json"

# Cache this deb as the next upgrade's rollback target; keep last 2.
mkdir -p "$CACHE/$NEW_DISPLAY"
cp -f "$DEB" "$CACHE/$NEW_DISPLAY/ValleyForever-${NEW_DISPLAY}-amd64.deb" 2>/dev/null || true
ls -dt "$CACHE"/*/ 2>/dev/null | tail -n +3 | while read -r d; do rm -rf "$d"; done

# AppImage migration: rename aside, never delete, deb wins.
if [ -n "$APPIMAGE" ] && [ -f "$APPIMAGE" ]; then
  mv -f "$APPIMAGE" "$APPIMAGE.previous" && log "Old AppImage kept as $APPIMAGE.previous"
fi

log "Valley Forever $NEW_DISPLAY installed in place. Launch: valley-forever  (CLI: valley help)"
[ -n "$BACKUP" ] && log "Pre-upgrade backup: $BACKUP"
if [ "$WAS_RUNNING" -eq 1 ] && [ "$NO_LAUNCH" -eq 0 ] && [ -n "${DISPLAY:-}" ]; then
  log "Relaunching Valley Forever..."
  nohup "/opt/Valley Forever/valley-forever" >/dev/null 2>&1 &
fi
exit 0
