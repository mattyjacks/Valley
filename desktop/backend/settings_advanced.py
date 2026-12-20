#!/usr/bin/env python3
"""Valley Forever Settings Advanced: lightweight, permission-first.

Persisted toggles (settings-advanced.json beside app.py):
 cleanup permissions, Supabase-first cloud upload help, backup options,
 swarm/commune donated storage quota + target free space, resource mode
 link, wake word, master mode, automation consent.
Secrets are NEVER stored here: Supabase key comes from env only
(VALLEY_SUPABASE_KEY or SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY).
Nothing deletes/uploads without explicit toggles + confirm.
"""
from __future__ import annotations
import json, os, re, shutil, subprocess, sys, threading, time, urllib.request, urllib.error
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
CONFIG = Path(os.environ.get("VALLEY_SETTINGS_FILE", APP_DIR / "settings-advanced.json"))
QUEUE = APP_DIR / "cloud-upload-queue.jsonl"
WAKE_DIR = Path(os.environ.get("VALLEY_WAKE_DIR", r"C:\AI\valley-wake"))
MASTER_DIR = Path(os.environ.get("VALLEY_MASTER_DIR", r"C:\AI\valley-master"))

DEFAULTS = {
 "cleanup": {"allow_scan": True, "allow_delete": False, "require_confirm": True,
   "auto_select_cache_temp": True, "include_large": True, "include_duplicates": True,
   "mobile_guidance": True, "auto_delete_cache_temp": False, "auto_interval_hours": 24,
   "target_free_gb": 50},
 "cloud": {"upload_help": True, "provider": "supabase", "supabase_url": "",
   "supabase_bucket": "valley-backups", "require_confirm": True,
   "max_file_mb": 500, "fallback_providers": ["google-drive", "givegigs"]},
 "backup": {"enabled": False, "destination": "supabase", "schedule": "manual",
   "include_settings": True, "include_memory": True, "include_projects": False,
   "retention_days": 30, "require_confirm": True},
 "swarm": {"commune_enabled": False, "donate_storage": False, "donated_quota_gb": 10,
   "donated_pct_max": 5, "target_free_gb": 50, "share_idle_cpu": False,
   "share_idle_gpu": False, "node_name": "matt-pc"},
 # Wake ack: little happy "Yes sir?" variants, Kokoro Heart local, cached,
 # random rotation no repeat, each varied pitch/speed/pause/punctuation.
 # Address: "sir" is the business/public default. Private titles
 # (master, slave, god, ma'am, mommy, daddy, custom) are opt-in only.
 "wake": {"enabled": True, "phrase": "Valley",
   "default_voice_prompt": "Yes, sir?",
   "voice_prompt_variants": ['Yes, sir?', 'Yes sir!', 'Yes... sir?', 'Mm-hm, yes sir?', 'Yes sir, go ahead?', 'Oh, yes sir?', 'Yes, yes sir?', 'Yes sir...?', "Yes sir, I'm listening?", 'Well, yes sir?', 'Yes sir?!', 'Yes, sir, yes?', 'Mm, yes sir?', 'Yes sir, what shall we do?', 'Yes sir, tell me?', 'Oh yes, sir?', "Yes sir, I'm here?", 'Yes... yes sir?', 'Yes sir, ready when you are?', 'Yes sir, hmm?', 'Yes, sir! Go ahead?', 'Yes sir, at your service?', "Yes sir, what's next?", 'Yes sir?'],
   "rotate_variants": True,
   "address_title": "sir", "custom_address": "",
   "private_titles_opt_in": False,
   # Speaker recognition: local embeddings only, per-person consent.
   # Private titles only when the owner is confidently alone; guest
   # present / multiple speakers / uncertainty -> sir or guest name.
   "speaker_recognition": {"enabled": True, "owner_name": "Matt",
     "owner_alone_threshold": 0.88, "guest_name_address": True}},
 "master": {"enabled": False, "require_matt_approval": True},
 "automation": {"enabled": False, "browser_automation": False,
   "games_tester": True, "scheduled_cleanup": False},
 # Admin is OFF by default (least privilege). It can only be turned on via
 # admin_enable() after informed-consent acknowledgement, which triggers
 # the Windows UAC prompt at that moment and no earlier. Saving settings
 # can never silently enable it (see _clamp).
 "admin": {"enabled": False, "acknowledged": False, "enabled_at": None},
}
_lock = threading.Lock()

