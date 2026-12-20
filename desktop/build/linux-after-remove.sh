#!/bin/sh
# Valley Forever (.deb) post-remove: drop the valley CLI symlink that
# linux-after-install.sh created, only if it still points at our app.
set -e
if [ -L /usr/bin/valley ]; then
  case "$(readlink /usr/bin/valley)" in
    "/opt/Valley Forever/"*) rm -f /usr/bin/valley ;;
  esac
fi
exit 0
