#!/usr/bin/env python3
"""Valley Forever Email Video UI/API/settings (Dec 19, 2026).

Fresh personalized talking video per person per NON-COLD email:
local ComfyUI SDXL Turbo image + Kokoro GPU Heart voice + MuseTalk
mouth/jaw patch only (rest still), max 1 MB hard cap, 720p adaptive
540p/480p, captions, GiveGigs end card. Cold emails never carry attachments (locked).
Stdlib only. Jobs run in a thread; files under renders/email-video/.
"""
from __future__ import annotations
import json, re, threading, time, uuid
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
OUT_DIR = APP_DIR / "renders" / "email-video"
SETTINGS_FILE = APP_DIR / "email-video-settings.json"
DEFAULTS = {"enabled": True, "cold_attachments": False,
            "image_model": "sd_xl_turbo_1.0_fp16.safetensors (ComfyUI local)",
            "voice": "Kokoro GPU Heart local only", "width": 1280,
            "height": 720, "fps": 12, "max_bytes": 1000000,
            "mouth_sync": "MuseTalk mouth/jaw patch only, rest still",
            "resolution": "720p adaptive to 540p/480p for very long messages",
            "end_card": "GiveGigs advertisement"}
JOBS: dict = {}
_LOCK = threading.Lock()

def settings() -> dict:
    try:
        s = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
    except Exception:
        s = {}
    out = dict(DEFAULTS); out.update(s)
    out["cold_attachments"] = False  # locked, Matt rule
    return out

def update_settings(body: dict) -> dict:
    s = settings()
    if "enabled" in body:
        s["enabled"] = bool(body["enabled"])
    s["cold_attachments"] = False
    SETTINGS_FILE.write_text(json.dumps(s, indent=2), encoding="utf-8")
    return s

def status() -> dict:
    files = []
    if OUT_DIR.exists():
        for f in sorted(OUT_DIR.glob("*.mp4"), key=lambda p: -p.stat().st_mtime)[:20]:
            files.append({"file": f.name, "bytes": f.stat().st_size,
                          "url": f"/api/email-video/file/{f.name}"})
    return {"settings": settings(), "jobs": JOBS, "recent": files,
            "rule": "Fresh personalized video each person each non-cold email. "
                    "Cold first emails: no attachments ever."}

def _run(jid: str, name: str, text: str, topic: str, context: str):
    try:
        import email_video
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        slug = re.sub(r"[^A-Za-z0-9]+", "-", name).strip("-").lower() or "person"
        out = OUT_DIR / f"{slug}-{jid}.mp4"
        info = email_video.make(name, text, topic, context, str(out), cold=False)
        info["url"] = f"/api/email-video/file/{out.name}"
        with _LOCK:
            JOBS[jid] = {"id": jid, "status": "done", "result": info}
    except Exception as e:
        with _LOCK:
            JOBS[jid] = {"id": jid, "status": "error", "error": str(e)[:500]}

def generate(body: dict):
    if body.get("cold"):
        return {"error": "COLD email: no attachments ever. Video refused."}, 403
    if not settings()["enabled"]:
        return {"error": "Email video disabled in settings"}, 403
    name = str(body.get("name", "")).strip()
    text = str(body.get("text", "")).strip()
    if not name or not text:
        return {"error": "name and text required"}, 400
    jid = uuid.uuid4().hex[:10]
    with _LOCK:
        JOBS[jid] = {"id": jid, "status": "running", "name": name,
                     "started": time.time()}
    threading.Thread(target=_run, args=(jid, name, text,
                     str(body.get("topic", "")), str(body.get("context", ""))),
                     daemon=True).start()
    return {"job_id": jid, "status": "running",
            "poll": f"/api/email-video/job/{jid}"}, 202

def job(jid: str):
    j = JOBS.get(jid)
    return (j, 200) if j else ({"error": "unknown job"}, 404)

def file_bytes(name: str):
    f = OUT_DIR / Path(name).name
    if f.exists() and f.suffix == ".mp4":
        return f.read_bytes()
    return None

PAGE = """<!doctype html><html lang=en><head><meta charset=utf-8>
<title>Valley Email Video</title>
<style>body{font-family:system-ui;background:#0b1f4a;color:#fff;margin:2rem;max-width:760px}
input,textarea{width:100%;padding:.6rem;margin:.3rem 0 1rem;border-radius:8px;border:0}
button{background:#7fd4ff;border:0;padding:.7rem 1.4rem;border-radius:8px;font-weight:700;cursor:pointer}
a{color:#7fd4ff}pre{white-space:pre-wrap;background:#122c66;padding:1rem;border-radius:8px}</style></head>
<body><h1>Valley Email Video</h1>
<p>Fresh personalized talking video per person per <b>non-cold</b> email:
only Valley mouth/jaw moves, rest of frame still, max 1 MB, 720p
(adaptive 540p/480p for very long messages). Local ComfyUI image,
Kokoro voice only, MuseTalk mouth patch, captions, GiveGigs end card.
Cold first emails never carry attachments.</p>
<label>Recipient name (exact spelling)<input id=name></label>
<label>Spoken text<textarea id=text rows=4></textarea></label>
<label>Image topic<input id=topic placeholder="resume help for a virtual assistant"></label>
<label><input type=checkbox id=enabled style="width:auto"> Enabled</label>
<p><button onclick="gen()">Generate video</button> <a href="/">Back</a> <a href="/settings">Settings Advanced</a></p>
<pre id=out>Loading status...</pre>
<script>
async function load(){const r=await fetch('/api/email-video');const j=await r.json();
document.getElementById('enabled').checked=j.settings.enabled;
document.getElementById('out').textContent=JSON.stringify(j,null,2)}
document.getElementById('enabled').onchange=async e=>{
await fetch('/api/email-video/settings',{method:'POST',headers:{'Content-Type':'application/json'},
body:JSON.stringify({enabled:e.target.checked})});load()};
async function gen(){const b={name:name.value,text:text.value,topic:topic.value,cold:false};
const r=await fetch('/api/email-video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
const j=await r.json();out.textContent=JSON.stringify(j,null,2);
if(j.job_id){const iv=setInterval(async()=>{const jr=await fetch('/api/email-video/job/'+j.job_id);
const jj=await jr.json();out.textContent=JSON.stringify(jj,null,2);
if(jj.status!=='running')clearInterval(iv)},2000)}}
load();
</script></body></html>"""
