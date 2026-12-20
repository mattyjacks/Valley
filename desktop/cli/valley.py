#!/usr/bin/env python3
"""Valley Forever CLI - Windows + Ubuntu, stdlib only.

Commands: help version status start stop restart open chat voice
quicktalk settings auth mode doctor update release
Interactive TUI: valley / valley chat / valley resume
Slash commands, @files, tool cards, diff approvals, sessions,
provider/model/agent/theme pickers, LSP diagnostics, share exports.
Backend: local Valley Forever app http://127.0.0.1:8765 (VALLEY_URL).
GiveGigs key: validated, stored in OS secure storage (Windows DPAPI /
Ubuntu libsecret via secret-tool, 0600 file fallback), never printed.
"""
import argparse, base64, getpass, hashlib, json, os, platform, shutil
import subprocess, sys, time, urllib.error, urllib.request, webbrowser
from pathlib import Path

VERSION = "1.4.3.4"
BASE = os.environ.get("VALLEY_URL", "http://127.0.0.1:8765").rstrip("/")
GIVEGIGS = "https://givegigs.com"
LOGIN_URL = GIVEGIGS + "/user/dashboard?tab=api-keys"
REPO = "mattyjacks/Valley"
JSON_OUT = False

def out(obj, human=None):
    if JSON_OUT or human is None:
        print(json.dumps(obj, indent=2, default=str))
    else:
        print(human)

def http(method, url, body=None, headers=None, timeout=30, raw=False):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("User-Agent", "ValleyForever-CLI/" + VERSION)
    if data: req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items(): req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            b = r.read()
            return r.status, (b if raw else json.loads(b or b"{}"))
    except urllib.error.HTTPError as e:
        b = e.read()
        if raw: return e.code, b
        try: return e.code, json.loads(b or b"{}")
        except Exception: return e.code, {"error": b.decode(errors="replace")[:500]}

def api(method, path, body=None, timeout=30, raw=False):
    try:
        return http(method, BASE + path, body, timeout=timeout, raw=raw)
    except Exception as e:
        raise SystemExit(f"Valley Forever backend not reachable at {BASE} ({e}). "
                         "Run: valley start")

# ---------- secure key storage ----------
def config_dir():
    if os.name == "nt":
        d = Path(os.environ.get("APPDATA", Path.home())) / "ValleyForever"
    else:
        d = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "valley-forever"
    d.mkdir(parents=True, exist_ok=True)
    return d

