#!/usr/bin/env python3
"""Valley Forever localhost app. Stdlib only, zero installs.

One Valley, one memory, one voice. Router relays each job to the best
local tenant on the RTX 3060. GPU governor: one big tenant at a time,
unload after exclusive lease. Binds 127.0.0.1 only. Nothing public.

Run on matt-pc:
  py -3.13 app.py            (or python3 app.py)
  open http://127.0.0.1:8765
Env: VALLEY_PORT, OLLAMA_HOST (default http://127.0.0.1:11434),
     VALLEY_PACKS (dir containing the *-dec19 packs, default parent of app dir
     then ~/workspace), QWEN_TTS_PYTHON, QWEN_TTS_SCRIPT (parameterized
     render script; without it voice jobs queue as honest stubs).
"""
from __future__ import annotations
import base64, json, os, queue, re, shutil, subprocess, sys, threading, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs
import urllib.request, urllib.error

APP_DIR = Path(__file__).resolve().parent
def find_packs() -> Path:
    for c in [os.environ.get("VALLEY_PACKS"), str(APP_DIR.parent),
              str(Path.home() / "workspace"), str(APP_DIR)]:
        if c and (Path(c) / "valley-omni-router-dec19").exists():
            return Path(c)
    return APP_DIR.parent
PACKS = find_packs()
for p in ["valley-omni-router-dec19", "valley-brain-switch-dec19",
          "valley-web-browse-dec19", "valley-vpn-routing-dec19",
          "valley-personalities-dec19", "valley-multiagent-dec19",
          "valley-music-engine-dec19"]:
    d = PACKS / p
    if d.exists() and str(d) not in sys.path:
        sys.path.insert(0, str(d))

OLLAMA = os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434").rstrip("/")
if OLLAMA.endswith("0.0.0.0:11434") or "0.0.0.0" in OLLAMA:
    OLLAMA = "http://127.0.0.1:11434"
PORT = int(os.environ.get("VALLEY_PORT", "8765"))
MAX_BODY = 25 * 1024 * 1024

# --- tenants: measured VRAM wins (Dec 19 installs) ---
TENANTS = {
    "gemma4-12b":  {"tag": "gemma4:12b", "label": "Gemma 4 12B", "modality": "text",
                    "vram_mib": 9704, "tok_s": 61.77, "ctx": 8192},
    "hermes4-14b": {"tag": "hermes4-14b-valley", "label": "Hermes 4 14B Valley", "modality": "text",
                    "vram_mib": 10478, "tok_s": 34.92, "ctx": 8192},
    "qwen3-vl-8b": {"tag": "qwen3-vl:8b-instruct-q4_K_M", "label": "Qwen3-VL 8B", "modality": "vision",
                    "vram_mib": 6800, "ctx": 8192},
    "qwen3-tts":   {"tag": "", "label": "Qwen3-TTS 1.7B", "modality": "tts", "vram_mib": 4620},
    "wan22":       {"tag": "", "label": "Wan 2.2", "modality": "video", "vram_mib": 9800},
    "music":       {"tag": "", "label": "ACE-Step music", "modality": "music", "vram_mib": 8000},
    "qwen3-8b":    {"tag": "qwen3:8b", "label": "Qwen3 8B", "modality": "text", "vram_mib": 5200, "ctx": 4096},
    "qwen2.5vl-3b":{"tag": "qwen2.5vl:3b", "label": "Qwen2.5-VL 3B", "modality": "vision", "vram_mib": 3400, "ctx": 4096},
}
BRAINS = {"gemma": "gemma4-12b", "qwen": "gemma4-12b", "hermes": "hermes4-14b",
          "hermes-uncensored": None}  # gated: provenance + opt-in, slot disabled
AGENTS = [
    {"id": "valley", "name": "Valley", "role": "Coordinator", "brain": "hermes"},
    {"id": "giggles", "name": "Giggles", "role": "GiveGigs operations", "brain": "gemma"},
    {"id": "forge", "name": "Forge", "role": "Coder and debugger", "brain": "gemma"},
    {"id": "scout", "name": "Scout", "role": "Researcher", "brain": "gemma"},
    {"id": "reel", "name": "Reel", "role": "Music and music video", "brain": "hermes"},
    {"id": "closer", "name": "Closer", "role": "Sales drafter, drafts only", "brain": "gemma"},
    {"id": "keeper", "name": "Keeper", "role": "Memory and calendar guardian", "brain": "gemma"},
]

# --- GPU governor: one big tenant, priority queue, unload after ---
class Governor:
    def __init__(self):
        self.lock = threading.Lock()
        self.active = None
        self.since = None
        self.waiting = []
    def acquire(self, tenant, timeout=900):
        deadline = time.time() + timeout
        with self.lock:
            self.waiting.append(tenant)
        try:
            while True:
                with self.lock:
                    if self.active in (None, tenant):
                        self.active, self.since = tenant, time.time()
                        return True
                if time.time() > deadline:
                    return False
                time.sleep(0.25)
        finally:
            with self.lock:
                if tenant in self.waiting:
                    self.waiting.remove(tenant)
    def release(self, tenant):
        with self.lock:
            if self.active == tenant:
                self.active, self.since = None, None
        tag = TENANTS.get(tenant, {}).get("tag")
        if tag:
            try:
                post_json(f"{OLLAMA}/api/generate", {"model": tag, "keep_alive": 0}, timeout=30)
            except Exception:
                pass
    def status(self):
        with self.lock:
            return {"active_tenant": self.active, "since": self.since,
                    "waiting": list(self.waiting),
                    "vram_budget_mib": (RESOURCE.profile()["vram_budget_mib"] if RESOURCE else 12288), "vram_reserve_mib": 1024,
                    "active_vram_mib": TENANTS[self.active]["vram_mib"] if self.active else 0}
