#!/usr/bin/env python3
"""Valley pose variations + speak-anything pipeline (Dec 19, 2026).

Five consistent-identity Valley poses, each able to say any fed text:
  text -> Kokoro GPU Heart (matt-pc 127.0.0.1:8778, local only)
       -> still-pose video with subtle keyframed sway (ffmpeg, 24 fps)
       -> MuseTalk 1.5 mouth repaint (C:\\AI\\MuseTalk on matt-pc)
       -> MP4 with lip-synced speech.

Animation-system prep: every pose carries keyframe metadata (idle loop,
speaking accents, blink cadence, transition) in poses.json / POSES below,
so a future rig (LivePortrait/Wan/Havok) can consume the same tracks.
Mouth motion today comes from MuseTalk audio-driven repaint; head/body
motion is the keyframed sway baked into the source clip.

Runs on matt-pc (Kokoro + MuseTalk + ffmpeg local). On the VM it can
still fetch Kokoro audio via the fast_tts tailnet proxy and build the
still video, but MuseTalk mouth sync requires matt-pc; status says so
honestly instead of faking it.

CLI:
  poses.py list
  poses.py speak --pose pose-1-neutral --text "Yes sir?" --out out.mp4
  poses.py serve [--port 8769]   # standalone pose picker page
"""
from __future__ import annotations
import argparse, json, os, shutil, subprocess, sys, threading, time, uuid
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
POSES_DIR = Path(os.environ.get("VALLEY_POSES_DIR", HERE / "poses"))
RENDERS = Path(os.environ.get("VALLEY_POSES_RENDERS", HERE / "renders"))
KOKORO = os.environ.get("KOKORO_URL", "http://127.0.0.1:8778").rstrip("/")
MUSETALK_DIR = Path(os.environ.get("MUSETALK_DIR", r"C:\AI\MuseTalk"))
MUSETALK_PYTHON = Path(os.environ.get(
    "MUSETALK_PYTHON", str(MUSETALK_DIR / ".venv" / "Scripts" / "python.exe")))
FPS = 24
SIZE = 768  # square head/shoulders; MuseTalk mouth region is 256x256

# Keyframe tracks: t in seconds within the loop, values are offsets.
# idle = breathing sway loop; speak = accent loop while talking;
# blink = [min,max] seconds between blinks for a future eyelid rig.
def _track(sway_deg, bob_px, period):
    return [
        {"t": 0.0, "head_tilt_deg": -sway_deg, "head_y_px": 0, "scale": 1.0},
        {"t": period / 2, "head_tilt_deg": sway_deg, "head_y_px": -bob_px,
         "scale": 1.012},
        {"t": period, "head_tilt_deg": -sway_deg, "head_y_px": 0,
         "scale": 1.0},
    ]

POSES = [
    {"id": "pose-1-neutral", "name": "Neutral", "emotion": "calm",
     "gesture": "none", "use": "default greeting and general speech",
     "file": "pose-1-neutral.png",
     "keyframes": {"idle": _track(0.6, 3, 4.0), "speak": _track(1.0, 5, 2.4),
                   "blink_s": [2.8, 5.5], "transition_ms": 350}},
    {"id": "pose-2-thoughtful", "name": "Thoughtful", "emotion": "thinking",
     "gesture": "hand-to-chin", "use": "considering, planning, explaining",
     "file": "pose-2-thoughtful.png",
     "keyframes": {"idle": _track(0.4, 2, 5.0), "speak": _track(0.7, 4, 3.0),
                   "blink_s": [3.5, 6.5], "transition_ms": 450}},
    {"id": "pose-3-listening", "name": "Listening", "emotion": "attentive",
     "gesture": "three-quarter-glance",
     "use": "listening, three-quarter view, green-screen keyable original",
     "file": "pose-3-listening.png",
     "keyframes": {"idle": _track(0.8, 4, 3.6), "speak": _track(1.3, 6, 2.0),
                   "blink_s": [2.5, 5.0], "transition_ms": 300}},
    {"id": "pose-4-greeting", "name": "Greeting", "emotion": "warm",
     "gesture": "wave", "use": "hellos, welcomes, first contact",
     "file": "pose-4-greeting.png",
     "keyframes": {"idle": _track(1.0, 5, 3.2), "speak": _track(1.5, 7, 1.8),
                   "blink_s": [2.2, 4.5], "transition_ms": 300}},
    {"id": "pose-5-celebrating", "name": "Celebrating", "emotion": "joyful",
     "gesture": "victory-fists", "use": "wins, milestones, good news",
     "file": "pose-5-celebrating.png",
     "keyframes": {"idle": _track(1.2, 7, 2.8), "speak": _track(1.8, 9, 1.6),
                   "blink_s": [2.0, 4.0], "transition_ms": 250}},
]
BY_ID = {p["id"]: p for p in POSES}

