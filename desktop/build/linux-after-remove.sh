#!/bin/sh
# Valley Forever (.deb) post-remove: drop the valley CLI symlink that
# linux-after-install.sh created, only if it still points at our app.
set -e
if [ -L /usr/bin/valley ]; then
  case "$(readlink /usr/bin/valley)" in
    "/opt/Valley Forever/"*) rm -f /usr/bin/valley ;;
  esac
fi
# Remove our AppArmor profile on package removal (not on upgrade: dpkg
# passes 'upgrade' as $1 to prerm/postrm in some flows; only remove on
# remove/purge).
case "$1" in
  remove|purge)
    if [ -f /etc/apparmor.d/valley-forever ]; then
      if command -v apparmor_parser >/dev/null 2>&1; then
        apparmor_parser -R /etc/apparmor.d/valley-forever || true
      fi
      rm -f /etc/apparmor.d/valley-forever
    fi
    ;;
esac
exit 0