GOV = Governor()
try:
    from resource_modes import RESOURCE, MANIFEST, ICON_SVG, SERVICE_WORKER, PWA_HTML, SELECTOR_HTML
except Exception:
    RESOURCE = None
try:
    import cleanup as CLEANUP
except Exception:
    CLEANUP = None
try:
    import settings_advanced as SETTINGS
except Exception:
    SETTINGS = None
try:
    import self_improve as SELFIMP
except Exception:
    SELFIMP = None
try:
    import email_video_app as EMAILVID
except Exception:
    EMAILVID = None
try:
    from swarm import Swarm
    SWARM = Swarm.load(str(Path(__file__).parent / 'nodes.json'))
except Exception:
    SWARM = None
STATE = {"brain": "gemma", "agent": "valley", "mode": "casual",
         "browse_consent": "ask", "vpn": {"enabled": False, "provider": "proton-free"}}
HISTORY = []
JOBS = {}
JOB_Q = queue.Queue()

def post_json(url, payload, timeout=600):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())

def ollama_reachable():
    try:
        req = urllib.request.Request(f"{OLLAMA}/api/tags")
        with urllib.request.urlopen(req, timeout=3) as r:
            tags = [m["name"] for m in json.loads(r.read().decode()).get("models", [])]
        return True, tags
    except Exception as e:
        return False, str(e)

