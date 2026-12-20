#!/usr/bin/env python3
"""Valley Forever resource modes (Dec 19, 2026).

Heavyweight: everything local, max resources.
Middleweight: configurable share (default 50%) of CPU/RAM/GPU.
Light: cloud APIs offload + phone/web PWA bridge, GiveGigs API key only setup.

Stdlib only. Config persists to resource-modes.json beside this file
(override VALLEY_RESOURCE_CONFIG). Cloud spend is capped by a local
ledger; no cloud call is made by this module itself.
"""
from __future__ import annotations
import json, os, threading, time
from pathlib import Path

MODES = ("heavyweight", "middleweight", "light")
DEFAULTS = {
    "mode": "middleweight",
    "middleweight": {"cpu_pct": 50, "ram_pct": 50, "gpu_pct": 50},
    "cloud": {
        "provider": "givegigs",           # givegigs | onefast | assemblyai
        "daily_cap_usd": 1.00,
        "monthly_cap_usd": 10.00,
        "per_request_cap_usd": 0.05,
        "spent_today_usd": 0.0,
        "spent_month_usd": 0.0,
        "ledger_day": "",
        "ledger_month": "",
    },
}
# Per-mode governor parameters consumed by app.py chat/vision/voice.
PROFILES = {
    "heavyweight": {
        "label": "Heavyweight - all local, max resources",
        "local": True, "cloud": False,
        "cpu_pct": 100, "ram_pct": 90, "gpu_pct": 100,
        "vram_budget_mib": 11264, "num_ctx": 8192, "keep_alive_s": 300,
        "tenant_override": None,          # full-size tenants
        "parallel_tenants": 1,            # one big GPU tenant (12 GB card)
        "voice": "kokoro-local", "vision": "qwen3-vl-8b-local",
    },
    "middleweight": {
        "label": "Middleweight - configurable share of system resources",
        "local": True, "cloud": False,
        "cpu_pct": 50, "ram_pct": 50, "gpu_pct": 50,
        "vram_budget_mib": 6144, "num_ctx": 4096, "keep_alive_s": 0,
        "tenant_override": "qwen3-8b",    # smaller tenant fits 50% VRAM
        "parallel_tenants": 1,
        "voice": "kokoro-local", "vision": "qwen2.5vl-3b-local",
    },
    "light": {
        "label": "Light - cloud APIs, phone/web PWA bridge",
        "local": False, "cloud": True,
        "cpu_pct": 10, "ram_pct": 10, "gpu_pct": 0,
        "vram_budget_mib": 0, "num_ctx": 8192, "keep_alive_s": 0,
        "tenant_override": None,
        "parallel_tenants": 4,            # cloud concurrency, no local GPU
        "voice": "assemblyai-kyla-cloud", "vision": "cloud",
    },
}

def _config_path() -> Path:
    env = os.environ.get("VALLEY_RESOURCE_CONFIG")
    return Path(env) if env else Path(__file__).resolve().parent / "resource-modes.json"

