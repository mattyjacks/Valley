#!/usr/bin/env python3
"""Valley Forever self-improvement loop v1 (Dec 19, 2026). Stdlib only.

Loop: propose -> sandbox test -> static review -> benchmark -> Matt approval
gate -> signed apply -> verify -> rollback on failure. Nothing risky is ever
silent: yellow/red changes always need Matt; green auto-apply is OFF by
default and only possible after tests + review + benchmark + signature pass.

Swarm: tasks (propose/code/test/review/benchmark) are routed by capability
and privacy class across matt-pc, laptops, phones, and a browser-only
Chromebook worker. Private payloads never leave matt-pc. Secrets are scanned
and rejected before any dispatch or proposal is stored.

State lives beside app.py in self-improve/ (override VALLEY_SELF_IMPROVE_DIR):
config.json, proposals.json, tasks.json, nodes.json, audit.jsonl (hash
chained), snapshots/, sandbox/, signing.key (0600, never leaves the PC).
"""
from __future__ import annotations
import difflib, hashlib, hmac, json, os, re, secrets, shutil, subprocess
import sys, threading, time, uuid
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
ROOT = Path(os.environ.get("VALLEY_SELF_IMPROVE_DIR", APP_DIR / "self-improve"))
TARGET_ROOT = Path(os.environ.get("VALLEY_TARGET_ROOT", APP_DIR))
_lock = threading.Lock()

DEFAULTS = {
    "enabled": True,
    "auto_propose": True,          # heuristic scan may create proposals
    "auto_test": True,             # sandbox tests may run without asking
    "auto_apply_green": False,     # OFF: even green waits for Matt by default
    "require_matt_approval": True, # locked True for yellow/red, see _clamp
    "swarm_distribute": True,
    "max_proposals_open": 25,
    "benchmark_max_regression_pct": 10,
    "privacy": "private-stays-home",
}
# Resource-mode budgets: seconds of sandbox compute per run, max parallel.
MODE_BUDGETS = {
    "heavyweight": {"sandbox_timeout_s": 600, "parallel": 3, "local_code": True},
    "middleweight": {"sandbox_timeout_s": 300, "parallel": 2, "local_code": True},
    "light": {"sandbox_timeout_s": 60, "parallel": 1, "local_code": False},
}
NODE_KINDS = {  # capability matrix; browser worker can never execute code
    "matt-pc":   {"caps": ["propose", "code", "test", "review", "benchmark", "gpu"],
                  "privacy": ["public", "internal", "private"], "executes_code": True},
    "laptop":    {"caps": ["propose", "code", "test", "review", "benchmark"],
                  "privacy": ["public", "internal"], "executes_code": True},
    "phone":     {"caps": ["propose", "review", "benchmark-light"],
                  "privacy": ["public", "internal"], "executes_code": False},
    "chromebook-browser": {"caps": ["propose", "review"],
                  "privacy": ["public"], "executes_code": False},
}
TASK_CAPS = {"propose": "propose", "code": "code", "test": "test",
             "review": "review", "benchmark": "benchmark"}
EDITABLE_EXT = {".py", ".js", ".html", ".css", ".md", ".json", ".txt"}
RED_PATTERNS = [  # any hit forces red tier + Matt gate, never auto
    (r"\bos\.system\b|\bshell\s*=\s*True\b|\beval\s*\(|\bexec\s*\(", "shell/eval execution"),
    (r"shutil\.rmtree|os\.remove|os\.unlink|Path\([^)]*\)\.unlink", "file deletion"),
    (r"urllib|requests\.|socket\.|http\.client", "network access"),
    (r"subprocess", "subprocess"),
    (r"admin|elevat|runas|sudo|chmod|chown", "privilege change"),
    (r"password|api[_-]?key|secret|token|credential", "credential handling"),
    (r"stripe|payment|charge|spend|purchase", "money movement"),
    (r"smtp|sendmail|send_message|publish|post_to", "outbound send/publish"),
]
SECRET_RE = re.compile(
    r"(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|"
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[bap]-[A-Za-z0-9-]{10,}|"
    r"(api[_-]?key|password|secret)\s*[:=]\s*['\"][^'\"]{8,}['\"])", re.I)