def _merge(base, over):
    out = dict(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out

def load():
    try:
        return _merge(DEFAULTS, json.loads(CONFIG.read_text(encoding="utf-8")))
    except Exception:
        return json.loads(json.dumps(DEFAULTS))

def save(cfg):
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    CONFIG.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    return cfg

def _clamp(cfg):
    c = cfg["cleanup"]; c["target_free_gb"] = max(1, min(2000, float(c.get("target_free_gb", 50))))
    c["auto_interval_hours"] = max(1, min(168, int(c.get("auto_interval_hours", 24))))
    if c.get("auto_delete_cache_temp"):
        c["allow_delete"] = True  # auto permission implies delete permission, still cache/temp only
    s = cfg["swarm"]
    s["donated_quota_gb"] = max(0, min(4000, float(s.get("donated_quota_gb", 10))))
    s["donated_pct_max"] = max(0, min(50, float(s.get("donated_pct_max", 5))))
    s["target_free_gb"] = max(1, min(2000, float(s.get("target_free_gb", 50))))
    cl = cfg["cloud"]
    if cl.get("provider") not in ("supabase", "google-drive", "givegigs", "local"):
        cl["provider"] = "supabase"
    cl["max_file_mb"] = max(1, min(5000, int(cl.get("max_file_mb", 500))))
    b = cfg["backup"]
    if b.get("schedule") not in ("manual", "daily", "weekly"): b["schedule"] = "manual"
    if b.get("destination") not in ("supabase", "google-drive", "local"): b["destination"] = "supabase"
    b["retention_days"] = max(1, min(3650, int(b.get("retention_days", 30))))
    cfg["master"]["require_matt_approval"] = True  # locked safety gate
    w = cfg.setdefault("wake", {})
    _private = {"master", "slave", "god", "ma'am", "mommy", "daddy", "custom"}
    _title = str(w.get("address_title") or "sir").strip().lower()
    if _title not in _private and _title != "sir":
        _title = "sir"
    if _title in _private and not w.get("private_titles_opt_in"):
        _title = "sir"  # private titles opt-in only; business default sir
    w["address_title"] = _title
    w["private_titles_opt_in"] = bool(w.get("private_titles_opt_in"))
    w["custom_address"] = re.sub(r"[^A-Za-z' -]", "",
        str(w.get("custom_address") or "")).strip()[:24]
    if "valley" in w["custom_address"].lower():
        w["custom_address"] = ""
    w["default_voice_prompt"] = re.sub(r"\s+", " ",
        str(w.get("default_voice_prompt") or "Yes, sir?")).strip()[:80] or "Yes, sir?"
    if "valley" in w["default_voice_prompt"].lower():
        w["default_voice_prompt"] = "Yes, sir?"  # never speak the wake word
    _vars, _seen = [], set()
    for _raw in (w.get("voice_prompt_variants") or [])[:40]:
        _t = re.sub(r"\s+", " ", str(_raw)).strip()[:80]
        if _t and "valley" not in _t.lower() and _t.lower() not in _seen:
            _seen.add(_t.lower()); _vars.append(_t)
    w["voice_prompt_variants"] = _vars or list(DEFAULTS["wake"]["voice_prompt_variants"])
    w["rotate_variants"] = bool(w.get("rotate_variants", True))
    _spk = w.setdefault("speaker_recognition", {})
    _spk["enabled"] = bool(_spk.get("enabled", True))
    _spk["owner_name"] = re.sub(r"[^A-Za-z' -]", "",
        str(_spk.get("owner_name") or "Matt")).strip()[:40] or "Matt"
    try:
        _spk["owner_alone_threshold"] = min(0.97, max(0.70,
            float(_spk.get("owner_alone_threshold") or 0.88)))
    except Exception:
        _spk["owner_alone_threshold"] = 0.88
    _spk["guest_name_address"] = bool(_spk.get("guest_name_address", True))
    # Admin enable is proof-gated: only a UAC-elevated helper proof file can
    # make enabled true. A settings save alone never elevates or enables.
    proof = _admin_proof()
    cfg.setdefault("admin", {})["enabled"] = bool(proof.get("elevated")) and bool(cfg["admin"].get("enabled"))
    cfg["cleanup"]["require_confirm"] = True if not cfg["cleanup"].get("auto_delete_cache_temp") else cfg["cleanup"].get("require_confirm", True)
    return cfg

def update(body):
    with _lock:
        cfg = _clamp(_merge(load(), body or {}))
        save(cfg)
    apply_wake_master(cfg)
    return status()

def disk():
    try:
        u = shutil.disk_usage(str(APP_DIR.anchor or "/"))
        return {"total_gb": round(u.total/1e9, 1), "used_gb": round(u.used/1e9, 1),
                "free_gb": round(u.free/1e9, 1)}
    except Exception as e:
        return {"error": str(e)}

def free_space_plan():
    cfg = load(); d = disk()
    target = max(cfg["cleanup"]["target_free_gb"], cfg["swarm"]["target_free_gb"])
    free = d.get("free_gb", 0)
    need = max(0.0, round(target - free, 2))
    donated = 0.0
    if cfg["swarm"]["commune_enabled"] and cfg["swarm"]["donate_storage"]:
        pct_cap = d.get("total_gb", 0) * cfg["swarm"]["donated_pct_max"] / 100
        # never donate into the target-free reserve
        donated = round(max(0.0, min(cfg["swarm"]["donated_quota_gb"], pct_cap, free - target)), 2)
    return {"disk": d, "target_free_gb": target, "need_to_free_gb": need,
            "donated_quota_gb": donated, "commune_enabled": cfg["swarm"]["commune_enabled"],
            "note": "Donated storage never eats the target-free reserve. Cleanup selects cache/temp first."}

def wake_status():
    st = {}
    try: st = json.loads((WAKE_DIR / "status.json").read_text(encoding="utf-8"))
    except Exception: pass
    return {"dir": str(WAKE_DIR), "exists": WAKE_DIR.exists(),
            "muted": (WAKE_DIR / "mute.flag").exists(), "status": st}

def master_status():
    st = {}
    try: st = json.loads((MASTER_DIR / "master-state.json").read_text(encoding="utf-8"))
    except Exception: pass
    return {"dir": str(MASTER_DIR), "exists": MASTER_DIR.exists(), "state": st}

def apply_wake_master(cfg=None):
    cfg = cfg or load(); notes = []
    try:
        if WAKE_DIR.exists():
            flag = WAKE_DIR / "mute.flag"
            if cfg["wake"]["enabled"] and flag.exists(): flag.unlink(); notes.append("wake unmuted")
            if not cfg["wake"]["enabled"] and not flag.exists():
                flag.write_text("muted by Settings Advanced\n"); notes.append("wake muted")
    except Exception as e: notes.append(f"wake toggle failed: {e}")
    # Master start/stop only via its own bats, only on explicit toggle change call
    return notes

def master_toggle(enabled):
    bat = MASTER_DIR / ("master-start.bat" if enabled else "master-stop.bat")
    if not bat.exists():
        return {"ok": False, "error": f"{bat} not found"}, 404
    try:
        r = subprocess.run(["cmd", "/c", str(bat)], capture_output=True, text=True, timeout=30)
        return {"ok": r.returncode == 0, "stdout": r.stdout[-500:], "stderr": r.stderr[-500:],
                "master": master_status()}, 200 if r.returncode == 0 else 500
    except Exception as e:
        return {"ok": False, "error": str(e)}, 500

def supabase_env():
    url = (load()["cloud"].get("supabase_url") or os.environ.get("VALLEY_SUPABASE_URL")
           or os.environ.get("SUPABASE_URL") or "").rstrip("/")
    key = (os.environ.get("VALLEY_SUPABASE_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
           or os.environ.get("SUPABASE_ANON_KEY") or "")
    return url, bool(key)

def status():
    cfg = load(); url, has_key = supabase_env()
    return {"settings": cfg, "disk": disk(), "free_space": free_space_plan(),
            "wake": wake_status(), "master": master_status(),
            "supabase": {"url_configured": bool(url), "key_in_env": has_key,
                         "bucket": cfg["cloud"]["supabase_bucket"],
                         "note": "Key from env only, never stored in settings."},
            "admin": admin_status(), "config_file": str(CONFIG)}

def cloud_plan(paths, provider=None):
    cfg = load(); provider = provider or cfg["cloud"]["provider"]
    items, total, errors = [], 0, []
    for raw in paths or []:
        p = Path(raw)
        if not p.exists() or not p.is_file():
            errors.append({"path": raw, "error": "not a file"}); continue
        size = p.stat().st_size; total += size
        items.append({"path": str(p), "name": p.name, "bytes": size,
                      "over_limit": size > cfg["cloud"]["max_file_mb"] * 1024 * 1024})
    steps = {
      "supabase": ["Create private bucket '" + cfg["cloud"]["supabase_bucket"] + "' in Supabase Storage (once).",
                   "Set VALLEY_SUPABASE_URL + VALLEY_SUPABASE_KEY env on this PC (never in settings).",
                   "Confirm upload here; files POST to Supabase Storage REST, then verify size, then optionally clean local copy with permission."],
      "google-drive": ["Confirm, then upload via Drive connector to Valley Command Drive, verify hash, share private by default."],
      "givegigs": ["Confirm, then upload via GiveGigs API key account storage when available."],
      "local": ["Copy to local backup folder/quarantine with manifest."],
    }.get(provider, [])
    return {"provider": provider, "supabase_first": provider == "supabase",
            "items": items, "total_bytes": total, "errors": errors, "steps": steps,
            "requires_confirm": cfg["cloud"]["require_confirm"],
            "uploaded": False}

def cloud_upload(paths, confirm=False, dry_run=True, provider=None):
    cfg = load(); plan = cloud_plan(paths, provider)
    if dry_run or not confirm:
        return {**plan, "dry_run": True, "note": "Preview only. Set confirm:true and dry_run:false to upload."}, 200
    if not cfg["cloud"]["upload_help"]:
        return {"error": "cloud upload help disabled in Settings Advanced"}, 403
    if plan["provider"] != "supabase":
        # Queue for connector-assisted upload, honest: not uploaded here
        with open(QUEUE, "a", encoding="utf-8") as f:
            f.write(json.dumps({"ts": time.time(), **plan}) + "\n")
        return {**plan, "queued": True, "uploaded": False,
                "note": "Queued for connector upload; not yet uploaded."}, 202
    url, _ = supabase_env()
    key = (os.environ.get("VALLEY_SUPABASE_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
           or os.environ.get("SUPABASE_ANON_KEY") or "")
    if not url or not key:
        return {"error": "Supabase env missing: set VALLEY_SUPABASE_URL and VALLEY_SUPABASE_KEY on this PC",
                "plan": plan}, 400
    bucket = cfg["cloud"]["supabase_bucket"]; results = []
    for it in plan["items"]:
        if it["over_limit"]:
            results.append({**it, "ok": False, "error": "over max_file_mb"}); continue
        dest = f"{cfg['swarm']['node_name']}/{int(time.time())}-{it['name']}"
        req = urllib.request.Request(
            f"{url}/storage/v1/object/{bucket}/{dest}",
            data=Path(it["path"]).read_bytes(), method="POST",
            headers={"apikey": key, "Authorization": f"Bearer {key}",
                     "Content-Type": "application/octet-stream", "x-upsert": "false"})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                results.append({**it, "ok": True, "status": r.status, "dest": dest})
        except urllib.error.HTTPError as e:
            results.append({**it, "ok": False, "status": e.code, "error": e.read()[:300].decode("utf-8", "replace")})
        except Exception as e:
            results.append({**it, "ok": False, "error": str(e)})
    return {"provider": "supabase", "uploaded": any(r["ok"] for r in results),
            "results": results}, 200

def backup_plan():
    cfg = load(); b = cfg["backup"]
    include = []
    if b["include_settings"]: include.append(str(CONFIG))
    if b["include_memory"]: include.append("memory/settings export (connector-assisted)")
    if b["include_projects"]: include.append("selected project folders (choose paths in cloud upload)")
    return {"backup": b, "include": include, "destination": b["destination"],
            "supabase_first": b["destination"] == "supabase",
            "note": "Manual confirm before first run. Schedule is a setting; auto-run only when enabled + destination configured."}


# ---- Admin permissions: default OFF, least privilege, UAC only on click ----
ADMIN_BENEFITS = [
 "Clean system-wide temp/cache and other users' stale files, not just your own profile.",
 "Install or repair Valley Forever services, scheduled tasks, and firewall rules in one step.",
 "Update or remove Valley Forever files in protected folders (Program Files) without manual steps.",
 "Read disk/health details Windows hides from standard users, for better cleanup and diagnostics.",
]
ADMIN_RISKS = [
 "Anything Valley Forever runs while elevated can change or delete almost any file on this PC.",
 "A bug or a malicious file Valley is tricked into opening would inherit full admin power.",
 "Admin actions bypass protections that normally stop accidental system damage.",
 "You should only enable this on a PC you own, and turn it off when you no longer need it.",
]
ADMIN_PROOF = APP_DIR / "admin-proof.json"

def is_elevated():
    if sys.platform != "win32":
        return False
    try:
        import ctypes
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False

def _admin_proof():
    try:
        return json.loads(ADMIN_PROOF.read_text(encoding="utf-8"))
    except Exception:
        return {}

def admin_status():
    cfg = load(); proof = _admin_proof()
    return {"enabled": bool(cfg["admin"].get("enabled")) and bool(proof.get("elevated")),
            "acknowledged": bool(cfg["admin"].get("acknowledged")),
            "enabled_at": cfg["admin"].get("enabled_at"),
            "process_elevated_now": is_elevated(),
            "default": "off - least privilege, standard user",
            "uac": "Windows UAC prompt appears only after you acknowledge benefits/risks and click Enable admin",
            "benefits": ADMIN_BENEFITS, "risks": ADMIN_RISKS}

def admin_enable(body):
    """Trigger UAC. Requires explicit informed consent; never silent."""
    body = body or {}
    if not body.get("acknowledged"):
        return {"ok": False, "error": "acknowledge benefits and risks first; no UAC prompt was shown"}, 400
    if not body.get("confirm"):
        return {"ok": False, "error": "confirm:true required; no UAC prompt was shown"}, 400
    if sys.platform != "win32":
        return {"ok": False, "error": "admin elevation is Windows-only"}, 400
    import ctypes
    if getattr(sys, "frozen", False):
        exe, params = sys.executable, "--valley-admin-helper"
    else:
        exe = sys.executable
        params = '"' + str(Path(__file__).resolve()) + '" --valley-admin-helper'
    # ShellExecuteW with verb "runas" is what shows the UAC prompt, now only.
    rc = ctypes.windll.shell32.ShellExecuteW(None, "runas", exe, params, str(APP_DIR), 1)
    if rc <= 32:
        return {"ok": False, "error": f"UAC declined or failed (code {rc}); admin stays off",
                "admin": admin_status()}, 403
    # Helper writes proof after elevation; poll briefly.
    for _ in range(60):
        if _admin_proof().get("elevated"):
            break
        time.sleep(0.5)
    if not _admin_proof().get("elevated"):
        return {"ok": False, "error": "elevation not confirmed; admin stays off",
                "admin": admin_status()}, 403
    with _lock:
        cfg = load(); cfg["admin"] = {"enabled": True, "acknowledged": True,
                                      "enabled_at": time.strftime("%Y-%m-%dT%H:%M:%S")}
        save(_clamp(cfg))
    return {"ok": True, "admin": admin_status()}, 200

def admin_disable():
    """Turn admin off. No UAC needed to give up privilege."""
    try: ADMIN_PROOF.unlink()
    except Exception: pass
    with _lock:
        cfg = load(); cfg["admin"] = {"enabled": False, "acknowledged": False, "enabled_at": None}
        save(cfg)
    return {"ok": True, "admin": admin_status(),
            "note": "Admin off. If this process is still elevated, restart Valley Forever to drop privilege."}, 200

def _admin_helper_main():
    # Runs only after the user approves the UAC prompt. Writes proof, exits.
    if is_elevated():
        ADMIN_PROOF.write_text(json.dumps({"elevated": True, "user": os.environ.get("USERNAME", ""),
                                           "at": time.strftime("%Y-%m-%dT%H:%M:%S")}), encoding="utf-8")
        return 0
    return 1

if __name__ == "__main__" and "--valley-admin-helper" in sys.argv:
    raise SystemExit(_admin_helper_main())

SETTINGS_HTML = """<!doctype html><html lang=en><head><meta charset=utf-8>
<title>Valley Forever Settings Advanced</title><meta name=viewport content="width=device-width,initial-scale=1">
<style>body{background:#0b0e1a;color:#fff;font-family:system-ui;margin:0;padding:24px;max-width:900px}
.card{background:#141a33;border:1px solid #2a3566;border-radius:16px;padding:16px;margin:12px 0}
button{background:#ff2e88;color:#fff;border:0;border-radius:999px;padding:10px 18px;cursor:pointer;margin:4px}
input,select,textarea{background:#0b0e1a;color:#fff;border:1px solid #2a3566;border-radius:8px;padding:8px}
label{display:block;margin:8px 0}a{color:#37e0ff}pre{white-space:pre-wrap}</style></head><body>
<h1>SETTINGS - ADVANCED</h1><p><a href="/">Valley</a> <a href="/cleanup">Cleanup</a> <a href="/games">Games</a> <a href="/pwa">Light PWA</a></p>
<div class=card><h2>Cleanup permissions</h2>
<label><input type=checkbox id=allow_scan> Allow scan</label>
<label><input type=checkbox id=allow_delete> Allow delete (Recycle Bin / quarantine, exact items)</label>
<label><input type=checkbox id=auto_delete> Auto-delete cache/temp only (permission; never large/duplicates)</label>
<label>Auto interval hours <input type=number id=auto_hours min=1 max=168></label>
<label>Target free space GB <input type=number id=target_free min=1></label>
<button onclick="save()">Save settings</button> <button onclick="autoClean(true)">Auto-clean dry run</button>
<button onclick="autoClean(false)">Auto-clean now (confirm)</button></div>
<div class=card><h2>Cloud upload help (Supabase first)</h2>
<label>Provider <select id=provider><option>supabase</option><option>google-drive</option><option>givegigs</option><option>local</option></select></label>
<label>Supabase URL <input id=sb_url placeholder="https://PROJECT.supabase.co" size=40></label>
<label>Bucket <input id=sb_bucket></label>
<p>Key stays in env VALLEY_SUPABASE_KEY, never saved here.</p>
<textarea id=paths rows=3 cols=70 placeholder="One local file path per line"></textarea><br>
<button onclick="cloud(true)">Upload plan</button><button onclick="cloud(false)">Upload confirmed</button></div>
<div class=card><h2>Backup options</h2>
<label><input type=checkbox id=backup_enabled> Backup enabled</label>
<label>Destination <select id=backup_dest><option>supabase</option><option>google-drive</option><option>local</option></select></label>
<label>Schedule <select id=backup_sched><option>manual</option><option>daily</option><option>weekly</option></select></label>
<label>Retention days <input type=number id=retention></label></div>
<div class=card><h2>Swarm / commune donated storage</h2>
<label><input type=checkbox id=commune> Commune enabled</label>
<label><input type=checkbox id=donate> Donate storage</label>
<label>Donated quota GB <input type=number id=quota></label>
<label>Max % of disk <input type=number id=quota_pct></label>
<label>Keep target free GB <input type=number id=swarm_free></label></div>
<div class=card><h2>Admin permissions (off by default)</h2>
<p>Valley Forever runs as a standard user (least privilege). Admin is optional.
Turning it on shows the Windows administrator (UAC) prompt - only when you click Enable below, never silently, never at startup or install.</p>
<h3>Benefits</h3><ul id=admin_benefits></ul><h3>Risks</h3><ul id=admin_risks></ul>
<p id=admin_state>loading</p>
<label><input type=checkbox id=admin_ack> I understand the benefits and risks above, and I own this PC</label>
<button id=admin_enable disabled onclick="adminEnable()">Enable admin permissions (Windows will prompt)</button>
<button onclick="adminDisable()">Disable admin</button></div>
<div class=card><h2>Resource modes</h2><p>Heavyweight local / Middleweight 50% / Light cloud.</p>
<button onclick="mode('heavyweight')">Heavyweight</button><button onclick="mode('middleweight')">Middleweight</button><button onclick="mode('light')">Light cloud</button></div>
<div class=card><h2>Wake / Master / Automation</h2>
<label><input type=checkbox id=wake> Wake word enabled</label>
<h3>Default voice prompt (wake acknowledgement)</h3>
<p>A little happy question inviting your prompt, Kokoro Heart local, cached,
random rotation with no repeat. Each variant differs slightly in pitch, speed,
pause, and punctuation. The wake word itself is never spoken.</p>
<label>Default voice prompt <input id=voice_prompt size=40></label>
<label>Variants, one per line<br>
<textarea id=voice_variants rows=10 cols=60></textarea></label>
<label><input type=checkbox id=rotate_variants> Rotate variants (no repeat until all played)</label>
<label>Address title <select id=address_title>
<option value=sir>sir (business / public default)</option>
<option value=master>master (private, opt-in)</option>
<option value=slave>slave (private, opt-in)</option>
<option value=god>God (private, opt-in)</option>
<option value="ma'am">ma'am (private, opt-in)</option>
<option value=mommy>mommy (private, opt-in)</option>
<option value=daddy>daddy (private, opt-in)</option>
<option value=custom>custom (private, opt-in)</option></select></label>
<label>Custom address <input id=custom_address size=24 placeholder="only if custom chosen"></label>
<h3>Speaker recognition (local, consent-first)</h3>
<p>Voice embeddings only, stored on this PC, never raw audio. Enroll each
person with their consent: <code>python enroll_speaker.py --name Matt --role owner</code>
in the wake folder. Private titles are used only when the owner is
confidently alone. A guest present, multiple speakers, a non-owner, or any
uncertainty fails safe to sir, or a confidently identified enrolled guest's
name. Never a private title with guests.</p>
<label><input type=checkbox id=spk_enabled> Speaker recognition enabled</label>
<label>Owner name <input id=spk_owner size=20></label>
<label>Owner-alone confidence threshold <input type=number id=spk_threshold min=0.70 max=0.97 step=0.01></label>
<label><input type=checkbox id=spk_guest_name> Address a single enrolled guest by name</label>
<label><input type=checkbox id=private_opt_in> Private titles opt-in
(required for master / slave / God / ma'am / mommy / daddy / custom; without this, sir is used)</label>
<label><input type=checkbox id=master> Master mode (Matt approval always required)</label>
<label><input type=checkbox id=automation> Automation enabled</label>
<label><input type=checkbox id=browser_auto> Browser automation consent</label>
<label><input type=checkbox id=games_tester> Games tester</label></div>
<pre id=out>loading</pre>
<script>
let S;
async function load(){let r=await fetch('/api/settings');S=await r.json();let c=S.settings;
allow_scan.checked=c.cleanup.allow_scan;allow_delete.checked=c.cleanup.allow_delete;
auto_delete.checked=c.cleanup.auto_delete_cache_temp;auto_hours.value=c.cleanup.auto_interval_hours;
target_free.value=c.cleanup.target_free_gb;provider.value=c.cloud.provider;sb_url.value=c.cloud.supabase_url||'';
sb_bucket.value=c.cloud.supabase_bucket;backup_enabled.checked=c.backup.enabled;backup_dest.value=c.backup.destination;
backup_sched.value=c.backup.schedule;retention.value=c.backup.retention_days;commune.checked=c.swarm.commune_enabled;
donate.checked=c.swarm.donate_storage;quota.value=c.swarm.donated_quota_gb;quota_pct.value=c.swarm.donated_pct_max;
swarm_free.value=c.swarm.target_free_gb;wake.checked=c.wake.enabled;master.checked=c.master.enabled;
voice_prompt.value=c.wake.default_voice_prompt||'Yes, sir?';
voice_variants.value=(c.wake.voice_prompt_variants||[]).join('\n');
rotate_variants.checked=c.wake.rotate_variants!==false;
address_title.value=c.wake.address_title||'sir';custom_address.value=c.wake.custom_address||'';
private_opt_in.checked=!!c.wake.private_titles_opt_in;
let spk=c.wake.speaker_recognition||{};spk_enabled.checked=spk.enabled!==false;
spk_owner.value=spk.owner_name||'Matt';spk_threshold.value=spk.owner_alone_threshold||0.88;
spk_guest_name.checked=spk.guest_name_address!==false;
automation.checked=c.automation.enabled;browser_auto.checked=c.automation.browser_automation;games_tester.checked=c.automation.games_tester;
let a=S.admin||{};admin_benefits.innerHTML=(a.benefits||[]).map(x=>'<li>'+x+'</li>').join('');
admin_risks.innerHTML=(a.risks||[]).map(x=>'<li>'+x+'</li>').join('');
admin_state.textContent='Admin: '+(a.enabled?'ENABLED':'off (standard user)')+' | this process elevated now: '+!!a.process_elevated_now;
out.textContent=JSON.stringify(S,null,2)}
async function save(){let body={cleanup:{allow_scan:allow_scan.checked,allow_delete:allow_delete.checked,
auto_delete_cache_temp:auto_delete.checked,auto_interval_hours:+auto_hours.value,target_free_gb:+target_free.value},
cloud:{provider:provider.value,supabase_url:sb_url.value,supabase_bucket:sb_bucket.value},
backup:{enabled:backup_enabled.checked,destination:backup_dest.value,schedule:backup_sched.value,retention_days:+retention.value},
swarm:{commune_enabled:commune.checked,donate_storage:donate.checked,donated_quota_gb:+quota.value,donated_pct_max:+quota_pct.value,target_free_gb:+swarm_free.value},
wake:{enabled:wake.checked,default_voice_prompt:voice_prompt.value,
voice_prompt_variants:voice_variants.value.split('\n').map(x=>x.trim()).filter(Boolean),
rotate_variants:rotate_variants.checked,address_title:address_title.value,
custom_address:custom_address.value,private_titles_opt_in:private_opt_in.checked,
speaker_recognition:{enabled:spk_enabled.checked,owner_name:spk_owner.value,
owner_alone_threshold:+spk_threshold.value,guest_name_address:spk_guest_name.checked}},
master:{enabled:master.checked},automation:{enabled:automation.checked,browser_automation:browser_auto.checked,games_tester:games_tester.checked}};
let r=await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
out.textContent=JSON.stringify(await r.json(),null,2);load()}
async function mode(m){let r=await fetch('/api/resource-mode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:m})});out.textContent=JSON.stringify(await r.json(),null,2)}
async function autoClean(dry){let r=await fetch('/api/cleanup/auto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dry_run:dry,confirm:!dry})});out.textContent=JSON.stringify(await r.json(),null,2)}
async function cloud(dry){let ps=paths.value.split('\\n').map(x=>x.trim()).filter(Boolean);
let r=await fetch('/api/cloud-upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({paths:ps,provider:provider.value,dry_run:dry,confirm:!dry})});out.textContent=JSON.stringify(await r.json(),null,2)}
admin_ack.onchange=()=>{admin_enable.disabled=!admin_ack.checked};
async function adminEnable(){if(!admin_ack.checked)return;
 if(window.valleyAdmin){out.textContent=JSON.stringify(await window.valleyAdmin.enable(),null,2);load();return}
 let r=await fetch('/api/admin/enable',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acknowledged:true,confirm:true})});
 out.textContent=JSON.stringify(await r.json(),null,2);load()}
async function adminDisable(){if(window.valleyAdmin){out.textContent=JSON.stringify(await window.valleyAdmin.disable(),null,2);load();return}
 let r=await fetch('/api/admin/disable',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
 out.textContent=JSON.stringify(await r.json(),null,2);load()}
load();
</script></body></html>"""