class ResourceModes:
    def __init__(self, path=None):
        self.path = Path(path) if path else _config_path()
        self.lock = threading.Lock()
        self.cfg = json.loads(json.dumps(DEFAULTS))
        if self.path.exists():
            try:
                saved = json.loads(self.path.read_text(encoding="utf-8"))
                self._merge(self.cfg, saved)
            except Exception:
                pass
        self._roll_ledger()

    @staticmethod
    def _merge(dst, src):
        for k, v in (src or {}).items():
            if isinstance(v, dict) and isinstance(dst.get(k), dict):
                ResourceModes._merge(dst[k], v)
            elif k in dst:
                dst[k] = v

    def _save(self):
        try:
            self.path.write_text(json.dumps(self.cfg, indent=2), encoding="utf-8")
        except Exception:
            pass

    def _roll_ledger(self):
        day = time.strftime("%Y-%m-%d"); month = day[:7]
        c = self.cfg["cloud"]
        if c["ledger_day"] != day:
            c["ledger_day"], c["spent_today_usd"] = day, 0.0
        if c["ledger_month"] != month:
            c["ledger_month"], c["spent_month_usd"] = month, 0.0

    def profile(self, mode=None):
        mode = mode or self.cfg["mode"]
        p = dict(PROFILES[mode])
        if mode == "middleweight":
            m = self.cfg["middleweight"]
            for k in ("cpu_pct", "ram_pct", "gpu_pct"):
                p[k] = max(5, min(95, int(m[k])))
            p["vram_budget_mib"] = int(12288 * p["gpu_pct"] / 100)
            p["num_ctx"] = 4096 if p["ram_pct"] <= 60 else 6144
        p["num_thread"] = max(1, round((os.cpu_count() or 4) * p["cpu_pct"] / 100))
        p["mode"] = mode
        return p

    def status(self):
        with self.lock:
            self._roll_ledger()
            return {"mode": self.cfg["mode"], "modes": list(MODES),
                    "profile": self.profile(),
                    "profiles": {m: self.profile(m) for m in MODES},
                    "middleweight": dict(self.cfg["middleweight"]),
                    "cloud": dict(self.cfg["cloud"]),
                    "pwa": "/pwa", "setup": "GiveGigs API key only (Light/PWA)"}

    def set_mode(self, body):
        mode = (body or {}).get("mode")
        if mode not in MODES:
            return {"error": f"mode must be one of {list(MODES)}"}, 400
        with self.lock:
            self.cfg["mode"] = mode
            m = body.get("middleweight") or {}
            for k in ("cpu_pct", "ram_pct", "gpu_pct"):
                if k in m:
                    self.cfg["middleweight"][k] = max(5, min(95, int(m[k])))
            c = body.get("cloud") or {}
            for k in ("daily_cap_usd", "monthly_cap_usd", "per_request_cap_usd"):
                if k in c:
                    self.cfg["cloud"][k] = max(0.0, float(c[k]))
            if c.get("provider") in ("givegigs", "onefast", "assemblyai"):
                self.cfg["cloud"]["provider"] = c["provider"]
            self._save()
        return self.status(), 200

    def cloud_authorize(self, est_usd):
        """Cost-cap gate. Returns (ok, reason). No spend happens here."""
        with self.lock:
            self._roll_ledger()
            c = self.cfg["cloud"]
            if est_usd > c["per_request_cap_usd"]:
                return False, f"estimate ${est_usd:.4f} over per-request cap ${c['per_request_cap_usd']:.2f}"
            if c["spent_today_usd"] + est_usd > c["daily_cap_usd"]:
                return False, "daily cloud cap reached"
            if c["spent_month_usd"] + est_usd > c["monthly_cap_usd"]:
                return False, "monthly cloud cap reached"
            return True, "within caps"

    def cloud_record(self, actual_usd):
        with self.lock:
            self._roll_ledger()
            c = self.cfg["cloud"]
            c["spent_today_usd"] = round(c["spent_today_usd"] + actual_usd, 6)
            c["spent_month_usd"] = round(c["spent_month_usd"] + actual_usd, 6)
            self._save()
            return dict(c)

RESOURCE = ResourceModes()

# --- Light PWA: phone/web software bridge, GiveGigs API key only setup ---
MANIFEST = {
    "name": "Valley Forever", "short_name": "Valley",
    "description": "Valley Net from MattyJacks. Light cloud bridge.",
    "start_url": "/pwa", "scope": "/", "display": "standalone",
    "background_color": "#0b0e1a", "theme_color": "#0b0e1a",
    "icons": [{"src": "/icon.svg", "sizes": "any", "type": "image/svg+xml",
               "purpose": "any maskable"}],
}
ICON_SVG = ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>"
            "<rect width='100' height='100' rx='22' fill='#0b0e1a'/>"
            "<polygon points='50,12 86,32 86,68 50,88 14,68 14,32' fill='none' "
            "stroke='#ff2e88' stroke-width='6'/>"
            "<text x='50' y='63' font-size='42' text-anchor='middle' "
            "fill='#ffffff' font-family='Georgia,serif'>V</text></svg>")