IDENTITY = {
    "character": "Valley Net from MattyJacks",
    "look": ("long blonde hair, glowing red eyes, black gaming headset "
             "with mic, white choker, white tank under black fishnet top"),
    "reference": "workspace/avatars/avatar-options-1797355406660101657-2-2.webp",
    "mouth": "closed, clearly visible, front-facing for MuseTalk repaint",
    "background": "dark charcoal studio, subtle red rim light",
}

def pose_path(pose_id: str) -> Path:
    p = BY_ID[pose_id]
    for ext in (".png", ".jpg", ".webp"):
        cand = POSES_DIR / (Path(p["file"]).stem + ext)
        if cand.is_file():
            return cand
    return POSES_DIR / p["file"]

def manifest() -> dict:
    return {"identity": IDENTITY, "fps": FPS, "size": SIZE,
            "poses": [{**p, "available": pose_path(p["id"]).is_file()}
                      for p in POSES]}

def musetalk_status() -> dict:
    checks = {"dir": MUSETALK_DIR.is_dir(),
              "python": MUSETALK_PYTHON.is_file(),
              "unet": (MUSETALK_DIR / "models/musetalkV15/unet.pth").is_file(),
              "config": (MUSETALK_DIR / "models/musetalkV15/musetalk.json").is_file()}
    return {"installed": all(checks.values()), "checks": checks,
            "dir": str(MUSETALK_DIR)}

def _kokoro_once(text: str) -> bytes:
    req = urllib.request.Request(
        KOKORO + "/tts", data=json.dumps({"text": text}).encode(),
        headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()

def kokoro_wav(text: str, out_wav: Path) -> dict:
    """Local Kokoro GPU Heart only; never a cloud voice.

    MuseTalk GPU runs can kill the Kokoro server (VRAM contention,
    observed Dec 19), so on connection failure restart the KokoroTTS
    scheduled task on matt-pc and retry for up to ~90 seconds."""
    t0 = time.time()
    try:
        try:
            data = _kokoro_once(text)
        except Exception:
            if os.name != "nt":
                raise
            subprocess.run(["schtasks", "/run", "/tn", "KokoroTTS"],
                           capture_output=True, timeout=30)
            deadline = time.time() + 90
            while True:
                time.sleep(5)
                try:
                    data = _kokoro_once(text)
                    break
                except Exception:
                    if time.time() > deadline:
                        raise
        if len(data) < 1000:
            raise RuntimeError("kokoro returned too little audio")
        out_wav.write_bytes(data)
        return {"route": "kokoro-gpu-heart-local",
                "ms": round((time.time() - t0) * 1000)}
    except Exception:
        for cand in [Path.home() / "workspace/kokoro-speed-dec19", HERE]:
            if (cand / "fast_tts.py").exists():
                sys.path.insert(0, str(cand))
                import fast_tts
                mp3 = str(out_wav) + ".mp3"
                info = fast_tts.make_mp3(text, mp3)
                subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", mp3,
                                str(out_wav)], check=True)
                return {"route": info.get("route", "kokoro-gpu-heart"),
                        "ms": round((time.time() - t0) * 1000)}
        raise

def probe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True).stdout.strip()
    return float(out)

