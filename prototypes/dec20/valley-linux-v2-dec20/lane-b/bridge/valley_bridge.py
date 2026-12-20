#!/usr/bin/env python3
"""Valley kiosk bridge: loopback-only stdlib server for the Valley Linux UI.

Serves www/ at http://127.0.0.1:8765/ (the URL the existing kiosk script
already targets) and exposes a tiny, allowlisted API:

  GET  /api/health          -> {"ok": true, "mode": "live"|"demo", ...}
  GET  /api/apps            -> launcher manifest with per-app availability
  POST /api/launch {"app"}  -> launch an allowlisted app (apps.json argv only)
  GET  /api/state           -> persisted background/outfit/accessibility state
  POST /api/state {...}     -> validated, atomically persisted state update

Security posture: binds 127.0.0.1 only, no shell anywhere, client input can
only pick an app *name* from apps.json (never argv), POSTs must be same-origin
JSON with a small body cap, static serving is confined to www/. Any local
process could still call the launch endpoint, which is why the allowlist is
four fixed desktop apps and nothing else. Demo mode (--demo) never spawns.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "www"
APPS_FILE = ROOT / "apps.json"
MAX_BODY = 8192

BACKGROUNDS = ("aurora", "sunset", "forest", "midnight", "plain")
OUTFITS = ("casual", "business")
DEFAULT_STATE = {
    "background": "aurora",
    "outfit": "casual",
    "largeText": False,
    "highContrast": False,
    "reduceMotion": False,
    "captions": True,
}
MIME = {".html": "text/html; charset=utf-8", ".css": "text/css",
        ".js": "text/javascript", ".json": "application/json",
        ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp"}


def validate_state(patch, base=None):
    """Return (merged_state, error). Unknown keys and bad values are rejected."""
    state = dict(base or DEFAULT_STATE)
    if not isinstance(patch, dict):
        return None, "state must be a JSON object"
    for key, value in patch.items():
        if key not in DEFAULT_STATE:
            return None, f"unknown state key: {key}"
        if key == "background" and value not in BACKGROUNDS:
            return None, f"background must be one of {BACKGROUNDS}"
        if key == "outfit" and value not in OUTFITS:
            return None, f"outfit must be one of {OUTFITS}"
        if key not in ("background", "outfit") and not isinstance(value, bool):
            return None, f"{key} must be a boolean"
        state[key] = value
    return state, None


class Bridge:
    def __init__(self, state_dir, demo=False, apps_file=APPS_FILE, www=WWW):
        self.state_dir = Path(state_dir)
        self.demo = demo
        self.www = Path(www)
        self.lock = threading.Lock()
        self.apps = json.loads(Path(apps_file).read_text())["apps"]
        self.state = self._load_state()

    def _state_path(self):
        return self.state_dir / "state.json"

    def _load_state(self):
        try:
            raw = json.loads(self._state_path().read_text())
            state, err = validate_state(raw)
            if not err:
                return state
        except (OSError, ValueError):
            pass
        return dict(DEFAULT_STATE)

    def save_state(self, patch):
        with self.lock:
            state, err = validate_state(patch, self.state)
            if err:
                return None, err
            self.state_dir.mkdir(parents=True, exist_ok=True)
            tmp = self._state_path().with_suffix(".json.tmp")
            tmp.write_text(json.dumps(state, indent=2) + "\n")
            os.replace(tmp, self._state_path())  # atomic: power-cut safe
            self.state = state
            return dict(state), None

    def app_status(self):
        out = {}
        for name, spec in self.apps.items():
            found = next((c[0] for c in spec["candidates"] if shutil.which(c[0])), None)
            out[name] = {"label": spec["label"], "available": bool(found) or self.demo,
                         "binary": found, "fallback": spec.get("fallback")}
        return out

    def launch(self, name):
        """Launch allowlisted app by name. Returns (status, payload)."""
        if not isinstance(name, str):
            return 400, {"ok": False, "error": "app must be a string"}
        spec = self.apps.get(name)
        if spec is None:
            return 404, {"ok": False, "error": f"unknown app: {name}"}
        if self.demo:
            return 200, {"ok": True, "app": name, "mode": "demo",
                         "message": f"Demo mode: would launch {spec['label']}."}
        for argv in spec["candidates"]:
            if not shutil.which(argv[0]):
                continue
            resolved = [a.format(state=str(self.state_dir),
                                  home=str(Path.home())) for a in argv]
            try:
                subprocess.Popen(resolved, stdin=subprocess.DEVNULL,
                                 stdout=subprocess.DEVNULL,
                                 stderr=subprocess.DEVNULL, start_new_session=True)
            except OSError as exc:
                return 500, {"ok": False, "error": f"launch failed: {exc}"}
            return 200, {"ok": True, "app": name, "binary": argv[0],
                         "message": f"Opening {spec['label']}. Close it to return to Valley."}
        if spec.get("fallback"):
            return 200, {"ok": True, "app": name, "action": spec["fallback"],
                         "message": "Opening Valley settings."}
        return 503, {"ok": False, "app": name,
                     "error": f"{spec['label']} is not installed on this image."}


def make_handler(bridge):
    class Handler(BaseHTTPRequestHandler):
        server_version = "ValleyBridge/1.0"

        def log_message(self, fmt, *args):  # keep kiosk journal quiet
            if os.environ.get("VALLEY_BRIDGE_DEBUG"):
                super().log_message(fmt, *args)

        def _send(self, code, body, ctype="application/json"):
            data = body if isinstance(body, bytes) else json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def _same_origin(self):
            origin = self.headers.get("Origin")
            return origin is None or urlparse(origin).netloc == self.headers.get("Host")

        def _json_body(self):
            if "application/json" not in (self.headers.get("Content-Type") or ""):
                return None, "Content-Type must be application/json"
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                return None, "bad Content-Length"
            if length <= 0 or length > MAX_BODY:
                return None, "body size out of range"
            try:
                return json.loads(self.rfile.read(length)), None
            except ValueError:
                return None, "invalid JSON"

        def do_GET(self):
            path = urlparse(self.path).path
            if path == "/api/health":
                return self._send(200, {"ok": True,
                                        "mode": "demo" if bridge.demo else "live",
                                        "backgrounds": BACKGROUNDS, "outfits": OUTFITS})
            if path == "/api/apps":
                return self._send(200, {"ok": True, "apps": bridge.app_status()})
            if path == "/api/state":
                return self._send(200, {"ok": True, "state": bridge.state})
            if path.startswith("/api/"):
                return self._send(404, {"ok": False, "error": "unknown endpoint"})
            rel = "index.html" if path in ("/", "") else unquote(path).lstrip("/")
            target = (bridge.www / rel).resolve()
            if bridge.www.resolve() not in target.parents and target != bridge.www.resolve():
                return self._send(403, {"ok": False, "error": "forbidden"})
            if not target.is_file():
                return self._send(404, {"ok": False, "error": "not found"})
            return self._send(200, target.read_bytes(),
                              MIME.get(target.suffix, "application/octet-stream"))

        def do_POST(self):
            path = urlparse(self.path).path
            if not self._same_origin():
                return self._send(403, {"ok": False, "error": "cross-origin POST refused"})
            body, err = self._json_body()
            if err:
                return self._send(400, {"ok": False, "error": err})
            if path == "/api/launch":
                if not isinstance(body, dict) or set(body) != {"app"}:
                    return self._send(400, {"ok": False,
                                            "error": 'body must be exactly {"app": "<name>"}'})
                code, payload = bridge.launch(body["app"])
                return self._send(code, payload)
            if path == "/api/state":
                state, err = bridge.save_state(body)
                if err:
                    return self._send(400, {"ok": False, "error": err})
                return self._send(200, {"ok": True, "state": state})
            return self._send(404, {"ok": False, "error": "unknown endpoint"})

    return Handler


def serve(port=8765, state_dir=None, demo=False):
    state_dir = state_dir or os.environ.get(
        "VALLEY_STATE_DIR", str(Path.home() / ".local/state/valley-kiosk"))
    bridge = Bridge(state_dir, demo=demo)
    httpd = ThreadingHTTPServer(("127.0.0.1", port), make_handler(bridge))
    print(f"valley-bridge listening on http://127.0.0.1:{port}/ "
          f"({'demo' if demo else 'live'} mode, state={state_dir})", flush=True)
    return httpd


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--port", type=int, default=int(os.environ.get("VALLEY_PORT", "8765")))
    ap.add_argument("--state-dir", default=None)
    ap.add_argument("--demo", action="store_true",
                    help="simulate app launches; spawn nothing (for desktop preview)")
    args = ap.parse_args(argv)
    try:
        serve(args.port, args.state_dir, args.demo).serve_forever()
    except KeyboardInterrupt:
        return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