SERVICE_WORKER = """
const C='valley-light-v1';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['/pwa','/manifest.webmanifest','/icon.svg'])));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.pathname.startsWith('/api/'))return;
 e.respondWith(fetch(e.request).then(r=>{const x=r.clone();caches.open(C).then(c=>c.put(e.request,x));return r}).catch(()=>caches.match(e.request)))});
"""
PWA_HTML = """<!doctype html><html lang=en><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Valley Forever Light</title><link rel=manifest href=/manifest.webmanifest>
<meta name=theme-color content="#0b0e1a"><link rel=icon href=/icon.svg>
<style>*{box-sizing:border-box}body{background:#0b0e1a;color:#fff;font-family:system-ui;margin:0;
padding:16px;max-width:760px;margin-inline:auto}h1{font-family:Georgia,serif;letter-spacing:2px;
font-size:clamp(24px,6vw,40px)}.card{background:#141a33;border:1px solid #2a3566;border-radius:16px;
padding:16px;margin:12px 0}button{background:#ff2e88;color:#fff;border:0;border-radius:999px;
padding:12px 20px;cursor:pointer;font-size:16px;min-height:48px}button.alt{background:#2a3566}
input,textarea,select{background:#0b0e1a;color:#fff;border:1px solid #2a3566;border-radius:10px;
padding:12px;width:100%;font-size:16px;margin:6px 0}pre{white-space:pre-wrap;word-break:break-word}
.row{display:flex;gap:8px;flex-wrap:wrap}.row>*{flex:1 1 140px}a{color:#37e0ff}
@media(max-width:520px){body{padding:10px}button{width:100%}}</style></head><body>
<h1>VALLEY FOREVER</h1><p>Light mode. Valley Net from MattyJacks. Free relationships. Paid computation.</p>
<div class=card><h2>Setup: GiveGigs API key only</h2>
<p>One step. Paste your GiveGigs API key. It stays on this device (local storage),
is sent only to givegigs.com, and is never sent to the desktop bridge.</p>
<input id=key type=password autocomplete=off placeholder="GiveGigs API key">
<div class=row><button onclick="saveKey()">Save and verify</button>
<button class=alt onclick="forgetKey()">Forget key</button></div><pre id=keymsg></pre></div>
<div class=card><h2>Resource mode</h2><div class=row>
<button onclick="setMode('heavyweight')">Heavyweight local</button>
<button onclick="setMode('middleweight')">Middleweight 50%</button>
<button onclick="setMode('light')">Light cloud</button></div><pre id=mode></pre></div>
<div class=card><h2>Talk to Valley</h2>
<textarea id=msg rows=3 placeholder="Say something"></textarea>
<button onclick="chat()">Send</button><pre id=reply></pre></div>
<p><a href="/">Desktop dashboard</a> - <a href="/games">Games Tester</a></p>
<script>
const $=id=>document.getElementById(id);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js');
async function loadMode(){try{let r=await fetch('/api/resource-mode');let j=await r.json();
mode.textContent='Current: '+j.mode+' - '+j.profile.label+'\\nCloud caps: $'+
j.cloud.daily_cap_usd+'/day, $'+j.cloud.monthly_cap_usd+'/month, spent today $'+j.cloud.spent_today_usd}
catch(e){mode.textContent='Desktop bridge offline. Light cloud chat still works with your key.'}}
async function setMode(m){let r=await fetch('/api/resource-mode',{method:'POST',
headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:m})});
mode.textContent=r.ok?'Mode set: '+m:'Bridge offline, mode unchanged on desktop';loadMode()}
async function saveKey(){let k=key.value.trim();if(!k){keymsg.textContent='Paste a key first.';return}
localStorage.setItem('givegigs_api_key',k);key.value='';
try{let r=await fetch('https://givegigs.com/api/ai/me',{headers:{Authorization:'Bearer '+k}});
keymsg.textContent=r.ok?'Verified with GiveGigs. Light mode ready.':'GiveGigs returned '+r.status+'. Key saved on device; check it is valid.'}
catch(e){keymsg.textContent='Saved on device. Could not reach givegigs.com to verify.'}}
function forgetKey(){localStorage.removeItem('givegigs_api_key');keymsg.textContent='Key removed from this device.'}
async function chat(){let m=msg.value.trim();if(!m)return;reply.textContent='thinking...';
let k=localStorage.getItem('givegigs_api_key');
// 1) Cloud first in Light: GiveGigs compute chat if available for this key.
if(k){try{let r=await fetch('https://givegigs.com/api/ai/chat',{method:'POST',
headers:{'Content-Type':'application/json',Authorization:'Bearer '+k},
body:JSON.stringify({message:m})});
if(r.ok){let j=await r.json();reply.textContent=j.reply||j.content||JSON.stringify(j);return}}catch(e){}}
// 2) Software bridge fallback: desktop Valley Forever on this network.
try{let r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
body:JSON.stringify({message:m})});let j=await r.json();
reply.textContent=j.reply||j.error||'No reply'}catch(e){
reply.textContent='Cloud chat unavailable for this key and desktop bridge offline. '+
'Add a GiveGigs API key above, or open this page from the Valley Forever desktop app.'}}
loadMode();
</script></body></html>"""