def still_video(pose_id: str, duration: float, out_mp4: Path) -> dict:
    """Pose still -> 24fps clip with keyframed sway (zoompan approximation
    of the idle/speak tracks: slow push-in plus vertical bob)."""
    img = pose_path(pose_id)
    if not img.is_file():
        raise FileNotFoundError(f"pose image missing: {img}")
    frames = max(int(duration * FPS), FPS)
    vf = (f"scale={SIZE*2}:{SIZE*2}:force_original_aspect_ratio=increase,"
          f"crop={SIZE*2}:{SIZE*2},"
          f"zoompan=z='1+0.012*sin(2*PI*on/{FPS*3})'"
          f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)+6*sin(2*PI*on/{FPS*2})'"
          f":d={frames}:s={SIZE}x{SIZE}:fps={FPS},format=yuv420p")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-loop", "1", "-i", str(img),
         "-vf", vf, "-frames:v", str(frames), "-c:v", "libx264",
         "-preset", "veryfast", "-crf", "18", str(out_mp4)], check=True)
    return {"frames": frames, "fps": FPS, "size": SIZE}

def musetalk_sync(video: Path, audio: Path, work: Path,
                  bbox_shift: int = 0) -> Path:
    if not musetalk_status()["installed"]:
        raise RuntimeError("MuseTalk not installed on this machine "
                           "(mouth sync runs on matt-pc)")
    work.mkdir(parents=True, exist_ok=True)
    cfg = work / "inference.yaml"
    cfg.write_text(
        "task_0:\n"
        f'  video_path: "{str(video.resolve()).replace(chr(92), "/")}"\n'
        f'  audio_path: "{str(audio.resolve()).replace(chr(92), "/")}"\n'
        f"  bbox_shift: {bbox_shift}\n", encoding="utf-8")
    cmd = [str(MUSETALK_PYTHON), "-m", "scripts.inference",
           "--inference_config", str(cfg), "--result_dir", str(work),
           "--unet_model_path", "models/musetalkV15/unet.pth",
           "--unet_config", "models/musetalkV15/musetalk.json",
           "--version", "v15", "--fps", str(FPS),
           "--ffmpeg_path", os.environ.get(
               "FFMPEG_PATH", r"C:\ProgramData\chocolatey\bin"),
           "--use_float16"]
    proc = subprocess.run(cmd, cwd=str(MUSETALK_DIR), capture_output=True,
                          text=True, errors="replace", timeout=3600,
                          env={**os.environ, "PYTHONUTF8": "1",
                               "PYTHONIOENCODING": "utf-8"})
    (work / "musetalk.log").write_text(
        (proc.stdout or "") + "\n" + (proc.stderr or ""), encoding="utf-8")
    outs = sorted(work.rglob("*.mp4"), key=lambda p: p.stat().st_mtime,
                  reverse=True)
    if proc.returncode != 0 or not outs:
        tail = ((proc.stderr or proc.stdout or "")[-600:]).strip()
        raise RuntimeError(f"MuseTalk failed (exit {proc.returncode}). {tail}")
    return outs[0]

def speak(pose_id: str, text: str, out_mp4: Path,
          bbox_shift: int = 0) -> dict:
    """Any fed text, spoken by the chosen pose. Returns proof dict."""
    if pose_id not in BY_ID:
        raise ValueError(f"unknown pose {pose_id}; choose {sorted(BY_ID)}")
    text = " ".join(str(text).split())[:600]
    if not text:
        raise ValueError("text is empty")
    job = uuid.uuid4().hex[:10]
    work = RENDERS / f"speak-{job}"
    work.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    audio = work / "voice.wav"
    voice = kokoro_wav(text, audio)
    dur = probe_duration(audio)
    still = work / "still.mp4"
    clip = still_video(pose_id, dur + 0.4, still)
    result = {"pose": pose_id, "text": text, "voice": voice,
              "audio_seconds": round(dur, 2), "clip": clip,
              "musetalk": musetalk_status()["installed"]}
    if result["musetalk"]:
        synced = musetalk_sync(still, audio, work / "musetalk", bbox_shift)
        out_mp4.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(synced, out_mp4)
        result["mouth_sync"] = "musetalk-1.5"
    else:
        # Honest fallback: voice over swaying still, no fake mouth claim.
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(still), "-i",
             str(audio), "-c:v", "copy", "-c:a", "aac", "-shortest",
             str(out_mp4)], check=True)
        result["mouth_sync"] = "unavailable-off-matt-pc"
    result.update({"file": str(out_mp4), "bytes": out_mp4.stat().st_size,
                   "seconds": round(time.time() - t0, 1),
                   "duration": round(probe_duration(out_mp4), 2)})
    (work / "result.json").write_text(json.dumps(result, indent=2))
    return result