ALLOWED_TESTS = ("py_compile", "unittest", "pytest")

def _now(): return int(time.time())
def _id(p): return f"{p}-{uuid.uuid4().hex[:10]}"
def _sha(b: bytes): return hashlib.sha256(b).hexdigest()

def _read(name, default):
    try: return json.loads((ROOT / name).read_text(encoding="utf-8"))
    except Exception: return json.loads(json.dumps(default))

def _write(name, obj):
    ROOT.mkdir(parents=True, exist_ok=True)
    tmp = ROOT / (name + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2), encoding="utf-8")
    tmp.replace(ROOT / name)
    return obj

def config():
    cfg = dict(DEFAULTS); cfg.update(_read("config.json", {}))
    cfg["require_matt_approval"] = True  # locked: yellow/red always Matt
    return cfg

def update_config(body):
    with _lock:
        cfg = config()
        for k in DEFAULTS:
            if k in (body or {}) and k != "require_matt_approval":
                cfg[k] = body[k]
        cfg["max_proposals_open"] = max(1, min(200, int(cfg["max_proposals_open"])))
        cfg["benchmark_max_regression_pct"] = max(0, min(100, float(cfg["benchmark_max_regression_pct"])))
        _write("config.json", cfg)
    audit("config.update", {"auto_apply_green": cfg["auto_apply_green"],
                            "swarm_distribute": cfg["swarm_distribute"]})
    return cfg

def resource_mode():
    try:
        return json.loads((APP_DIR / "resource-modes.json").read_text())["mode"]
    except Exception:
        return os.environ.get("VALLEY_RESOURCE_MODE", "middleweight")

def audit(event, detail):
    ROOT.mkdir(parents=True, exist_ok=True)
    path = ROOT / "audit.jsonl"
    prev = ""
    try:
        lines = path.read_text(encoding="utf-8").strip().splitlines()
        if lines: prev = json.loads(lines[-1])["hash"]
    except Exception: pass
    rec = {"ts": _now(), "event": event, "detail": detail, "prev": prev}
    rec["hash"] = _sha((prev + json.dumps(rec, sort_keys=True)).encode())
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps(rec) + "\n")
    return rec

def verify_audit():
    path = ROOT / "audit.jsonl"; prev = ""; n = 0
    if not path.exists(): return {"ok": True, "entries": 0}
    for line in path.read_text(encoding="utf-8").strip().splitlines():
        if not line: continue
        rec = json.loads(line); n += 1
        expect = _sha((prev + json.dumps({k: rec[k] for k in ("ts", "event", "detail", "prev")},
                                          sort_keys=True)).encode())
        if rec.get("prev") != prev or rec.get("hash") != expect:
            return {"ok": False, "entries": n, "broken_at": n}
        prev = rec["hash"]
    return {"ok": True, "entries": n}

# ---------- signing (HMAC-SHA256, key stays on this PC) ----------
def _signing_key():
    env = os.environ.get("VALLEY_UPDATE_SIGNING_KEY")
    if env: return env.encode()
    ROOT.mkdir(parents=True, exist_ok=True)
    kf = ROOT / "signing.key"
    if not kf.exists():
        kf.write_text(secrets.token_hex(32), encoding="utf-8")
        try: kf.chmod(0o600)
        except Exception: pass
    return kf.read_text(encoding="utf-8").strip().encode()

def sign_manifest(manifest: dict) -> str:
    return hmac.new(_signing_key(),
                    json.dumps(manifest, sort_keys=True).encode(),
                    hashlib.sha256).hexdigest()

def verify_manifest(manifest: dict, signature: str) -> bool:
    return bool(signature) and hmac.compare_digest(sign_manifest(manifest), signature)

# ---------- proposals ----------
def _safe_rel(path: str):
    p = Path(path)
    if p.is_absolute() or ".." in p.parts: return None
    if p.suffix.lower() not in EDITABLE_EXT: return None
    if any(part in {".git", "__pycache__", "self-improve"} for part in p.parts): return None
    return p.as_posix()