SELECTOR_HTML = """
<div class=card><h2>Resource mode</h2>
<p>Heavyweight: everything local, max resources. Middleweight: configurable
share of CPU/RAM/GPU (default 50%). Light: cloud APIs + phone/web PWA bridge,
GiveGigs API key only setup.</p>
<div style="display:flex;gap:8px;flex-wrap:wrap">
<button onclick="setResourceMode('heavyweight')">Heavyweight</button>
<button onclick="setResourceMode('middleweight')">Middleweight</button>
<button onclick="setResourceMode('light')">Light cloud</button>
<a href=/pwa>Open Light PWA</a></div>
<label>Middleweight CPU % <input id=rmcpu type=number min=5 max=95 value=50></label>
<label>RAM % <input id=rmram type=number min=5 max=95 value=50></label>
<label>GPU % <input id=rmgpu type=number min=5 max=95 value=50></label>
<button onclick="saveMiddle()">Save middleweight %</button>
<pre id=rmode>loading</pre></div>
<script>
async function loadResourceMode(){let r=await fetch('/api/resource-mode');let j=await r.json();
rmode.textContent='Current: '+j.mode+' - '+j.profile.label+'\\nCPU '+j.profile.cpu_pct+
'% RAM '+j.profile.ram_pct+'% GPU '+j.profile.gpu_pct+'% VRAM budget '+
j.profile.vram_budget_mib+' MiB, threads '+j.profile.num_thread+', ctx '+j.profile.num_ctx+
'\\nCloud: '+j.cloud.provider+' caps $'+j.cloud.daily_cap_usd+'/day $'+
j.cloud.monthly_cap_usd+'/month $'+j.cloud.per_request_cap_usd+'/request, spent today $'+
j.cloud.spent_today_usd;rmcpu.value=j.middleweight.cpu_pct;rmram.value=j.middleweight.ram_pct;
rmgpu.value=j.middleweight.gpu_pct}
async function setResourceMode(m){await fetch('/api/resource-mode',{method:'POST',
headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:m})});loadResourceMode();load()}
async function saveMiddle(){await fetch('/api/resource-mode',{method:'POST',
headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'middleweight',
middleweight:{cpu_pct:+rmcpu.value,ram_pct:+rmram.value,gpu_pct:+rmgpu.value}})});
loadResourceMode()}
loadResourceMode();
</script>
"""