def _dpapi(data: bytes, protect: bool) -> bytes:
    import ctypes, ctypes.wintypes as w
    class Blob(ctypes.Structure):
        _fields_ = [("cbData", w.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]
    buf = ctypes.create_string_buffer(data, len(data))
    inp = Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    outb = Blob()
    fn = ctypes.windll.crypt32.CryptProtectData if protect else ctypes.windll.crypt32.CryptUnprotectData
    if not fn(ctypes.byref(inp), None, None, None, None, 0, ctypes.byref(outb)):
        raise OSError("DPAPI failed")
    try:
        return ctypes.string_at(outb.pbData, outb.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(outb.pbData)

def store_key(key, meta):
    d = config_dir()
    if os.name == "nt":
        (d / "givegigs-key.dpapi").write_bytes(_dpapi(key.encode(), True))
        how = "Windows DPAPI"
    elif shutil.which("secret-tool"):
        r = subprocess.run(["secret-tool", "store", "--label=Valley Forever GiveGigs",
                            "service", "valley-forever", "account", "givegigs"],
                           input=key.encode(), capture_output=True)
        if r.returncode != 0: raise SystemExit("secret-tool store failed")
        how = "Ubuntu libsecret (secret-tool)"
    else:
        p = d / "givegigs-key.txt"; p.write_text(key); os.chmod(p, 0o600)
        how = "0600 file (install libsecret-tools for keychain storage)"
    meta = dict(meta, storage=how, saved_at=int(time.time()))
    (d / "givegigs-meta.json").write_text(json.dumps(meta, indent=2))
    return how

def load_key():
    d = config_dir()
    if os.name == "nt" and (d / "givegigs-key.dpapi").exists():
        return _dpapi((d / "givegigs-key.dpapi").read_bytes(), False).decode()
    if os.name != "nt" and shutil.which("secret-tool"):
        r = subprocess.run(["secret-tool", "lookup", "service", "valley-forever",
                            "account", "givegigs"], capture_output=True, text=True)
        if r.returncode == 0 and r.stdout.strip(): return r.stdout.strip()
    p = d / "givegigs-key.txt"
    return p.read_text().strip() if p.exists() else None

def auth_meta():
    p = config_dir() / "givegigs-meta.json"
    return json.loads(p.read_text()) if p.exists() else {}

def validate_key(key):
    if not key or len(key) < 12:
        raise SystemExit("That does not look like a GiveGigs API key.")
    code, obj = http("GET", GIVEGIGS + "/api/ai/me",
                     headers={"Authorization": "Bearer " + key})
    if code != 200:
        raise SystemExit(f"GiveGigs rejected that key (HTTP {code}): "
                         f"{obj.get('error', obj)}")
    return obj

# ---------- app control ----------
def app_candidates():
    if os.name == "nt":
        la = Path(os.environ.get("LOCALAPPDATA", ""))
        return [la / "Programs/Valley Forever/Valley Forever.exe",
                Path(r"C:\AI\valley-forever-release\ValleyForever-Portable-1.2.0.exe")]
    return [Path(shutil.which("valley-forever") or "/usr/bin/valley-forever"),
            Path.home() / ".local/bin/valley-forever",
            Path.home() / "ValleyForever.AppImage"]

def backend_up():
    try:
        code, _ = http("GET", BASE + "/api/health", timeout=3)
        return code == 200
    except Exception:
        return False

def cmd_start(_a):
    if backend_up():
        return out({"running": True}, "Valley Forever is already running: " + BASE)
    if os.name == "nt":
        r = subprocess.run(["schtasks", "/Run", "/TN", "Valley Forever"],
                           capture_output=True, text=True)
        if r.returncode != 0:
            exe = next((p for p in app_candidates() if p.exists()), None)
            if not exe: raise SystemExit("Valley Forever not installed. Run: valley update --download")
            subprocess.Popen([str(exe)], close_fds=True)
    else:
        exe = next((p for p in app_candidates() if p.exists()), None)
        if not exe: raise SystemExit("Valley Forever not installed. Run: valley update --download")
        subprocess.Popen([str(exe)], start_new_session=True,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(30):
        if backend_up(): break
        time.sleep(1)
    ok = backend_up()
    out({"running": ok, "url": BASE},
        ("Valley Forever running: " + BASE) if ok else "Started, backend still warming up: " + BASE)

def cmd_stop(_a):
    if os.name == "nt":
        subprocess.run(["schtasks", "/End", "/TN", "Valley Forever"], capture_output=True)
        r = subprocess.run(["taskkill", "/IM", "Valley Forever.exe", "/T", "/F"],
                           capture_output=True, text=True)
        stopped = "SUCCESS" in r.stdout
    else:
        r = subprocess.run(["pkill", "-f", "valley-forever|ValleyForever"],
                           capture_output=True)
        stopped = r.returncode == 0
    time.sleep(1)
    out({"stopped": stopped, "backend_up": backend_up()},
        "Valley Forever shut off." if stopped else "Valley Forever was not running.")

def cmd_open(a):
    page = {"home": "/", "settings": "/settings", "poses": "/poses",
            "quicktalk": "/email-video", "grid": "/grid"}.get(a.page, "/")
    webbrowser.open(BASE + page)
    out({"opened": BASE + page}, "Opened " + BASE + page)

# ---------- commands ----------
def cmd_status(_a):
    if not backend_up():
        return out({"running": False, "url": BASE, "version": VERSION},
                   "Valley Forever backend is not running. Run: valley start")
    _, health = api("GET", "/api/health")
    _, status = api("GET", "/api/status")
    out({"running": True, "version": VERSION, "health": health, "status": status},
        f"Valley Forever v{VERSION} running at {BASE}\n"
        f"Brain: {status.get('state', {}).get('brain')}  "
        f"Mode: {(status.get('resource_mode') or {}).get('mode')}  "
        f"Ollama reachable: {health.get('ollama_reachable')}")

def chat_once(msg):
    _, obj = api("POST", "/api/chat", {"message": msg}, timeout=600)
    return obj.get("reply") or obj.get("text") or obj.get("error") or json.dumps(obj, indent=2)

def cmd_chat(a):
    if a.message and not getattr(a, "tui", False):
        reply = chat_once(" ".join(a.message))
        return out({"reply": reply}, reply)
    return cmd_tui(a)

def cmd_tui(a):
    import valley_tui
    return valley_tui.run_cli(
        backend_url=BASE, cwd=getattr(a, "cwd", None),
        session_id=getattr(a, "session", None),
        resume=getattr(a, "resume", False),
        provider=getattr(a, "provider", None), model=getattr(a, "model", None),
        agent=getattr(a, "agent", None), theme=getattr(a, "theme", None),
        plain=getattr(a, "plain", False),
        prompt=" ".join(getattr(a, "message", []) or []))

def cmd_sessions(a):
    import valley_tui
    rows = valley_tui.SessionStore().list(a.limit)
    data = [{"id": s.id, "title": s.title, "cwd": s.cwd, "provider": s.provider,
             "model": s.model, "agent": s.agent, "messages": len(s.messages),
             "updated_at": s.updated_at} for s in rows]
    human = "\n".join(f"{s.id}  {s.title}  ({len(s.messages)} messages, {s.provider}/{s.model})"
                      for s in rows) or "No saved Valley sessions yet."
    out({"sessions": data}, human)

def cmd_share(a):
    import valley_tui
    store = valley_tui.SessionStore()
    session = store.load(a.session) if a.session else store.latest()
    if not session:
        raise SystemExit("No Valley session to share yet. Run: valley")
    path = valley_tui.share_session(session, a.format)
    out({"session": session.id, "path": str(path), "url": path.as_uri(),
         "uploaded": False, "redacted": True},
        f"Share export ready: {path}\n{path.as_uri()}\nRedacted locally. Nothing was uploaded.")

def cmd_catalog(a):
    import valley_tui
    cfg = valley_tui.load_cli_config()
    if a.kind == "providers":
        data = {k: {"label": v["label"], "note": v["note"],
                    "models": valley_tui.provider_models(k, cfg, BASE)}
                for k, v in valley_tui.PROVIDERS.items()}
        human = "\n".join(f"{k}: {v['label']} - {', '.join(v['models'])}"
                          for k, v in data.items())
    elif a.kind == "models":
        provider = a.provider or cfg["provider"]
        models = valley_tui.provider_models(provider, cfg, BASE)
        data = {"provider": provider, "models": models, "current": cfg["model"]}
        human = f"{provider}: " + ", ".join(models)
    elif a.kind == "agents":
        data = valley_tui.AGENTS
        human = "\n".join(f"{k}: {v['label']} - {v['role']}" for k, v in data.items())
    else:
        data = {k: v["label"] for k, v in valley_tui.THEMES.items()}
        human = "\n".join(f"{k}: {v}" for k, v in data.items())
    out(data, human)

def poll(path, done=("done", "complete", "completed"), timeout=900):
    t0 = time.time()
    while time.time() - t0 < timeout:
        _, obj = api("GET", path)
        st = str(obj.get("status", "")).lower()
        if st in done or obj.get("file") or obj.get("wav") or obj.get("mp4"):
            return obj
        if st in ("error", "failed"):
            raise SystemExit("Job failed: " + json.dumps(obj)[:500])
        time.sleep(3)
    raise SystemExit("Timed out waiting for job " + path)

def cmd_voice(a):
    text = " ".join(a.text)
    code, obj = api("POST", "/api/voice", {"text": text})
    jid = obj.get("job_id") or obj.get("id")
    if not a.wait and not a.out:
        return out(obj, f"Voice job queued: {jid} (poll: valley voice --job {jid})")
    job = poll(f"/api/voice/{jid}")
    if a.out:
        code, b = api("GET", f"/api/voice-file/{jid}", raw=True)
        if code != 200: raise SystemExit(f"Voice file download failed HTTP {code}")
        Path(a.out).write_bytes(b)
        job = dict(job, saved=a.out, bytes=len(b))
    out(job, f"Voice ready: {a.out or job.get('wav') or jid}")

def cmd_quicktalk(a):
    if a.status:
        _, obj = api("GET", "/api/email-video")
        return out(obj)
    body = {"name": a.name, "text": " ".join(a.text), "topic": a.topic or "",
            "context": a.context or ""}
    code, obj = api("POST", "/api/email-video", body, timeout=60)
    jid = obj.get("job_id") or obj.get("id")
    if not jid:
        return out(obj)
    job = poll(f"/api/email-video/job/{jid}")
    if a.out:
        code, b = api("GET", f"/api/email-video/file/{jid}", raw=True)
        if code != 200: raise SystemExit(f"QuickTalk download failed HTTP {code}")
        Path(a.out).write_bytes(b)
        job = dict(job, saved=a.out, bytes=len(b))
    out(job, f"QuickTalk square video ready: {a.out or jid} "
             f"({job.get('bytes', '?')} bytes, end card ai@givegigs.com + GiveGigs.com)")

def cmd_settings(a):
    if a.open:
        return cmd_open(argparse.Namespace(page="settings"))
    if a.set:
        body = {}
        for kv in a.set:
            k, _, v = kv.partition("=")
            try: v = json.loads(v)
            except Exception: pass
            cur = body
            parts = k.split(".")
            for p in parts[:-1]: cur = cur.setdefault(p, {})
            cur[parts[-1]] = v
        _, obj = api("POST", "/api/settings", body)
        return out(obj, "Settings updated.")
    _, obj = api("GET", "/api/settings")
    out(obj)

def cmd_auth(a):
    if a.action == "status":
        meta = auth_meta()
        return out({"connected": bool(load_key()), **meta},
                   ("GiveGigs connected" + (f" as {meta.get('identity')}" if meta.get("identity") else "")
                    + f" ({meta.get('storage', 'secure storage')})") if load_key()
                   else "GiveGigs not connected. Run: valley auth login")
    if a.action == "logout":
        d = config_dir()
        for f in ("givegigs-key.dpapi", "givegigs-key.txt", "givegigs-meta.json"):
            (d / f).unlink(missing_ok=True)
        if os.name != "nt" and shutil.which("secret-tool"):
            subprocess.run(["secret-tool", "clear", "service", "valley-forever",
                            "account", "givegigs"], capture_output=True)
        return out({"connected": False}, "GiveGigs key removed from this computer.")
    if a.action == "login":
        print("Opening GiveGigs dashboard API keys: " + LOGIN_URL)
        print("Log in, create/copy your API key, then paste it here (hidden).")
        webbrowser.open(LOGIN_URL)
    key = getpass.getpass("GiveGigs API key (hidden): ").strip()
    info = validate_key(key)
    ident = (info.get("agent") or info.get("name") or info.get("email")
             or info.get("id") or "GiveGigs account")
    how = store_key(key, {"identity": str(ident)})
    out({"connected": True, "identity": str(ident), "storage": how},
        f"GiveGigs connected as {ident}. Key stored in {how}, never shown.")

def cmd_givegigs(a):
    """Full GiveGigs parity: valley givegigs [mail|jobs|workers|tasks|balance|me|features|METHOD /api/path]"""
    import urllib.request, urllib.error
    shortcuts={"me":("GET","/api/ai/me"),"mail":("GET","/api/agent-mail/list?limit=25&offset=0"),
      "jobs":("GET","/api/jobs"),"workers":("GET","/api/ai/workers?limit=20"),
      "tasks":("GET","/api/ai/tasks"),"balance":("GET","/api/ai/micromoney/balance"),
      "quota":("GET","/api/ai/quota"),"tools":("GET","/api/ai/tools")}
    if a.args and a.args[0]=="features":
        return out({"features":list(shortcuts),"note":"305 catalogued operations in the GiveGigs Hub (Ctrl+G). Any catalogued METHOD /api/path works here."},
                   "Shortcuts: "+", ".join(shortcuts)+"\nAll 305 operations: valley givegigs GET /api/... (writes ask first)")
    if a.args and a.args[0] in shortcuts: method,path=shortcuts[a.args[0]]
    elif len(a.args)>=2 and a.args[0].upper() in ("GET","POST","PUT","PATCH","DELETE"):
        method,path=a.args[0].upper(),a.args[1]
    else: method,path=shortcuts["me"]
    if not path.startswith("/api/"): raise SystemExit("Only GiveGigs /api/ paths.")
    body=None
    if len(a.args)>=3:
        try: body=json.loads(a.args[2])
        except Exception: raise SystemExit("Body must be JSON.")
    if method!="GET" and not a.yes:
        print(f"{method} {path}"+(f" body={body}" if body else ""))
        if input("Confirm this GiveGigs write? [y/N] ").strip().lower()!="y":
            return out({"cancelled":True},"Cancelled.")
    key=load_key(); headers={"User-Agent":"ValleyForever-CLI/"+VERSION,"Accept":"application/json"}
    if key: headers["Authorization"]="Bearer "+key
    data=json.dumps(body).encode() if body is not None else None
    if data: headers["Content-Type"]="application/json"
    req=urllib.request.Request("https://givegigs.com"+path,data=data,headers=headers,method=method)
    try:
        with urllib.request.urlopen(req,timeout=30) as r: obj=json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        obj={"status":e.code,"error":e.read().decode(errors="replace")[:2000]}
    out(obj)


def cmd_mode(a):
    if not a.mode:
        _, obj = api("GET", "/api/resource-mode")
        return out(obj, "Resource mode: " + str(obj.get("mode") or obj))
    m = {"heavy": "heavyweight", "middle": "middleweight", "light": "light"}.get(a.mode, a.mode)
    _, obj = api("POST", "/api/resource-mode", {"mode": m})
    out(obj, f"Resource mode set to {m}.")

def cmd_doctor(_a):
    checks = []
    def chk(name, ok, detail=""):
        checks.append({"check": name, "ok": bool(ok), "detail": str(detail)})
    chk("python", sys.version_info >= (3, 9), platform.python_version())
    chk("platform", True, platform.platform())
    chk("backend", backend_up(), BASE)
    chk("app installed", any(p.exists() for p in app_candidates()),
        next((str(p) for p in app_candidates() if p.exists()), "not found"))
    chk("givegigs key stored", bool(load_key()), auth_meta().get("storage", "run valley auth login"))
    if load_key():
        try:
            info = validate_key(load_key()); chk("givegigs key valid", True, info.get("agent") or info.get("name") or "ok")
        except SystemExit as e:
            chk("givegigs key valid", False, e)
    try:
        import valley_tui
        chk("interactive TUI", True, "slash commands, @files, sessions, pickers, diff approvals")
        lsp = valley_tui.lsp_status()
        chk("LSP servers (optional)", True,
            ", ".join(x["server"] for x in lsp if x["installed"]) or "none installed; /lsp explains options")
        chk("session store", True, str(valley_tui.SessionStore().dir))
    except Exception as e:
        chk("interactive TUI", False, e)
    chk("disk free GB", shutil.disk_usage(Path.home()).free > 2e9,
        round(shutil.disk_usage(Path.home()).free / 1e9, 1))
    if backend_up():
        _, h = api("GET", "/api/health")
        chk("ollama/models", h.get("ollama_reachable"), h.get("ollama_error") or h.get("models"))
    ok = all(c["ok"] for c in checks)
    out({"ok": ok, "checks": checks},
        "\n".join(f"{'OK ' if c['ok'] else 'FIX'} {c['check']}: {c['detail']}" for c in checks))

def latest_release():
    code, obj = http("GET", f"https://api.github.com/repos/{REPO}/releases/latest",
                     headers={"Accept": "application/vnd.github+json"})
    if code != 200:
        raise SystemExit(f"No published GitHub release yet for {REPO} (HTTP {code}). "
                         "The release workflow publishes on version push / tag.")
    return obj

def cmd_release(a):
    rel = latest_release()
    assets = [x["name"] for x in rel.get("assets", [])]
    if a.open: webbrowser.open(rel["html_url"])
    out({"tag": rel["tag_name"], "url": rel["html_url"], "assets": assets},
        f"{rel['tag_name']}  {rel['html_url']}\nAssets: {', '.join(assets)}")

def cmd_update(a):
    rel = latest_release()
    tag = rel["tag_name"].lstrip("v")
    newer = tuple(map(int, tag.split("."))) > tuple(map(int, VERSION.split(".")))
    if not a.download:
        return out({"current": VERSION, "latest": tag, "update_available": newer,
                    "url": rel["html_url"]},
                   f"Current v{VERSION}, latest v{tag}" +
                   (" - update available: valley update --download" if newer else " - up to date"))
    want = ("Setup" if os.name == "nt" else ".deb")
    asset = next((x for x in rel["assets"] if want in x["name"]), None)
    if not asset: raise SystemExit("No installer asset for this platform in " + rel["tag_name"])
    dest = Path.home() / "Downloads" / asset["name"]
    dest.parent.mkdir(exist_ok=True)
    print("Downloading " + asset["name"] + " ...")
    req = urllib.request.Request(asset["browser_download_url"],
                                 headers={"User-Agent": "ValleyForever-CLI/" + VERSION})
    with urllib.request.urlopen(req, timeout=600) as r, open(dest, "wb") as f:
        shutil.copyfileobj(r, f)
    sums = next((x for x in rel["assets"] if x["name"] == "SHA256SUMS.txt"), None)
    verified = None
    if sums:
        _, b = http("GET", sums["browser_download_url"], raw=True)
        want_hash = next((ln.split()[0] for ln in b.decode().splitlines()
                          if asset["name"] in ln), None)
        got = hashlib.sha256(dest.read_bytes()).hexdigest()
        verified = (got == want_hash)
        if not verified: raise SystemExit("SHA-256 mismatch, do not run: " + str(dest))
    out({"downloaded": str(dest), "sha256_verified": verified},
        f"Downloaded {dest} (SHA-256 verified: {verified}). Run it to update.")

def cmd_uninstall(a):
    """Ubuntu uninstaller: keep settings by default, --purge removes them."""
    import platform as _pf, subprocess as _sp
    if _pf.system() != "Linux":
        return out({"ok": False, "error": "Use Settings > Apps > Valley Forever on Windows."},
                   "On Windows, uninstall from Settings > Apps > Valley Forever.")
    here = Path(__file__).resolve().parent.parent
    script = here / "scripts" / "uninstall-ubuntu.sh"
    if not script.exists():
        script = Path("/opt/Valley Forever/resources/scripts/uninstall-ubuntu.sh")
    args = ["sh", str(script), "--purge" if a.purge else "--keep"]
    if a.yes: args.append("--yes")
    rc = _sp.call(args)
    return out({"ok": rc == 0, "mode": "purge" if a.purge else "keep"},
               "Valley Forever uninstalled." if rc == 0 else "Uninstall failed.")


def main(argv=None):
    global JSON_OUT, BASE
    ap = argparse.ArgumentParser(prog="valley", description="Valley Forever CLI")
    ap.add_argument("--json", action="store_true", help="JSON output")
    ap.add_argument("--url", default=BASE, help="backend URL")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("help"); sub.add_parser("version"); sub.add_parser("status")
    sub.add_parser("start"); sub.add_parser("stop"); sub.add_parser("restart")
    p = sub.add_parser("open"); p.add_argument("page", nargs="?", default="home",
        choices=["home", "settings", "poses", "quicktalk", "grid"])
    def add_tui_args(parser):
        parser.add_argument("--plain", action="store_true", help="plain REPL instead of TUI")
        parser.add_argument("--tui", action="store_true", help="open TUI even with a prompt")
        parser.add_argument("--resume", action="store_true", help="resume latest session")
        parser.add_argument("--session", help="resume session id")
        parser.add_argument("--provider", choices=["valley", "ollama", "openai-compatible", "givegigs"])
        parser.add_argument("--model")
        parser.add_argument("--agent")
        parser.add_argument("--theme")
        parser.add_argument("--cwd")
    p = sub.add_parser("chat"); add_tui_args(p); p.add_argument("message", nargs="*")
    p = sub.add_parser("tui"); add_tui_args(p); p.add_argument("message", nargs="*")
    p = sub.add_parser("resume"); add_tui_args(p); p.add_argument("session", nargs="?")
    p.add_argument("message", nargs="*")
    p = sub.add_parser("sessions"); p.add_argument("--limit", type=int, default=30)
    p = sub.add_parser("share"); p.add_argument("session", nargs="?")
    p.add_argument("--format", choices=["html", "md", "json"], default="html")
    for kind in ("providers", "models", "agents", "themes"):
        p = sub.add_parser(kind); p.set_defaults(kind=kind)
        p.add_argument("--provider")
    p = sub.add_parser("voice"); p.add_argument("text", nargs="+")
    p.add_argument("--wait", action="store_true"); p.add_argument("--out")
    p = sub.add_parser("quicktalk"); p.add_argument("--name", default="")
    p.add_argument("--topic", default=""); p.add_argument("--context", default="")
    p.add_argument("--out"); p.add_argument("--status", action="store_true")
    p.add_argument("text", nargs="*")
    p = sub.add_parser("settings"); p.add_argument("--open", action="store_true")
    p.add_argument("--set", action="append", metavar="KEY=VALUE")
    p = sub.add_parser("auth"); p.add_argument("action",
        choices=["login", "key", "status", "logout"])
    p = sub.add_parser("mode"); p.add_argument("mode", nargs="?",
        choices=["heavy", "middle", "light", "heavyweight", "middleweight"])
    sub.add_parser("doctor")
    p = sub.add_parser("givegigs"); p.add_argument("args", nargs="*"); p.add_argument("--yes", action="store_true")
    p = sub.add_parser("uninstall"); p.add_argument("--purge", action="store_true")
    p.add_argument("--yes", action="store_true")
    p = sub.add_parser("update"); p.add_argument("--download", action="store_true")
    p = sub.add_parser("release"); p.add_argument("--open", action="store_true")
    a = ap.parse_args(argv)
    JSON_OUT = a.json; BASE = a.url.rstrip("/")
    if not a.cmd:
        if sys.stdin.isatty() and sys.stdout.isatty() and not a.json:
            return cmd_tui(argparse.Namespace(
                plain=False, tui=True, resume=False, session=None, provider=None,
                model=None, agent=None, theme=None, cwd=None, message=[]))
        a.cmd = "help"
    if a.cmd == "help":
        ap.print_help()
        print("\nExamples:\n  valley start\n  valley chat \"hello Valley\"\n"
              "  valley voice \"DIE TRYING\" --out hello.wav\n"
              "  valley quicktalk --name Matt --out matt.mp4 \"Your update\"\n"
              "  valley auth login\n  valley givegigs mail | jobs | workers | balance\n  valley mode light\n  valley doctor\n"
              "  valley                  interactive TUI\n"
              "  valley resume           resume latest session\n"
              "  valley share --format html\n"
              "  valley providers | valley models | valley agents | valley themes")
        return 0
    if a.cmd == "version":
        out({"name": "Valley Forever", "version": VERSION}, "Valley Forever v" + VERSION); return 0
    if a.cmd == "restart":
        cmd_stop(a); time.sleep(2); cmd_start(a); return 0
    if a.cmd == "resume":
        a.resume = not bool(getattr(a, "session", None))
        return cmd_tui(a)
    fn = {"status": cmd_status, "start": cmd_start, "stop": cmd_stop,
          "open": cmd_open, "chat": cmd_chat, "tui": cmd_tui,
          "sessions": cmd_sessions, "share": cmd_share,
          "providers": cmd_catalog, "models": cmd_catalog,
          "agents": cmd_catalog, "themes": cmd_catalog, "voice": cmd_voice,
          "quicktalk": cmd_quicktalk, "settings": cmd_settings,
          "auth": cmd_auth, "mode": cmd_mode, "doctor": cmd_doctor,
          "givegigs": cmd_givegigs, "update": cmd_update, "release": cmd_release, "uninstall": cmd_uninstall}[a.cmd]
    fn(a)
    return 0

if __name__ == "__main__":
    sys.exit(main())
