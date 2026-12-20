#!/usr/bin/env python3
"""Approval-gated self-improvement safety tests. Stdlib only, temp state."""
import os, pathlib, sys, tempfile
tmp = tempfile.mkdtemp(prefix="valley-self-improve-test-")
os.environ["VALLEY_SELF_IMPROVE_DIR"] = str(pathlib.Path(tmp) / "state")
os.environ["VALLEY_TARGET_ROOT"] = str(pathlib.Path(tmp) / "target")
pathlib.Path(os.environ["VALLEY_TARGET_ROOT"]).mkdir(parents=True)
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import self_improve as si
assert si.config()["auto_apply_green"] is False
assert si.config()["require_matt_approval"] is True
p, code = si.propose("Docs note", "test", {"notes.md": "# Hello\n"})
assert code == 201 and p["tier"] == "green", p
out, code = si.run_loop(p["id"])
assert code == 200 and "Matt approval required" in out["next"], out
bad, code = si.approve(p["id"], by="valley")
assert code == 403, bad
bad, code = si.apply(p["id"])
assert code == 403, bad
ok, code = si.approve(p["id"], by="matt")
assert code == 200, ok
ok, code = si.apply(p["id"])
assert code == 200, ok
assert (pathlib.Path(os.environ["VALLEY_TARGET_ROOT"]) / "notes.md").exists()
ok, code = si.rollback(p["id"], by="matt")
assert code == 200, ok
assert not (pathlib.Path(os.environ["VALLEY_TARGET_ROOT"]) / "notes.md").exists()
assert si.verify_audit()["ok"] is True
secret, code = si.propose("Bad", "x", {"x.md": "api_key = '123456789abcdef'"})
assert code == 400, secret
print("self-improvement tests PASS")
