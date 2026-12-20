#!/usr/bin/env bash
# Lane C re-verification: read-only, no network, no installs, no deploy.
set -u
W="$HOME/workspace"; fail=0
run() { echo "== $1"; shift; "$@" >/tmp/lane-c-verify.log 2>&1 && tail -n 3 /tmp/lane-c-verify.log || { cat /tmp/lane-c-verify.log; fail=1; }; }
run "backgrounds v2 (39)" bash -c "cd $W/valley-animated-backgrounds-dec20/v2 && npm test"
run "backgrounds validator (16)" bash -c "cd $W/valley-animated-backgrounds-dec20/v2 && npm run validate"
run "backgrounds lane-b api (12)" node --test "$W/valley-animated-backgrounds-dec20/lane-b/tests/lane-b.test.js"
run "backgrounds lane-c generation (25)" node --test "$W/valley-animated-backgrounds-dec20/lane-c/tests/lane-c.test.mjs"
run "artcraft headless+api (8)" bash -c "cd $W/artcraft-headless-dec20 && node --test tests/headless.test.mjs tests/givegigs-api.test.mjs"
run "artcraft lane (16)" node "$W/artcraft-givegigs-dec20/tests/artcraft-lane.test.mjs"
run "farm lane-a web (29)" bash -c "cd $W/ubuntu-build-farm-dec20/lane-a-web && npm test"
run "farm lane-b games (23)" python3 -m unittest discover -s "$W/ubuntu-build-farm-dec20/lane-b-games/tests"
run "farm lane-c queue (6) + lane-d media (8)" python3 - "$W" <<'PY'
import importlib.util, pathlib, sys
for p in ["ubuntu-build-farm-dec20/lane-c-queue/tests/test_lane_c.py","ubuntu-build-farm-dec20/lane-d-media-ai/tests/test_media_ai.py"]:
    spec=importlib.util.spec_from_file_location("t", pathlib.Path(sys.argv[1])/p)
    m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    fns=[getattr(m,n) for n in dir(m) if n.startswith("test_")]
    for f in fns: f()
    print(p, f"{len(fns)}/{len(fns)} pass")
PY
[ "$fail" = 0 ] && echo "LANE C: ALL PASS (166 tests + validator 16/16)" || echo "LANE C: FAILURES ABOVE"
exit $fail
