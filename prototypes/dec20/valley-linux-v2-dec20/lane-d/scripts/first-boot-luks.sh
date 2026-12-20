#!/bin/sh
# DRY-RUN BY DEFAULT. Prints the plan; executes nothing unless triple-gated.
set -eu
DEVICE="${1:-/dev/REPLACE_ME}"
echo "Plan for LUKS2 on: $DEVICE"
python3 -c "
import sys; sys.path.insert(0,'src')
from valley_persist.luks_plan import luks_plan
import json; print(json.dumps(luks_plan('$DEVICE'),indent=2))"
if [ "${VALLEY_ALLOW_DESTRUCTIVE:-}" != "YES_I_UNDERSTAND" ]; then
  echo "Dry run only. Set VALLEY_ALLOW_DESTRUCTIVE=YES_I_UNDERSTAND + typed confirmation to execute (installer only)."
  exit 0
fi
printf 'Type the exact device path to continue: '; read -r typed
[ "$typed" = "$DEVICE" ] || { echo "Mismatch, aborting."; exit 1; }
echo "Refusing in lane packet: wire execution only in the real installer after converter guards pass."
exit 1