# ---- pose picker page (fullscreen center, DaVinci-style preview) ----
PAGE = r"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Valley Forever - Poses</title><style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;background:#0b0d12;color:#fff;font-family:Segoe UI,system-ui,sans-serif;
display:grid;grid-template-rows:auto 1fr auto;height:100vh}
header{display:flex;justify-content:space-between;align-items:center;padding:12px 20px}
h1{font-size:20px;margin:0}h1 span{color:#ff3b3b}
#stage{position:relative;display:flex;align-items:center;justify-content:center;
background:radial-gradient(60% 60% at 50% 45%,#1a1e28,#0b0d12);overflow:hidden}
#stage img,#stage video{max-height:100%;max-width:100%;object-fit:contain;
animation:sway 4s ease-in-out infinite}
@keyframes sway{0%,100%{transform:rotate(-.6deg) translateY(0) scale(1)}
50%{transform:rotate(.6deg) translateY(-4px) scale(1.012)}}
#stage:fullscreen{background:#000}
#bar{display:flex;gap:10px;padding:14px 20px;flex-wrap:wrap;align-items:center}
.thumb{width:64px;height:64px;object-fit:cover;border-radius:10px;cursor:pointer;
border:2px solid transparent;opacity:.75}
.thumb.sel{border-color:#ff3b3b;opacity:1}
input{flex:1;min-width:220px;background:#141824;border:1px solid #2a3042;color:#fff;
border-radius:10px;padding:12px;font:inherit}
button{background:#ff3b3b;color:#fff;border:0;border-radius:10px;padding:12px 18px;
font:inherit;font-weight:700;cursor:pointer}
button.ghost{background:#1c2130}
#status{width:100%;color:#9fb0d0;font-size:13px}
</style></head><body>
<header><h1>Valley <span>Forever</span> poses</h1>
<button class="ghost" onclick="toggleFs()">Fullscreen (F)</button></header>
<div id="stage"><img id="poseImg" alt="Valley">
<video id="poseVid" style="display:none" playsinline></video></div>
<div id="bar"><div id="thumbs"></div>
<input id="text" placeholder="Type anything for Valley to say..." maxlength="600">
<button onclick="speak()">Speak</button>
<div id="status">Pick a pose, type a line, Speak. Double-click stage for fullscreen.</div></div>
<script>
let poses=[],sel=null;
async function load(){const r=await fetch('/api/poses');const j=await r.json();
poses=j.poses;const t=document.getElementById('thumbs');
poses.forEach(p=>{const i=document.createElement('img');i.className='thumb';
i.src='/poses/'+p.file;i.title=p.name+' - '+p.use;i.onclick=()=>pick(p.id);
i.dataset.id=p.id;t.appendChild(i)});pick(poses[0].id)}
function pick(id){sel=id;const p=poses.find(x=>x.id===id);
document.querySelectorAll('.thumb').forEach(i=>i.classList.toggle('sel',i.dataset.id===id));
const img=document.getElementById('poseImg'),v=document.getElementById('poseVid');
v.pause();v.style.display='none';img.style.display='block';img.src='/poses/'+p.file;
img.style.animationDuration=(p.keyframes.idle.at(-1).t)+'s';
document.getElementById('status').textContent=p.name+': '+p.use}
function toggleFs(){const s=document.getElementById('stage');
document.fullscreenElement?document.exitFullscreen():s.requestFullscreen()}
document.getElementById('stage').ondblclick=toggleFs;
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='f'&&
document.activeElement.tagName!=='INPUT')toggleFs();
if(e.key==='Enter'&&document.activeElement.id==='text')speak()});
async function speak(){const text=document.getElementById('text').value.trim();
if(!text)return;const st=document.getElementById('status');
st.textContent='Kokoro voice + MuseTalk mouth sync rendering...';
const r=await fetch('/api/poses/speak',{method:'POST',
headers:{'Content-Type':'application/json'},
body:JSON.stringify({pose:sel,text})});const j=await r.json();
if(!r.ok){st.textContent='Error: '+(j.error||r.status);return}
const poll=setInterval(async()=>{const jr=await fetch('/api/poses/job/'+j.job);
const jj=await jr.json();st.textContent='Job '+jj.state+(jj.error?': '+jj.error:'');
if(jj.state==='done'){clearInterval(poll);
const img=document.getElementById('poseImg'),v=document.getElementById('poseVid');
img.style.display='none';v.style.display='block';v.src=jj.url;v.play();
st.textContent='Speaking: '+jj.result.pose+' | mouth: '+jj.result.mouth_sync+
' | '+jj.result.duration+'s'}
if(jj.state==='error')clearInterval(poll)},1500)}
load();
</script></body></html>"""

JOBS: dict = {}
LOCK = threading.Lock()

def start_speak_job(pose_id: str, text: str) -> str:
    job = uuid.uuid4().hex[:10]
    out = RENDERS / f"pose-speak-{job}.mp4"
    with LOCK:
        JOBS[job] = {"state": "running", "pose": pose_id, "text": text}
    def run():
        try:
            res = speak(pose_id, text, out)
            with LOCK:
                JOBS[job] = {"state": "done", "result": res,
                             "url": f"/poses/renders/{out.name}"}
        except Exception as e:
            with LOCK:
                JOBS[job] = {"state": "error", "error": str(e)[:800]}
    threading.Thread(target=run, daemon=True).start()
    return job

def serve(port: int = 8769):
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def send_json(self, obj, code=200):
            body = json.dumps(obj).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers(); self.wfile.write(body)
        def send_file(self, path: Path, ctype: str):
            data = path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers(); self.wfile.write(data)
        def do_GET(self):
            if self.path in ("/", "/poses"):
                body = PAGE.encode()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers(); self.wfile.write(body)
            elif self.path == "/api/poses":
                self.send_json({**manifest(),
                                "musetalk": musetalk_status()})
            elif self.path.startswith("/api/poses/job/"):
                job = self.path.rsplit("/", 1)[-1]
                with LOCK:
                    self.send_json(JOBS.get(job, {"state": "unknown"}))
            elif self.path.startswith("/poses/renders/"):
                f = RENDERS / Path(self.path).name
                self.send_file(f, "video/mp4") if f.is_file() else \
                    self.send_json({"error": "not found"}, 404)
            elif self.path.startswith("/poses/"):
                f = POSES_DIR / Path(self.path).name
                ctype = {".png": "image/png", ".jpg": "image/jpeg",
                         ".webp": "image/webp"}.get(f.suffix, "image/png")
                self.send_file(f, ctype) if f.is_file() else \
                    self.send_json({"error": "not found"}, 404)
            else:
                self.send_json({"error": "not found"}, 404)
        def do_POST(self):
            if self.path != "/api/poses/speak":
                return self.send_json({"error": "not found"}, 404)
            try:
                n = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(n) or b"{}")
                job = start_speak_job(str(body.get("pose", "")),
                                      str(body.get("text", "")))
                self.send_json({"job": job, "state": "running"})
            except Exception as e:
                self.send_json({"error": str(e)[:400]}, 400)
    print(f"Valley poses picker: http://127.0.0.1:{port}/poses")
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()

def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    s = sub.add_parser("speak")
    s.add_argument("--pose", required=True)
    s.add_argument("--text", required=True)
    s.add_argument("--out", required=True)
    s.add_argument("--bbox-shift", type=int, default=0)
    v = sub.add_parser("serve"); v.add_argument("--port", type=int, default=8769)
    a = ap.parse_args()
    if a.cmd == "list":
        print(json.dumps({**manifest(), "musetalk": musetalk_status()},
                         indent=2))
    elif a.cmd == "speak":
        print(json.dumps(speak(a.pose, a.text, Path(a.out), a.bbox_shift),
                         indent=2))
    else:
        serve(a.port)

if __name__ == "__main__":
    main()