def gpu_status():
    exe = shutil.which("nvidia-smi")
    if not exe:
        return {"available": False, "note": "nvidia-smi not on this host; run app on matt-pc for live VRAM"}
    try:
        out = subprocess.run([exe, "--query-gpu=name,memory.used,memory.total,utilization.gpu",
                              "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=10)
        name, used, total, util = [x.strip() for x in out.stdout.strip().split(",")]
        return {"available": True, "name": name, "used_mib": int(used),
                "total_mib": int(total), "util_pct": int(util),
                "idle_baseline_mib": 1387}
    except Exception as e:
        return {"available": False, "note": str(e)}

def chat_reply(message, brain, agent, mode):
    tenant = BRAINS.get(brain)
    if tenant is None:
        return {"error": "Hermes Uncensored slot disabled until exact build provenance, license, digest pin, and explicit opt-in.",
                "brain": brain}, 403
    prof = RESOURCE.profile() if RESOURCE else {}
    if prof.get("mode") == "light":
        # Valley cloud backend (Vast RTX 4070, qwen3:14b) via matt-pc SSH tunnel
        # 127.0.0.1:11436 -> instance auth proxy 11434. Token file, never logged.
        try:
            _tok = Path(r"C:\AI\valley-cloud\token.txt").read_text().strip()
            _sys = (f"You are {agent.capitalize()} in Valley Forever, Matt Jackson omni companion. "
                    f"Mode: {mode}. Be warm, direct, productive. Never claim a tool ran unless it did. "
                    "Sends, publishing, spending, deleting, deploying need Matt explicit approval. No em dashes.")
            _msgs = [{"role": "system", "content": _sys}] + HISTORY[-12:] + [{"role": "user", "content": message}]
            _req = urllib.request.Request("http://127.0.0.1:11436/api/chat",
                data=json.dumps({"model": "qwen3:14b", "messages": _msgs, "stream": False,
                                 "think": False, "options": {"num_ctx": 8192, "temperature": 0.7}}).encode(),
                headers={"Content-Type": "application/json", "Authorization": "Bearer " + _tok})
            _t0 = time.time()
            with urllib.request.urlopen(_req, timeout=600) as _r:
                _out = json.load(_r)
            _text = _out["message"]["content"]
            HISTORY.append({"role": "user", "content": message})
            HISTORY.append({"role": "assistant", "content": _text})
            return {"reply": _text, "brain": brain, "tenant": "qwen3-14b-cloud", "agent": agent,
                    "resource_mode": "light", "seconds": round(time.time() - _t0, 2),
                    "eval_count": _out.get("eval_count")}, 200
        except Exception:
            pass  # tunnel/cloud down: fall through to PWA 503 below
        ok, why = RESOURCE.cloud_authorize(0.01)
        return {"error": "Light mode: chat runs in cloud via the PWA bridge (/pwa) with your "
                         "GiveGigs API key only. Desktop GPU is offloaded. " +
                         ("Within cloud caps." if ok else f"Cloud cap gate: {why}."),
                "mode": "light", "pwa": "/pwa", "cloud_gate": why}, 503
    if prof.get("tenant_override") and TENANTS.get(prof["tenant_override"], {}).get("modality") == "text":
        tenant = prof["tenant_override"]
    system = (f"You are {agent.capitalize()} in Valley Forever, Matt Jackson local omni companion. "
              f"Mode: {mode}. Be warm, direct, productive. Never claim a tool ran unless it did. "
              "Sends, publishing, spending, deleting, deploying need Matt explicit approval. No em dashes.")
    if not GOV.acquire(tenant, timeout=120):
        return {"error": f"GPU busy with {GOV.active}; queued chat timed out"}, 503
    try:
        msgs = [{"role": "system", "content": system}] + HISTORY[-12:] + \
               [{"role": "user", "content": message}]
        t0 = time.time()
        out = post_json(f"{OLLAMA}/api/chat", {
            "model": TENANTS[tenant]["tag"], "messages": msgs, "stream": False,
            "think": False, "keep_alive": prof.get("keep_alive_s", 0),
            "options": {"num_ctx": prof.get("num_ctx", TENANTS[tenant]["ctx"]), "num_thread": prof.get("num_thread", 4), "temperature": 0.7}}, timeout=600)
        text = out["message"]["content"]
        HISTORY.append({"role": "user", "content": message})
        HISTORY.append({"role": "assistant", "content": text})
        return {"reply": text, "brain": brain, "tenant": tenant, "agent": agent, "resource_mode": prof.get("mode"),
                "seconds": round(time.time() - t0, 2),
                "eval_count": out.get("eval_count")}, 200
    except Exception as e:
        return {"error": f"Ollama chat failed: {e}. Is Ollama running on matt-pc at {OLLAMA}?"}, 502
    finally:
        GOV.release(tenant)

def vision_reply(image_b64, mode, prompt):
    prompts = {
        "game": "Debug this game screenshot. Transcribe all HUD text and numbers exactly, list layout bugs, clipping, overlap. Return JSON.",
        "screenshot": "Transcribe all visible text exactly and describe UI layout and any bugs. Return JSON.",
        "document": "Transcribe this document exactly. Return JSON with text field.",
        "invoice": "Extract invoice fields and line items exactly, verify totals arithmetically. Return JSON.",
        "chart": "Read this chart: title, axes, series, values. Return JSON.",
        "describe": "Describe this image in useful detail.",
    }
    prof = RESOURCE.profile() if RESOURCE else {}
    tenant = "qwen2.5vl-3b" if prof.get("mode") == "middleweight" else "qwen3-vl-8b"
    if not GOV.acquire(tenant, timeout=120):
        return {"error": f"GPU busy with {GOV.active}"}, 503
    try:
        t0 = time.time()
        out = post_json(f"{OLLAMA}/api/chat", {
            "model": TENANTS[tenant]["tag"], "stream": False, "think": False, "keep_alive": 0,
            "options": {"num_ctx": 8192, "temperature": 0},
            "messages": [{"role": "user", "content": prompt or prompts.get(mode, prompts["describe"]),
                          "images": [image_b64]}]}, timeout=900)
        raw = out["message"]["content"]
        parsed = None
        m = re.search(r"\{.*\}", raw, re.S)
        if m:
            try: parsed = json.loads(m.group(0))
            except Exception: parsed = None
        return {"mode": mode, "raw": raw, "parsed": parsed,
                "seconds": round(time.time() - t0, 2),
                "warning": "Grounding coordinates approximate; verify before any click. Verify money and ID digits."}, 200
    except Exception as e:
        return {"error": f"Vision failed: {e}"}, 502
    finally:
        GOV.release(tenant)

TEXT_EXT = {".txt", ".md", ".json", ".csv", ".py", ".js", ".ts", ".html", ".xml",
            ".yaml", ".yml", ".log", ".ini", ".toml"}
def file_read(filename, content_b64):
    ext = Path(filename).suffix.lower()
    data = base64.b64decode(content_b64)
    if ext in TEXT_EXT:
        return {"route": "direct-text", "filename": filename, "bytes": len(data),
                "content": data.decode("utf-8", "replace")[:200000]}, 200
    if ext in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        return vision_reply(content_b64, "document", "")
    # Docling route: only when app runs on matt-pc with docling exe present
    exe = os.environ.get("DOCLING_EXE", r"C:\AI\docling\.venv\Scripts\docling.exe")
    if Path(exe).exists():
        import tempfile
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / Path(filename).name
            src.write_bytes(data)
            r = subprocess.run([exe, "convert", str(src), "--to", "md", "--output", td, "--no-ocr"],
                               capture_output=True, text=True, timeout=900)
            md = Path(td) / (src.stem + ".md")
            if md.exists():
                return {"route": "docling-no-ocr", "filename": filename,
                        "content": md.read_text(encoding="utf-8", errors="replace")[:200000],
                        "warning": "Scanned pages need Qwen3-VL route; Docling OCR broken upstream."}, 200
            return {"error": "Docling failed", "stderr": r.stderr[-500:]}, 502
    return {"route": "queued-docling", "filename": filename, "bytes": len(data),
            "note": f"Docling exe not found at {exe}. Run app on matt-pc or set DOCLING_EXE. "
                    "Text and image routes work anywhere Ollama is reachable."}, 202

VOICE_MUTE_FILE = Path.home() / ".valley-forever" / "voice-muted.json"
def voice_muted():
    try: return bool(json.loads(VOICE_MUTE_FILE.read_text()).get("muted"))
    except Exception: return False
def set_voice_muted(muted):
    VOICE_MUTE_FILE.parent.mkdir(parents=True, exist_ok=True)
    VOICE_MUTE_FILE.write_text(json.dumps({"muted": bool(muted)}))
    if muted:
        for job in JOBS.values():
            if job.get("status") in ("queued", "running"):
                job["status"] = "muted-cancelled"
    return {"muted": bool(muted), "stopped": bool(muted)}

def voice_worker():
    while True:
        job_id = JOB_Q.get()
        job = JOBS[job_id]
        if voice_muted():
            job["status"] = "muted-cancelled"; JOB_Q.task_done(); continue
        job["status"] = "running"
        script = os.environ.get("QWEN_TTS_SCRIPT", "")
        py = os.environ.get("QWEN_TTS_PYTHON", r"C:\AI\qwen3-tts\.venv\Scripts\python.exe")
        if script and Path(script).exists():
            if not GOV.acquire("qwen3-tts", timeout=1800):
                job.update(status="failed", error="GPU busy timeout")
            else:
                try:
                    out = APP_DIR / "renders" / f"{job_id}.wav"
                    out.parent.mkdir(exist_ok=True)
                    r = subprocess.run([py, script, "--text", job["text"],
                                        "--instruct", job.get("instruct", ""),
                                        "--out", str(out)], capture_output=True, text=True, timeout=1800)
                    job.update(status="done" if out.exists() else "failed",
                               wav=str(out) if out.exists() else None,
                               stderr=r.stderr[-500:])
                except Exception as e:
                    job.update(status="failed", error=str(e))
                finally:
                    GOV.release("qwen3-tts")
        else:
            # Fast path Dec 19: GPU Kokoro Heart server (85/303/862 ms synth).
            try:
                import urllib.request as _u
                req = _u.Request("http://127.0.0.1:8778/tts",
                    data=json.dumps({"text": job["text"]}).encode(),
                    headers={"Content-Type": "application/json"})
                with _u.urlopen(req, timeout=60) as resp:
                    data = resp.read(); synth_ms = resp.headers.get("X-Synth-Ms")
                out = APP_DIR / "renders" / f"{job_id}.wav"
                out.parent.mkdir(exist_ok=True); out.write_bytes(data)
                job.update(status="done", wav=str(out), route="kokoro-gpu-heart",
                           synth_ms=synth_ms)
            except Exception as e:
                job.update(status="queued-stub",
                           note=f"Kokoro GPU server unreachable ({e}).")
        JOB_Q.task_done()
threading.Thread(target=voice_worker, daemon=True).start()

def browse_decide(body):
    host = body.get("host", "")
    consent = bool(body.get("consent_given"))
    try:
        from vpn_router import VpnConfig, decide
        cfg = VpnConfig(enabled=bool(STATE["vpn"]["enabled"]),
                        provider=STATE["vpn"]["provider"])
        d = decide(cfg, host, purpose=body.get("purpose", "browse"),
                   consent_given=consent,
                   official_api_available=bool(body.get("official_api_available")))
        return {"host": host, "route": getattr(d, "route", str(d)),
                "reason": getattr(d, "reason", ""), "consent_scope": STATE["browse_consent"],
                "disclosure": f"Exact query leaves device only with consent. Host {host}, "
                              f"provider {STATE['vpn']['provider']}, DNS in tunnel when VPN on, "
                              "local models and Tailscale always direct."}, 200
    except Exception:
        # Fallback stub mirroring pack rules
        bypass = host.endswith((".local", ".ts.net")) or host.startswith(("127.", "10.", "192.168.", "100."))
        if bypass:
            route, reason = "direct", "local or Tailscale bypass, never in tunnel"
        elif body.get("official_api_available"):
            route, reason = "direct", "official API first"
        elif not consent:
            route, reason = "ask", "consent required, silence never counts"
        elif STATE["vpn"]["enabled"]:
            route, reason = "vpn", "consented browsing via VPN, kill switch fail closed"
        else:
            route, reason = "direct", "consented, VPN off"
        return {"host": host, "route": route, "reason": reason,
                "consent_scope": STATE["browse_consent"]}, 200

try:
    from resolve_dash import DASH_HTML as DASH
except Exception:
    DASH = "<h1>Valley Forever</h1><p>resolve_dash module missing</p>{SELECTOR}"
try:
    import poses as POSES
except Exception:
    POSES = None

GAMES_PAGE = """<!doctype html><html lang=en><head><meta charset=utf-8><title>Valley Forever Games Tester</title>
<style>body{background:#0b0e1a;color:#fff;font-family:system-ui;margin:0;padding:24px}iframe{width:100%;height:82vh;border:1px solid #2a3566;border-radius:16px;background:#000}a{color:#37e0ff}select,button{background:#141a33;color:#fff;border:1px solid #2a3566;border-radius:999px;padding:10px 14px}</style></head><body>
<h1>VALLEY FOREVER GAMES</h1><p>Play and debug GiveGigs games with Valley Tester 4.0, Tester 2.0 Studio, and Tester 3.0 Evals.</p>
<p><button onclick="setMode('valley')">Valley Tester 4.0</button> <button onclick="setMode('studio')">Tester 2.0</button> <button onclick="setMode('evals')">Tester 3.0</button> <a href="/">Back to Valley</a></p>
<iframe id=f title="GiveGigs Games Tester" allow="autoplay; fullscreen; gamepad; pointer-lock"></iframe>
<script>const base=new URLSearchParams(location.search).get('base')||'http://127.0.0.1:42069';const game=new URLSearchParams(location.search).get('game')||'gravegain3dD';
function setMode(m){f.src=base+(m==='studio'?'/tester/':m==='evals'?'/tester/v3.html':'/tester/valley.html?game='+encodeURIComponent(game))}setMode('valley')</script></body></html>"""

try:
    DASH = DASH.replace("{SELECTOR}", SELECTOR_HTML)
except Exception:
    DASH = DASH.replace("{SELECTOR}", "")

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send_json(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def send_html(self, html, code=200):
        b = html.encode()
        self.send_response(code); self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def body(self):
        n = int(self.headers.get("Content-Length", 0))
        if n > MAX_BODY: raise ValueError("body too large, 25 MB cap")
        return json.loads(self.rfile.read(n) or b"{}")
    def do_GET(self):
        u = urlparse(self.path); p = u.path
        if p == "/": return self.send_html(DASH)
        if p == "/games": return self.send_html(GAMES_PAGE)
        if p == "/poses": return self.send_html(POSES.PAGE if POSES else "<h1>Poses module missing</h1>")
        if p == "/api/poses":
            if not POSES: return self.send_json({"error":"poses missing"}, 500)
            return self.send_json({**POSES.manifest(), "musetalk": POSES.musetalk_status()})
        if p.startswith("/api/poses/job/"):
            if not POSES: return self.send_json({"error":"poses missing"}, 500)
            with POSES.LOCK:
                return self.send_json(POSES.JOBS.get(p.rsplit("/",1)[-1], {"state":"unknown"}))
        if p.startswith("/poses/renders/") or p.startswith("/poses/"):
            if not POSES: return self.send_json({"error":"poses missing"}, 500)
            base = POSES.RENDERS if p.startswith("/poses/renders/") else POSES.POSES_DIR
            f = base / Path(p).name
            if f.is_file():
                ctype = {".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".mp4":"video/mp4"}.get(f.suffix, "application/octet-stream")
                b = f.read_bytes(); self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(b)))
                self.end_headers(); return self.wfile.write(b)
            return self.send_json({"error": "pose file not found"}, 404)
        if p == "/valley-net.jpg":
            f = APP_DIR / "valley-net.jpg"
            if f.exists():
                b = f.read_bytes(); self.send_response(200)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(b)))
                self.send_header("Cache-Control", "max-age=3600")
                self.end_headers(); return self.wfile.write(b)
            return self.send_json({"error": "valley-net.jpg missing"}, 404)
        if p == "/api/lipsync/status":
            import os as _os
            mt = Path(r"C:\AI\MuseTalk")
            cmd = _os.environ.get("VALLEY_MUSETALK_CMD", "")
            return self.send_json({
                "musetalk_installed": mt.exists(),
                "musetalk_realtime_cmd": bool(cmd),
                "mode": "musetalk" if cmd else "viseme-amplitude",
                "note": ("MuseTalk realtime command configured." if cmd else
                         "MuseTalk batch latency exceeds realtime for live chat; "
                         "mouth driven by Kokoro waveform amplitude (viseme fallback). "
                         "Set VALLEY_MUSETALK_CMD for MuseTalk renders.")})
        if p.startswith("/api/voice-file/"):
            jid = Path(p.rsplit("/", 1)[-1]).name
            f = APP_DIR / "renders" / (jid + ".wav")
            if f.exists():
                b = f.read_bytes(); self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(b)))
                self.end_headers(); return self.wfile.write(b)
            return self.send_json({"error": "voice file not found"}, 404)
        if p == "/cleanup": return self.send_html(CLEANUP.CLEANUP_HTML if CLEANUP else "<h1>Cleanup module missing</h1>")
        if p == "/self-improve": return self.send_html(SELFIMP.PAGE if SELFIMP else "<h1>Self-improvement module missing</h1>")
        if p == "/api/self-improve": return self.send_json(SELFIMP.status() if SELFIMP else {"error":"self_improve missing"}, 200 if SELFIMP else 500)
        if p == "/api/self-improve/proposals": return self.send_json({"proposals":[SELFIMP._public(x) for x in SELFIMP.proposals()]}) if SELFIMP else self.send_json({"error":"self_improve missing"},500)
        if p == "/email-video": return self.send_html(EMAILVID.PAGE if EMAILVID else "<h1>Email video module missing</h1>")
        if p == "/api/email-video": return self.send_json(EMAILVID.status() if EMAILVID else {"error":"email_video missing"}, 200 if EMAILVID else 500)
        if p.startswith("/api/email-video/job/"):
            if not EMAILVID: return self.send_json({"error":"email_video missing"}, 500)
            obj, code = EMAILVID.job(p.rsplit("/",1)[-1]); return self.send_json(obj, code)
        if p.startswith("/api/email-video/file/"):
            b = EMAILVID.file_bytes(p.rsplit("/",1)[-1]) if EMAILVID else None
            if b is None: return self.send_json({"error":"not found"}, 404)
            self.send_response(200); self.send_header("Content-Type","video/mp4")
            self.send_header("Content-Length",str(len(b))); self.end_headers()
            return self.wfile.write(b)
        if p == "/settings": return self.send_html(SETTINGS.SETTINGS_HTML if SETTINGS else "<h1>Settings module missing</h1>")
        if p == "/api/poses/speak":
            if not POSES: return self.send_json({"error":"poses missing"}, 500)
            try:
                job = POSES.start_speak_job(str(body.get("pose","")), str(body.get("text","")))
                return self.send_json({"job": job, "state": "running"})
            except Exception as e:
                return self.send_json({"error": str(e)[:400]}, 400)
        if p == "/api/settings": return self.send_json(SETTINGS.status() if SETTINGS else {"error":"settings missing"}, 200 if SETTINGS else 500)
        if p == "/api/admin": return self.send_json(SETTINGS.admin_status() if SETTINGS else {"error":"settings missing"}, 200 if SETTINGS else 500)
        if p == "/api/backup/plan": return self.send_json(SETTINGS.backup_plan() if SETTINGS else {"error":"settings missing"}, 200 if SETTINGS else 500)
        if p == "/api/cleanup/mobile": return self.send_json(CLEANUP.MOBILE if CLEANUP else {"error":"cleanup missing"}, 200 if CLEANUP else 500)
        if p == "/api/games":
            import pathlib as _pl
            cat=_pl.Path(r"C:\GitHub5\GiveGigsGames\games\catalog.json")
            data=json.loads(cat.read_text(encoding="utf-8")) if cat.exists() else {"games":[]}
            return self.send_json({"count":len(data.get("games",[])),"games":data.get("games",[]),"tester_modes":["valley-4.0","studio-2.0","evals-3.0"],"tester_url":"/games","bridge":"http://127.0.0.1:42069/tester/valley.html"})
        if p == "/grid":
            g = PACKS / "valley-multiagent-dec19" / "grid.html"
            return self.send_html(g.read_text(encoding="utf-8") if g.exists()
                                  else "<h1>VALLEY FOREVER agent grid pack not found</h1>")
        if p.startswith("/avatars/"):
            f = PACKS / "valley-multiagent-dec19" / "avatars" / Path(p).name
            if f.exists() and f.suffix in {".png", ".jpg", ".webp"}:
                b = f.read_bytes(); self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(b))); self.end_headers()
                return self.wfile.write(b)
            return self.send_json({"error": "not found"}, 404)
        if p == "/pwa": return self.send_html(PWA_HTML if RESOURCE else "<h1>Light PWA unavailable</h1>")
        if p == "/manifest.webmanifest":
            b=json.dumps(MANIFEST).encode(); self.send_response(200)
            self.send_header("Content-Type","application/manifest+json")
            self.send_header("Content-Length",str(len(b))); self.end_headers(); return self.wfile.write(b)
        if p == "/sw.js":
            b=SERVICE_WORKER.encode(); self.send_response(200)
            self.send_header("Content-Type","text/javascript")
            self.send_header("Content-Length",str(len(b))); self.end_headers(); return self.wfile.write(b)
        if p == "/icon.svg":
            b=ICON_SVG.encode(); self.send_response(200)
            self.send_header("Content-Type","image/svg+xml")
            self.send_header("Content-Length",str(len(b))); self.end_headers(); return self.wfile.write(b)
        if p == "/api/resource-mode":
            return self.send_json(RESOURCE.status() if RESOURCE else {"error":"resource_modes missing"}, 200 if RESOURCE else 500)
        if p == "/api/health":
            ok, info = ollama_reachable()
            return self.send_json({"ok": True, "app": "Valley Forever", "localhost_only": True,
                                   "ollama": OLLAMA, "ollama_reachable": ok,
                                   "models": info if ok else [], "ollama_error": None if ok else info})
        if p == "/api/status":
            ok, info = ollama_reachable()
            return self.send_json({"state": STATE, "resource_mode": RESOURCE.status() if RESOURCE else None, "governor": GOV.status(), "gpu": gpu_status(),
                                   "tenants": TENANTS, "ollama_reachable": ok,
                                   "jobs": {k: v.get("status") for k, v in JOBS.items()}})
        if p == "/api/swarm":
            return self.send_json(SWARM.status() if SWARM else {"error": "swarm module missing"})
        if p == "/api/brain": return self.send_json({"brain": STATE["brain"], "brains": list(BRAINS),
                                                     "uncensored_gated": True})
        if p == "/api/agents": return self.send_json({"agents": AGENTS, "cap": 10,
                                                      "grid": "/grid"})
        if p == "/api/music/presets":
            f = PACKS / "valley-music-engine-dec19" / "presets.json"
            presets = json.loads(f.read_text()) if f.exists() else []
            return self.send_json({"presets": presets,
                                   "note": "Disclosed binaural/isochronic layer, opt-in, no medical claims. ACE-Step bed pending install confirmation."})
        if p.startswith("/api/voice/"):
            job = JOBS.get(p.rsplit("/", 1)[-1])
            return self.send_json(job or {"error": "unknown job"}, 200 if job else 404)
        return self.send_json({"error": "not found", "routes": [
            "GET /", "GET /grid", "GET /api/health", "GET /api/status", "POST /api/chat",
            "GET|POST /api/brain", "GET /api/agents", "POST /api/vision", "POST /api/file",
            "POST /api/voice", "GET /api/voice/<id>", "POST /api/browse/decide",
            "POST /api/browse/consent", "GET /api/music/presets"]}, 404)
    def do_POST(self):
        p = urlparse(self.path).path
        try: body = self.body()
        except Exception as e: return self.send_json({"error": str(e)}, 400)
        if p in ("/api/swarm/register", "/api/swarm/heartbeat", "/api/swarm/route"):
            if not SWARM: return self.send_json({"error": "swarm module missing"}, 500)
            try:
                if p.endswith("register"): return self.send_json({"node": SWARM.register(body.get("token"), body.get("node", {}))})
                if p.endswith("heartbeat"): return self.send_json({"node": SWARM.heartbeat(body["id"], body.get("load"))})
                return self.send_json({"kind": body.get("kind"), "node": SWARM.route(body.get("kind", ""))})
            except Exception as e: return self.send_json({"error": str(e)}, 403)
        if p.startswith("/api/self-improve"):
            if not SELFIMP: return self.send_json({"error":"self_improve missing"}, 500)
            action = p.rsplit("/",1)[-1]; pid = body.get("id","")
            routes = {
              "config": lambda: (SELFIMP.update_config(body), 200),
              "propose": lambda: SELFIMP.propose(body.get("title",""), body.get("rationale",""), body.get("files") or {}, author=body.get("author","valley"), privacy=body.get("privacy","internal"), test_cmd=body.get("test_cmd","py_compile")),
              "scan": lambda: SELFIMP.heuristic_scan(),
              "test": lambda: SELFIMP.sandbox_test(pid),
              "review": lambda: SELFIMP.review(pid, by=body.get("by","valley")),
              "benchmark": lambda: SELFIMP.benchmark(pid),
              "baseline": lambda: SELFIMP.set_baseline(pid),
              "loop": lambda: SELFIMP.run_loop(pid),
              "approve": lambda: SELFIMP.approve(pid, by=body.get("by",""), decision=body.get("decision","approve")),
              "apply": lambda: SELFIMP.apply(pid, by=body.get("by","valley")),
              "rollback": lambda: SELFIMP.rollback(pid, by=body.get("by","matt")),
              "node": lambda: SELFIMP.register_node(body.get("node_id",""), body.get("kind",""), body.get("name",""), body.get("load",0), body.get("battery")),
              "heartbeat": lambda: SELFIMP.heartbeat(body.get("node_id",""), body.get("load"), body.get("battery")),
              "dispatch": lambda: SELFIMP.dispatch(body.get("kind",""), body.get("payload") or {}, body.get("privacy","internal")),
              "complete": lambda: SELFIMP.complete_task(body.get("task_id",""), body.get("node_id",""), body.get("result") or {}),
            }
            if action not in routes: return self.send_json({"error":"unknown self-improve action","actions":list(routes)},404)
            obj, code = routes[action](); return self.send_json(obj, code)
        if p == "/api/email-video":
            if not EMAILVID: return self.send_json({"error":"email_video missing"}, 500)
            obj, code = EMAILVID.generate(body); return self.send_json(obj, code)
        if p == "/api/email-video/settings":
            if not EMAILVID: return self.send_json({"error":"email_video missing"}, 500)
            return self.send_json({"settings": EMAILVID.update_settings(body)})
        if p == "/api/settings":
            if not SETTINGS: return self.send_json({"error":"settings missing"}, 500)
            prev = SETTINGS.load()
            obj = SETTINGS.update(body)
            if body.get("master", {}).get("enabled") is not None and body["master"]["enabled"] != prev["master"]["enabled"]:
                mobj, mcode = SETTINGS.master_toggle(bool(body["master"]["enabled"]))
                obj["master_toggle"] = mobj
            return self.send_json(obj)
        if p == "/api/admin/enable":
            if not SETTINGS: return self.send_json({"error":"settings missing"}, 500)
            obj, code = SETTINGS.admin_enable(body); return self.send_json(obj, code)
        if p == "/api/admin/disable":
            if not SETTINGS: return self.send_json({"error":"settings missing"}, 500)
            obj, code = SETTINGS.admin_disable(); return self.send_json(obj, code)
        if p == "/api/cloud-upload":
            if not SETTINGS: return self.send_json({"error":"settings missing"}, 500)
            obj, code = SETTINGS.cloud_upload(body.get("paths") or [], confirm=bool(body.get("confirm")),
                dry_run=bool(body.get("dry_run", True)), provider=body.get("provider"))
            return self.send_json(obj, code)
        if p == "/api/cleanup/auto":
            if not CLEANUP or not SETTINGS: return self.send_json({"error":"cleanup/settings missing"}, 500)
            cfg = SETTINGS.load()["cleanup"]
            if not cfg.get("auto_delete_cache_temp"):
                return self.send_json({"error":"auto-delete cache/temp permission is off in Settings Advanced"}, 403)
            plan = CLEANUP.scan()
            ids = [i["id"] for i in plan["items"] if i["category"] in ("cache","temp") and i["auto_selected"]]
            obj, code = CLEANUP.apply(plan["plan_id"], ids, confirm=bool(body.get("confirm")),
                                      dry_run=bool(body.get("dry_run", True)))
            obj["auto_cache_temp_only"] = True; obj["free_space"] = SETTINGS.free_space_plan()
            return self.send_json(obj, code)
        if p == "/api/cleanup/scan":
            if not CLEANUP: return self.send_json({"error":"cleanup missing"}, 500)
            if SETTINGS and not SETTINGS.load()["cleanup"].get("allow_scan", True):
                return self.send_json({"error":"cleanup scan permission off in Settings Advanced"}, 403)
            return self.send_json(CLEANUP.scan(roots=body.get("roots"), max_items=int(body.get("max_items", 500))))
        if p == "/api/cleanup/apply":
            if not CLEANUP: return self.send_json({"error":"cleanup missing"}, 500)
            if SETTINGS and not body.get("dry_run", True) and not SETTINGS.load()["cleanup"].get("allow_delete"):
                return self.send_json({"error":"cleanup delete permission off in Settings Advanced"}, 403)
            obj, code = CLEANUP.apply(body.get("plan_id"), body.get("item_ids") or [],
                                      confirm=bool(body.get("confirm")), dry_run=bool(body.get("dry_run", True)))
            return self.send_json(obj, code)
        if p == "/api/resource-mode":
            if not RESOURCE: return self.send_json({"error":"resource_modes missing"}, 500)
            obj, code = RESOURCE.set_mode(body); return self.send_json(obj, code)
        if p == "/api/cloud/record":
            if not RESOURCE: return self.send_json({"error":"resource_modes missing"}, 500)
            return self.send_json({"cloud": RESOURCE.cloud_record(float(body.get("usd", 0)))})
        if p == "/api/chat":
            if not body.get("message"): return self.send_json({"error": "message required"}, 400)
            obj, code = chat_reply(body["message"], body.get("brain", STATE["brain"]),
                                   body.get("agent", STATE["agent"]), body.get("mode", STATE["mode"]))
            return self.send_json(obj, code)
        if p == "/api/brain":
            b = body.get("brain")
            if b not in BRAINS: return self.send_json({"error": f"brain must be one of {list(BRAINS)}"}, 400)
            STATE["brain"] = b
            return self.send_json({"brain": b, "applies": "next turn",
                                   "gated": b == "hermes-uncensored",
                                   "note": "History, memory, personality carry over. Tenant swap via governor."})
        if p == "/api/vision":
            if not body.get("image_base64"): return self.send_json({"error": "image_base64 required"}, 400)
            obj, code = vision_reply(body["image_base64"], body.get("mode", "describe"), body.get("prompt", ""))
            return self.send_json(obj, code)
        if p == "/api/file":
            if not body.get("filename") or not body.get("content_base64"):
                return self.send_json({"error": "filename and content_base64 required"}, 400)
            obj, code = file_read(body["filename"], body["content_base64"])
            return self.send_json(obj, code)
        if p in ("/api/voice/mute", "/api/voice/stop"):
            return self.send_json(set_voice_muted(body.get("muted", True)), 200)
        if p == "/api/voice":
            if voice_muted(): return self.send_json({"status": "muted", "muted": True}, 200)
            if not body.get("text"): return self.send_json({"error": "text required"}, 400)
            jid = uuid.uuid4().hex[:12]
            JOBS[jid] = {"id": jid, "status": "queued", "text": body["text"][:2000],
                         "instruct": body.get("instruct", "excited, warm, playful"),
                         "priority": "voice-first"}
            JOB_Q.put(jid)
            return self.send_json({"job_id": jid, "status": "queued",
                                   "poll": f"/api/voice/{jid}"}, 202)
        if p == "/api/browse/consent":
            scope = body.get("scope")
            if scope not in {"ask", "once", "session", "always", "never"}:
                return self.send_json({"error": "scope ask|once|session|always|never"}, 400)
            STATE["browse_consent"] = scope
            if "vpn_enabled" in body: STATE["vpn"]["enabled"] = bool(body["vpn_enabled"])
            if body.get("vpn_provider"): STATE["vpn"]["provider"] = body["vpn_provider"]
            return self.send_json({"browse_consent": scope, "vpn": STATE["vpn"],
                                   "note": "Revocable. Silence never consent. Brain switch never auto-enables VPN."})
        if p == "/api/browse/decide":
            obj, code = browse_decide(body); return self.send_json(obj, code)
        return self.send_json({"error": "not found"}, 404)

def main():
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), H)
    print(f"Valley Forever localhost app: http://127.0.0.1:{PORT}")
    print(f"Ollama: {OLLAMA}  Packs: {PACKS}")
    srv.serve_forever()

if __name__ == "__main__":
    main()

