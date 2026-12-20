#!/bin/sh
# Install Valley Forever CLI on Ubuntu (per-user, no sudo).
set -e
dest="$HOME/.local/share/valley-forever/cli"
mkdir -p "$dest" "$HOME/.local/bin"
cp "$(dirname "$0")/valley.py" "$(dirname "$0")/valley_tui.py" "$(dirname "$0")/valley" "$dest/"
chmod +x "$dest/valley" "$dest/valley.py" "$dest/valley_tui.py"
ln -sf "$dest/valley" "$HOME/.local/bin/valley"
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *)
  echo 'Add to PATH: export PATH="$HOME/.local/bin:$PATH"';; esac
"$HOME/.local/bin/valley" version
echo "Try: valley | valley resume | valley providers | valley doctor"
