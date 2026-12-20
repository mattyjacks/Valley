#!/bin/sh
# Valley Forever (.deb) post-remove: drop the valley CLI symlink that
# linux-after-install.sh created, only if it still points at our app.
set -e
case "$1" in
  remove|purge)
    if [ -L /usr/bin/valley ]; then
      case "$(readlink /usr/bin/valley)" in
        "/opt/Valley Forever/"*) rm -f /usr/bin/valley ;;
      esac
    fi
    ;;
esac
# Remove our AppArmor profile on package removal (not on upgrade: dpkg
# passes 'upgrade' as $1 to prerm/postrm in some flows; only remove on
# remove/purge).
case "$1" in
  remove|purge)
    if command -v update-alternatives >/dev/null 2>&1; then
      update-alternatives --remove valley-forever '/opt/Valley Forever/valley-forever' || true
    fi
    if [ -L /usr/bin/valley-forever ]; then
      case "$(readlink /usr/bin/valley-forever)" in "/opt/Valley Forever/"*) rm -f /usr/bin/valley-forever ;; esac
    fi
    if [ -f /etc/apparmor.d/valley-forever ]; then
      if command -v apparmor_parser >/dev/null 2>&1; then
        apparmor_parser -R /etc/apparmor.d/valley-forever || true
      fi
      rm -f /etc/apparmor.d/valley-forever
    fi
    ;;
esac
exit 0