def classify(files: dict, title: str) -> tuple:
    """Risk tier. Red: dangerous patterns/security/money/outbound.
    Yellow: code changes. Green: docs/text/config-only small changes."""
    reasons = []
    blob = title + "\n" + "\n".join(files.values())
    for pat, why in RED_PATTERNS:
        # only count patterns introduced by the new content
        if re.search(pat, blob, re.I): reasons.append(why)
    code = [f for f in files if Path(f).suffix in {".py", ".js"}]
    if reasons: return "red", sorted(set(reasons))
    if code: return "yellow", ["code change"]
    return "green", ["docs/text/config only"]

def proposals(): return _read("proposals.json", [])
def _save_proposals(items): return _write("proposals.json", items)

def propose(title, rationale, files, author="valley", privacy="internal",
            test_cmd="py_compile", benchmark_cmd=""):
    cfg = config()
    if not cfg["enabled"]: return {"error": "self-improvement disabled in settings"}, 403
    if privacy not in ("public", "internal", "private"):
        return {"error": "privacy must be public|internal|private"}, 400
    if not title or not files: return {"error": "title and files required"}, 400
    clean = {}
    for path, content in files.items():
        rel = _safe_rel(path)
        if not rel: return {"error": f"path not editable or unsafe: {path}"}, 400
        if not isinstance(content, str) or len(content) > 500_000:
            return {"error": f"content too large or not text: {path}"}, 400
        if SECRET_RE.search(content):
            return {"error": f"secret-looking content rejected in {path}; never store secrets"}, 400
        clean[rel] = content
    if test_cmd not in ALLOWED_TESTS:
        return {"error": f"test_cmd must be one of {ALLOWED_TESTS}"}, 400
    items = proposals()
    open_n = sum(1 for p in items if p["state"] not in ("applied", "rejected", "rolled_back"))
    if open_n >= cfg["max_proposals_open"]:
        return {"error": f"open proposal cap {cfg['max_proposals_open']} reached"}, 429
    tier, reasons = classify(clean, title)
    diffs = {}
    for rel, content in clean.items():
        cur = TARGET_ROOT / rel
        old = cur.read_text(encoding="utf-8", errors="replace") if cur.exists() else ""
        diffs[rel] = "".join(difflib.unified_diff(
            old.splitlines(True), content.splitlines(True),
            fromfile=f"a/{rel}", tofile=f"b/{rel}"))[:20000]
    p = {"id": _id("prop"), "title": title[:200], "rationale": (rationale or "")[:2000],
         "author": author, "privacy": privacy, "tier": tier, "tier_reasons": reasons,
         "files": clean, "diffs": diffs, "test_cmd": test_cmd,
         "benchmark_cmd": benchmark_cmd[:200], "state": "proposed",
         "created": _now(), "history": [{"ts": _now(), "state": "proposed", "by": author}],
         "test": None, "review": None, "benchmark": None,
         "approval": None, "snapshot": None, "signature": None}
    items.append(p); _save_proposals(items)
    audit("proposal.create", {"id": p["id"], "tier": tier, "author": author,
                              "files": list(clean), "privacy": privacy})
    return _public(p), 201

def _public(p):
    out = {k: v for k, v in p.items() if k != "files"}
    out["file_list"] = list(p["files"])
    return out

def _get(pid):
    for p in proposals():
        if p["id"] == pid: return p
    return None

def _transition(p, state, by, note=""):
    p["state"] = state
    p["history"].append({"ts": _now(), "state": state, "by": by, "note": note})
    items = proposals()
    for i, x in enumerate(items):
        if x["id"] == p["id"]: items[i] = p
    _save_proposals(items)
    audit("proposal." + state, {"id": p["id"], "by": by, "note": note[:200]})
    return p

def heuristic_scan():
    """Auto-propose from local signals. Read-only scan, proposals only."""
    if not config()["auto_propose"]:
        return {"error": "auto_propose off"}, 403
    made = []
    for f in sorted(TARGET_ROOT.glob("*.py")):
        text = f.read_text(encoding="utf-8", errors="replace")
        todos = [ln.strip() for ln in text.splitlines() if "TODO" in ln or "FIXME" in ln]
        if todos:
            r, code = propose(f"Address TODOs in {f.name}",
                              "; ".join(todos[:5]),
                              {f"SELF_IMPROVE_NOTES_{f.stem}.md":
                               f"# TODOs in {f.name}\n\n" + "\n".join("- " + t for t in todos) + "\n"},
                              author="heuristic-scan", privacy="internal")
            if code == 201: made.append(r["id"])
    audit("scan.heuristic", {"made": made})
    return {"proposals_created": made}, 200

