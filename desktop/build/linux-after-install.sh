#!/bin/sh
# Valley Forever (.deb) post-install.
# electron-builder cannot copy files to absolute paths such as /usr/bin at
# build time, so the valley CLI link is created here, at install time,
# when this script runs as root on the user's machine.
set -e

# Electron sandbox helper must be root-owned setuid on Linux, otherwise
# Chromium aborts (SIGTRAP) on Ubuntu 24.04+/26.04.
chown root:root '/opt/Valley Forever/chrome-sandbox' || true
chmod 4755 '/opt/Valley Forever/chrome-sandbox' || true

# AppArmor userns profile for the exact binary (Ubuntu AppArmor restricts
# unprivileged user namespaces; without this the sandbox SIGTRAPs).
if [ -d /etc/apparmor.d ] && [ -f '/opt/Valley Forever/resources/apparmor/valley-forever' ]; then
  cp '/opt/Valley Forever/resources/apparmor/valley-forever' /etc/apparmor.d/valley-forever || true
  if command -v apparmor_parser >/dev/null 2>&1; then
    apparmor_parser -r /etc/apparmor.d/valley-forever || true
  fi
fi

# App launcher command (same behaviour as electron-builder's default).
if command -v update-alternatives >/dev/null 2>&1; then
  update-alternatives --install /usr/bin/valley-forever valley-forever '/opt/Valley Forever/valley-forever' 100 || ln -sf '/opt/Valley Forever/valley-forever' /usr/bin/valley-forever
else
  ln -sf '/opt/Valley Forever/valley-forever' /usr/bin/valley-forever
fi

# valley CLI on PATH. The launcher resolves symlinks, so valley.py is
# found next to the real file inside the installed app.
chmod +x '/opt/Valley Forever/resources/cli/valley' '/opt/Valley Forever/cli/valley' 2>/dev/null || true
ln -sf '/opt/Valley Forever/resources/cli/valley' /usr/bin/valley

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database /usr/share/applications || true
fi
if command -v update-mime-database >/dev/null 2>&1; then
  update-mime-database /usr/share/mime || true
fi

exit 0