# ---------- sandbox test / review / benchmark ----------
def _sandbox_env():
    # Scrubbed env: no API keys, tokens, or proxy credentials reach sandbox.
    keep = ("PATH", "SYSTEMROOT", "TEMP", "TMP", "LANG", "PYTHONUTF8")
    env = {k: os.environ[k] for k in keep if k in os.environ}
    env["VALLEY_SANDBOX"] = "1"; env["PYTHONDONTWRITEBYTECODE"] = "1"
    return env

def _make_sandbox(p):
    sb = ROOT / "sandbox" / p["id"]
    if sb.exists(): shutil.rmtree(sb)
    sb.mkdir(parents=True)
    for rel, content in p["files"].items():
        dest = sb / rel; dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content, encoding="utf-8")
    # copy sibling modules so imports resolve, without secrets/config
    for f in TARGET_ROOT.glob("*.py"):
        if f.name not in p["files"]:
            shutil.copy2(f, sb / f.name)
    return sb

def _run(cmd, cwd, timeout):
    t0 = time.time()
    try:
        r = subprocess.run(cmd, cwd=str(cwd), env=_sandbox_env(),
                           capture_output=True, text=True, timeout=timeout)
        return {"exit": r.returncode, "seconds": round(time.time() - t0, 3),
                "stdout": r.stdout[-3000:], "stderr": r.stderr[-3000:]}
    except subprocess.TimeoutExpired:
        return {"exit": -1, "seconds": round(time.time() - t0, 3),
                "stdout": "", "stderr": f"timeout after {timeout}s (resource-mode budget)"}

def sandbox_test(pid, by="valley"):
    p = _get(pid)
    if not p: return {"error": "unknown proposal"}, 404
    mode = resource_mode(); budget = MODE_BUDGETS.get(mode, MODE_BUDGETS["middleweight"])
    if mode == "light" and not budget["local_code"]:
        task, code = dispatch("test", {"proposal_id": pid}, p["privacy"])
        return {"routed_to_swarm": task, "note": "Light mode: no local code exec, test distributed"}, code
    sb = _make_sandbox(p)
    py = sys.executable or "python3"
    if p["test_cmd"] == "py_compile":
        targets = [str(sb / r) for r in p["files"] if r.endswith(".py")]
        cmd = [py, "-m", "py_compile"] + targets if targets else [py, "-c", "print('no python files')"]
    elif p["test_cmd"] == "unittest":
        cmd = [py, "-m", "unittest", "discover", "-s", "tests", "-v"]
        tests_src = TARGET_ROOT / "tests"
        if tests_src.exists(): shutil.copytree(tests_src, sb / "tests", dirs_exist_ok=True)
    else:
        cmd = [py, "-m", "pytest", "-q"]
        tests_src = TARGET_ROOT / "tests"
        if tests_src.exists(): shutil.copytree(tests_src, sb / "tests", dirs_exist_ok=True)
    result = _run(cmd, sb, budget["sandbox_timeout_s"])
    result.update({"cmd": p["test_cmd"], "resource_mode": mode,
                   "passed": result["exit"] == 0, "sandbox": str(sb)})
    p["test"] = result
    _transition(p, "tested" if result["passed"] else "test_failed", by,
                f"{p['test_cmd']} exit {result['exit']}")
    return {"proposal": _public(p), "test": result}, 200

def review(pid, by="valley"):
    p = _get(pid)
    if not p: return {"error": "unknown proposal"}, 404
    findings = []
    for rel, content in p["files"].items():
        if SECRET_RE.search(content): findings.append(f"{rel}: secret-looking content")
        for pat, why in RED_PATTERNS:
            if re.search(pat, content, re.I):
                findings.append(f"{rel}: {why} (red-tier pattern)")
        if len(content.splitlines()) > 2000: findings.append(f"{rel}: very large file")
        if "\u2014" in content: findings.append(f"{rel}: em dash (Matt rule: hyphens only)")
    diff_lines = sum(d.count("\n") for d in p["diffs"].values())
    verdict = "block" if any("secret" in f for f in findings) else \
              ("needs_matt" if p["tier"] in ("yellow", "red") else "pass")
    p["review"] = {"by": by, "ts": _now(), "findings": findings,
                   "diff_lines": diff_lines, "verdict": verdict,
                   "tier": p["tier"], "tier_reasons": p["tier_reasons"]}
    _transition(p, "reviewed" if verdict != "block" else "review_blocked", by, verdict)
    return {"proposal": _public(p), "review": p["review"]}, 200

def benchmark(pid, by="valley"):
    p = _get(pid)
    if not p: return {"error": "unknown proposal"}, 404
    mode = resource_mode(); budget = MODE_BUDGETS.get(mode, MODE_BUDGETS["middleweight"])
    sb = _make_sandbox(p); py = sys.executable or "python3"
    # Allowlisted benchmark: import each changed python module, time it.
    mods = [Path(r).stem for r in p["files"] if r.endswith(".py")]
    script = ("import time,importlib,sys;sys.path.insert(0,'.');t0=time.time();"
              + "".join(f"importlib.import_module({m!r});" for m in mods)
              + "print(round((time.time()-t0)*1000,2))")
    runs = [_run([py, "-c", script], sb, min(120, budget["sandbox_timeout_s"]))
            for _ in range(3)]
    times = []
    for r in runs:
        try: times.append(float(r["stdout"].strip().splitlines()[-1]))
        except Exception: pass
    median = sorted(times)[len(times) // 2] if times else None
    base_file = ROOT / "benchmark-baseline.json"
    baseline = _read("benchmark-baseline.json", {})
    key = ",".join(sorted(mods)) or "docs"
    base = baseline.get(key)
    regression = None
    if base and median is not None and base > 0:
        regression = round((median - base) / base * 100, 1)
    gate = config()["benchmark_max_regression_pct"]
    passed = median is not None and (regression is None or regression <= gate)
    p["benchmark"] = {"by": by, "ts": _now(), "median_import_ms": median,
                      "runs_ms": times, "baseline_ms": base,
                      "regression_pct": regression, "gate_pct": gate,
                      "passed": passed, "resource_mode": mode}
    _transition(p, "benchmarked" if passed else "benchmark_failed", by,
                f"median {median}ms regression {regression}%")
    return {"proposal": _public(p), "benchmark": p["benchmark"]}, 200

def set_baseline(pid):
    p = _get(pid)
    if not p or not p.get("benchmark"): return {"error": "benchmark first"}, 400
    mods = [Path(r).stem for r in p["files"] if r.endswith(".py")]
    key = ",".join(sorted(mods)) or "docs"
    base = _read("benchmark-baseline.json", {})
    base[key] = p["benchmark"]["median_import_ms"]
    _write("benchmark-baseline.json", base)
    return {"baseline": base}, 200

# ---------- approval gate, signed apply, rollback ----------
def approve(pid, by="matt", decision="approve"):
    p = _get(pid)
    if not p: return {"error": "unknown proposal"}, 404
    if by != "matt":
        return {"error": "only Matt can approve; no silent or delegated approval"}, 403
    if decision == "reject":
        p["approval"] = {"by": by, "ts": _now(), "decision": "reject"}
        _transition(p, "rejected", by)
        return {"proposal": _public(p)}, 200
    gates = {"tested": bool(p.get("test") and p["test"]["passed"]),
             "reviewed": bool(p.get("review") and p["review"]["verdict"] != "block"),
             "benchmarked": bool(p.get("benchmark") and p["benchmark"]["passed"])}
    if not all(gates.values()):
        return {"error": "gates not passed yet", "gates": gates,
                "note": "Run sandbox test, review, benchmark before approval."}, 409
    manifest = {"proposal_id": pid, "tier": p["tier"],
                "files": {r: _sha(c.encode()) for r, c in p["files"].items()},
                "approved_by": by, "ts": _now()}
    p["approval"] = {"by": by, "ts": _now(), "decision": "approve", "gates": gates}
    p["manifest"] = manifest
    p["signature"] = sign_manifest(manifest)
    _transition(p, "approved", by, "signed manifest issued")
    return {"proposal": _public(p), "signature": p["signature"][:16] + "..."}, 200

def _snapshot(p):
    snap = ROOT / "snapshots" / p["id"]
    snap.mkdir(parents=True, exist_ok=True)
    meta = {}
    for rel in p["files"]:
        cur = TARGET_ROOT / rel
        if cur.exists():
            dest = snap / rel; dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(cur, dest)
            meta[rel] = {"existed": True, "sha256": _sha(cur.read_bytes())}
        else:
            meta[rel] = {"existed": False}
    (snap / "snapshot.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return str(snap)

def apply(pid, by="valley"):
    p = _get(pid)
    if not p: return {"error": "unknown proposal"}, 404
    cfg = config()
    auto_ok = (cfg["auto_apply_green"] and p["tier"] == "green"
               and p.get("test", {}).get("passed")
               and p.get("review", {}).get("verdict") == "pass"
               and p.get("benchmark", {}).get("passed"))
    if p["state"] != "approved" and not auto_ok:
        return {"error": "not approved by Matt (and green auto-apply is "
                         + ("on but gates/tier do not qualify" if cfg["auto_apply_green"] else "off")
                         + "). No silent changes."}, 403
    if p["state"] == "approved":
        manifest = p.get("manifest") or {}
        current = {r: _sha(c.encode()) for r, c in p["files"].items()}
        if manifest.get("files") != current or not verify_manifest(manifest, p.get("signature", "")):
            return {"error": "signature/manifest mismatch; refusing unsigned or tampered update"}, 403
    p["snapshot"] = _snapshot(p)
    for rel, content in p["files"].items():
        dest = TARGET_ROOT / rel; dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content, encoding="utf-8")
    # verify: compile changed python, rollback automatically on failure
    py = sys.executable or "python3"
    targets = [str(TARGET_ROOT / r) for r in p["files"] if r.endswith(".py")]
    if targets:
        check = _run([py, "-m", "py_compile"] + targets, TARGET_ROOT, 120)
        if check["exit"] != 0:
            rb, _ = rollback(pid, by="auto-verify")
            return {"error": "post-apply verify failed, rolled back",
                    "verify": check, "rollback": rb}, 500
    _transition(p, "applied", by, "snapshot " + str(p["snapshot"]))
    return {"proposal": _public(p), "applied_files": list(p["files"]),
            "snapshot": p["snapshot"], "rollback": f"POST /api/self-improve/rollback {pid}"}, 200

def rollback(pid, by="matt"):
    p = _get(pid)
    if not p: return {"error": "unknown proposal"}, 404
    snap = ROOT / "snapshots" / pid
    meta_file = snap / "snapshot.json"
    if not meta_file.exists(): return {"error": "no snapshot for this proposal"}, 404
    meta = json.loads(meta_file.read_text(encoding="utf-8"))
    restored = []
    for rel, info in meta.items():
        dest = TARGET_ROOT / rel
        if info["existed"]:
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(snap / rel, dest)
        elif dest.exists():
            dest.unlink()
        restored.append(rel)
    _transition(p, "rolled_back", by, "restored " + ",".join(restored))
    return {"proposal": _public(p), "restored": restored}, 200

def run_loop(pid, by="valley"):
    """Test -> review -> benchmark in one call. Stops at Matt gate."""
    out = {}
    for name, fn in (("test", sandbox_test), ("review", review), ("benchmark", benchmark)):
        result, code = fn(pid, by=by)
        out[name] = result.get(name) or result
        if code != 200 or (name == "test" and not result["test"]["passed"]) \
           or (name == "benchmark" and not result["benchmark"]["passed"]):
            out["stopped_at"] = name
            return out, 200
    p = _get(pid)
    out["next"] = ("Matt approval required: POST /api/self-improve/approve "
                   f'{{"id":"{pid}","by":"matt"}} then apply. Tier {p["tier"]}.')
    out["proposal"] = _public(p)
    return out, 200

# ---------- swarm distribution ----------
def nodes(): return _read("nodes.json", [])
def tasks(): return _read("tasks.json", [])

def register_node(node_id, kind, name="", load=0.0, battery=None):
    if kind not in NODE_KINDS:
        return {"error": f"kind must be one of {list(NODE_KINDS)}"}, 400
    items = [n for n in nodes() if n["id"] != node_id]
    node = {"id": node_id, "kind": kind, "name": name or node_id,
            "caps": NODE_KINDS[kind]["caps"], "privacy": NODE_KINDS[kind]["privacy"],
            "executes_code": NODE_KINDS[kind]["executes_code"],
            "load": float(load), "battery": battery, "last_seen": _now()}
    items.append(node); _write("nodes.json", items)
    audit("node.register", {"id": node_id, "kind": kind})
    return {"node": node}, 200

def heartbeat(node_id, load=None, battery=None):
    items = nodes()
    for n in items:
        if n["id"] == node_id:
            n["last_seen"] = _now()
            if load is not None: n["load"] = float(load)
            if battery is not None: n["battery"] = battery
            _write("nodes.json", items)
            mine = [t for t in tasks() if t.get("assigned") == node_id
                    and t["state"] in ("assigned", "running")]
            return {"node": n, "tasks_for_you": mine}, 200
    return {"error": "unknown node; register first"}, 404

def _eligible(kind_task, privacy):
    cap = TASK_CAPS[kind_task]
    fresh = [n for n in nodes() if _now() - n["last_seen"] < 900]
    ok = [n for n in fresh if cap in n["caps"] and privacy in n["privacy"]]
    if privacy == "private":
        ok = [n for n in ok if n["kind"] == "matt-pc"]
    # prefer least loaded, then matt-pc for code/test, light nodes for review
    return sorted(ok, key=lambda n: (n["load"], 0 if n["kind"] == "matt-pc" else 1))

def dispatch(kind, payload, privacy="internal"):
    if kind not in TASK_CAPS: return {"error": f"kind must be one of {list(TASK_CAPS)}"}, 400
    if SECRET_RE.search(json.dumps(payload)):
        return {"error": "secret-looking payload rejected; secrets never enter swarm"}, 400
    if not config()["swarm_distribute"] and privacy != "private":
        return {"error": "swarm distribution off in settings"}, 403
    eligible = _eligible(kind, privacy)
    task = {"id": _id("task"), "kind": kind, "payload": payload, "privacy": privacy,
            "state": "assigned" if eligible else "queued",
            "assigned": eligible[0]["id"] if eligible else None,
            "created": _now(), "result": None,
            "note": "" if eligible else "no eligible fresh node; queued until a capable node heartbeats"}
    items = tasks(); items.append(task); _write("tasks.json", items)
    audit("task.dispatch", {"id": task["id"], "kind": kind, "privacy": privacy,
                            "assigned": task["assigned"]})
    return {"task": task}, 201

def complete_task(task_id, node_id, result):
    items = tasks()
    for t in items:
        if t["id"] == task_id:
            if t.get("assigned") not in (None, node_id):
                return {"error": "task assigned to another node"}, 403
            if SECRET_RE.search(json.dumps(result)):
                return {"error": "secret-looking result rejected"}, 400
            t["state"] = "done"; t["result"] = result; t["completed_by"] = node_id
            t["completed"] = _now()
            _write("tasks.json", items)
            audit("task.complete", {"id": task_id, "node": node_id})
            return {"task": t}, 200
    return {"error": "unknown task"}, 404

def status():
    cfg = config(); mode = resource_mode()
    items = proposals()
    by_state = {}
    for p in items: by_state[p["state"]] = by_state.get(p["state"], 0) + 1
    return {
        "enabled": cfg["enabled"], "config": cfg, "resource_mode": mode,
        "budget": MODE_BUDGETS.get(mode), "proposals_by_state": by_state,
        "awaiting_matt": [_public(p) for p in items
                          if p["state"] in ("benchmarked", "reviewed", "tested")],
        "nodes": nodes(), "node_kinds": NODE_KINDS,
        "tasks_open": [t for t in tasks() if t["state"] in ("queued", "assigned", "running")],
        "audit": verify_audit(),
        "gates": "yellow/red always Matt; green auto-apply "
                 + ("ON" if cfg["auto_apply_green"] else "OFF (default)"),
        "privacy": "private stays on matt-pc; internal trusted nodes only; "
                   "chromebook-browser public propose/review only, never executes code",
        "signing": "HMAC-SHA256 manifest, key file 0600 on this PC, verify before apply",
    }

PAGE = """<!doctype html><html lang=en><head><meta charset=utf-8>
<title>Valley Forever Self-Improvement</title>
<meta name=viewport content="width=device-width,initial-scale=1">
<style>body{background:#0b0e1a;color:#fff;font-family:system-ui;margin:0;padding:24px}
.card{background:#141a33;border:1px solid #2a3566;border-radius:16px;padding:16px;margin:12px 0}
button{background:#ff2e88;color:#fff;border:0;border-radius:999px;padding:9px 16px;cursor:pointer;margin:2px}
input,textarea,select{background:#0b0e1a;color:#fff;border:1px solid #2a3566;border-radius:10px;padding:9px;width:100%;box-sizing:border-box}
a{color:#37e0ff}pre{white-space:pre-wrap}.tier-red{color:#ff5c5c}.tier-yellow{color:#ffd166}.tier-green{color:#5cff9d}</style></head><body>
<h1>VALLEY SELF-IMPROVEMENT</h1>
<p>Propose, sandbox test, review, benchmark, Matt approval, signed apply, rollback.
No silent risky changes. <a href="/">Back</a> <a href="/settings">Settings</a></p>
<div class=card><h2>Status</h2><pre id=status>loading</pre>
<button onclick="load()">Refresh</button>
<button onclick="scan()">Heuristic scan (propose only)</button></div>
<div class=card><h2>New proposal</h2>
<input id=title placeholder="Title"><textarea id=why rows=2 placeholder="Rationale"></textarea>
<input id=path placeholder="File path, e.g. notes.md">
<textarea id=content rows=8 placeholder="Full new file content"></textarea>
<button onclick="propose()">Propose</button><pre id=out></pre></div>
<div class=card><h2>Proposals</h2><div id=list></div></div>
<script>
async function api(p,b){let r=await fetch(p,{method:b?'POST':'GET',headers:{'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});return r.json()}
async function load(){let s=await api('/api/self-improve');status.textContent=JSON.stringify(s,null,2);
let ps=await api('/api/self-improve/proposals');
list.innerHTML=ps.proposals.map(p=>'<div class=card><b>'+p.title+'</b> '+
'<span class=tier-'+p.tier+'>'+p.tier+'</span> '+p.state+'<br>'+p.id+' files: '+p.file_list.join(', ')+
'<br><button onclick="act(\\'loop\\',\\''+p.id+'\\')">Test+Review+Benchmark</button>'+
'<button onclick="act(\\'approve\\',\\''+p.id+'\\')">Approve as Matt</button>'+
'<button onclick="act(\\'apply\\',\\''+p.id+'\\')">Apply signed</button>'+
'<button onclick="act(\\'rollback\\',\\''+p.id+'\\')">Rollback</button>'+
'<button onclick="act(\\'reject\\',\\''+p.id+'\\')">Reject</button>'+
'<pre>'+Object.values(p.diffs).join('\\n').slice(0,3000)+'</pre></div>').join('')||'none yet'}
async function act(a,id){let body={id:id};if(a==='approve'||a==='reject')body.by='matt';
if(a==='reject'){a='approve';body.decision='reject'}
out.textContent=JSON.stringify(await api('/api/self-improve/'+a,body),null,2);load()}
async function scan(){out.textContent=JSON.stringify(await api('/api/self-improve/scan',{}),null,2);load()}
async function propose(){let files={};files[path.value]=content.value;
out.textContent=JSON.stringify(await api('/api/self-improve/propose',
{title:title.value,rationale:why.value,files:files}),null,2);load()}
load();
</script></body></html>"""
