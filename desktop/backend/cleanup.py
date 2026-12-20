#!/usr/bin/env python3
"""Valley Forever cleanup: preview-first, approval-gated, recycle/quarantine.

Scan caches/temp/duplicates/large files. NOTHING is deleted by scanning.
Apply requires: a plan_id from a scan, explicit item_ids, confirm=true,
and dry_run=false. Default dry_run=true. Real apply moves to the Windows
Recycle Bin (shell32) or, elsewhere/fallback, a quarantine folder with a
restore manifest. Large files and duplicates are never auto-selected.
"""
from __future__ import annotations
import hashlib, json, os, shutil, sys, time, uuid
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
QUARANTINE = APP_DIR / "cleanup-quarantine"
PLANS = {}  # plan_id -> {items:{id:item}, created}
MAX_ITEMS = 500
LARGE_BYTES = 500 * 1024 * 1024
DUP_MIN_BYTES = 10 * 1024 * 1024
TEMP_MIN_AGE_S = 3600  # never touch temp files younger than 1h (in use)

DENY_PARTS = {"windows", "system32", "program files", "program files (x86)",
              "programdata", "$recycle.bin", "system volume information"}

def _denied(p: Path) -> bool:
    parts = {x.lower() for x in p.parts}
    if parts & DENY_PARTS:
        return True
    try:
        if APP_DIR in p.resolve().parents or p.resolve() == APP_DIR:
            return True
    except Exception:
        return True
    return p.is_symlink()

def default_roots():
    home = Path.home()
    roots = []
    for env in ("TEMP", "TMP"):
        if os.environ.get(env):
            roots.append(("temp", Path(os.environ[env])))
    if sys.platform.startswith("win"):
        local = Path(os.environ.get("LOCALAPPDATA", home / "AppData/Local"))
        roots += [("temp", local / "Temp"),
                  ("cache", local / "pip" / "Cache"),
                  ("cache", local / "npm-cache"),
                  ("cache", home / ".cache"),
                  ("large", home / "Downloads"),
                  ("large", home / "Desktop"),
                  ("large", home / "Documents"),
                  ("large", home / "Videos")]
    else:
        roots += [("temp", Path("/tmp")), ("cache", home / ".cache"),
                  ("large", home / "Downloads")]
    seen, out = set(), []
    for kind, r in roots:
        if str(r) not in seen and r.exists():
            seen.add(str(r)); out.append((kind, r))
    return out

def _item(path, category, reason, auto):
    st = path.stat()
    iid = hashlib.sha256(str(path).encode()).hexdigest()[:16]
    return {"id": iid, "path": str(path), "name": path.name,
            "bytes": st.st_size, "category": category, "reason": reason,
            "age_days": round((time.time() - st.st_mtime) / 86400, 1),
            "auto_selected": auto}

def _hash_file(p: Path, limit=None):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        read = 0
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk); read += len(chunk)
            if limit and read >= limit:
                break
    return h.hexdigest()

def scan(roots=None, max_items=MAX_ITEMS, large_bytes=LARGE_BYTES):
    """roots: optional list of {kind,path} for tests/custom. Returns preview plan."""
    if roots:
        root_list = [(r.get("kind", "large"), Path(r["path"])) for r in roots]
    else:
        root_list = default_roots()
    items, scanned, errors = [], 0, []
    dup_candidates = {}  # (size, partial_hash) -> [paths]
    now = time.time()
    for kind, root in root_list:
        if not root.exists() or _denied(root):
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames
                           if d.lower() not in DENY_PARTS
                           and not (Path(dirpath) / d).is_symlink()]
            for name in filenames:
                if len(items) >= max_items:
                    break
                p = Path(dirpath) / name
                try:
                    if _denied(p):
                        continue
                    st = p.stat(); scanned += 1
                    if kind in ("temp", "cache"):
                        if now - st.st_mtime < TEMP_MIN_AGE_S:
                            continue
                        items.append(_item(p, kind,
                            f"{kind} file older than 1 hour", True))
                    else:
                        if st.st_size >= large_bytes:
                            items.append(_item(p, "large",
                                f"large file >= {large_bytes//(1024*1024)} MB, review manually",
                                False))
                        if st.st_size >= DUP_MIN_BYTES:
                            key = (st.st_size, _hash_file(p, limit=1024*1024))
                            dup_candidates.setdefault(key, []).append(p)
                except Exception as e:
                    errors.append({"path": str(p), "error": str(e)})
    # duplicates: full-hash confirm, keep newest, flag the rest (never auto)
    for (size, _), paths in dup_candidates.items():
        if len(paths) < 2:
            continue
        by_hash = {}
        for p in paths:
            try:
                by_hash.setdefault(_hash_file(p), []).append(p)
            except Exception:
                pass
        for group in by_hash.values():
            if len(group) < 2:
                continue
            group.sort(key=lambda x: x.stat().st_mtime, reverse=True)
            keep = group[0]
            for p in group[1:]:
                existing = next((i for i in items if i["path"] == str(p)), None)
                if existing:
                    existing["category"] = "duplicate"
                    existing["reason"] = f"identical to newer copy kept: {keep}"
                    existing["auto_selected"] = False
                elif len(items) < max_items:
                    items.append(_item(p, "duplicate",
                        f"identical to newer copy kept: {keep}", False))
    items.sort(key=lambda i: -i["bytes"])
    plan_id = uuid.uuid4().hex[:12]
    PLANS[plan_id] = {"items": {i["id"]: i for i in items}, "created": now}
    by_cat = {}
    for i in items:
        c = by_cat.setdefault(i["category"], {"count": 0, "bytes": 0})
        c["count"] += 1; c["bytes"] += i["bytes"]
    return {"plan_id": plan_id, "dry_run": True, "scanned_files": scanned,
            "items": items, "by_category": by_cat,
            "total_bytes": sum(i["bytes"] for i in items),
            "auto_selected_bytes": sum(i["bytes"] for i in items if i["auto_selected"]),
            "errors": errors[:20],
            "next_step": "Review preview. To clean: POST /api/cleanup/apply "
                         "{plan_id, item_ids:[...], confirm:true, dry_run:false}. "
                         "Without confirm and dry_run:false nothing is touched."}

def _recycle_windows(p: Path) -> bool:
    """Move to Recycle Bin via shell32 SHFileOperationW. Windows only."""
    try:
        import ctypes
        from ctypes import wintypes
        class SHFILEOPSTRUCTW(ctypes.Structure):
            _fields_ = [("hwnd", wintypes.HWND), ("wFunc", wintypes.UINT),
                        ("pFrom", wintypes.LPCWSTR), ("pTo", wintypes.LPCWSTR),
                        ("fFlags", wintypes.WORD), ("fAnyOperationsAborted", wintypes.BOOL),
                        ("hNameMappings", wintypes.LPVOID), ("lpszProgressTitle", wintypes.LPCWSTR)]
        FO_DELETE, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_SILENT = 3, 0x40, 0x10, 0x4
        op = SHFILEOPSTRUCTW(None, FO_DELETE, str(p) + "\0\0", None,
                             FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT,
                             False, None, None)
        return ctypes.windll.shell32.SHFileOperationW(ctypes.byref(op)) == 0 and not p.exists()
    except Exception:
        return False

def _quarantine(p: Path, plan_id: str) -> str:
    dest_dir = QUARANTINE / plan_id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / p.name
    n = 1
    while dest.exists():
        dest = dest_dir / f"{p.stem}-{n}{p.suffix}"; n += 1
    shutil.move(str(p), str(dest))
    manifest = dest_dir / "manifest.json"
    entries = json.loads(manifest.read_text()) if manifest.exists() else []
    entries.append({"from": str(p), "to": str(dest), "at": time.time()})
    manifest.write_text(json.dumps(entries, indent=2))
    return str(dest)

def apply(plan_id, item_ids, confirm=False, dry_run=True):
    if plan_id not in PLANS:
        return {"error": "unknown plan_id, run a fresh scan first"}, 404
    if not item_ids:
        return {"error": "item_ids required, pick from the preview"}, 400
    plan = PLANS[plan_id]["items"]
    chosen = [plan[i] for i in item_ids if i in plan]
    missing = [i for i in item_ids if i not in plan]
    if dry_run or not confirm:
        return {"dry_run": True, "would_clean": chosen, "missing_ids": missing,
                "would_free_bytes": sum(i["bytes"] for i in chosen),
                "note": "Nothing touched. Approval = confirm:true AND dry_run:false."}, 200
    results, freed = [], 0
    for i in chosen:
        p = Path(i["path"])
        try:
            if _denied(p):
                results.append({**i, "result": "refused: protected path"}); continue
            if not p.exists():
                results.append({**i, "result": "already gone"}); continue
            if sys.platform.startswith("win") and _recycle_windows(p):
                results.append({**i, "result": "moved to Recycle Bin"})
            else:
                dest = _quarantine(p, plan_id)
                results.append({**i, "result": f"quarantined to {dest} (restore via manifest)"})
            freed += i["bytes"]
        except Exception as e:
            results.append({**i, "result": f"failed: {e}"})
    return {"dry_run": False, "cleaned": results, "freed_bytes": freed,
            "missing_ids": missing,
            "restore": "Windows: Recycle Bin. Quarantine: cleanup-quarantine/<plan_id>/manifest.json"}, 200

MOBILE = {
  "honest_limits": [
    "A PWA/web page cannot scan or delete files on a phone. Android and iOS sandbox browsers: no file-system walk, no cache clearing for other apps, no background cleanup. Any app claiming otherwise is misleading.",
    "File System Access API is desktop-Chromium only and user-picked files only. It does not exist for phone-wide cleanup.",
    "What Valley can do on mobile: guide step by step, estimate what to look for, and clean files you explicitly pick/share into the PWA (analysis only, you delete in Files/Photos).",
  ],
  "android_steps": [
    "Settings > Storage: see what is eating space (Apps, Images, Videos, Trash).",
    "Settings > Apps > (big app) > Storage > Clear cache. Clear cache only, never Clear storage unless you want logouts/data loss.",
    "Files by Google > Clean: junk files, duplicate files, large files, screenshots, backed-up photos. Review every preview before delete.",
    "Google Photos > Library > Trash: empty trash to actually reclaim space. Check duplicate/burst photos and large videos.",
    "Downloads folder: old installers (.apk), PDFs, videos. WhatsApp/Telegram media folders are usually the biggest hidden pile.",
  ],
  "ios_steps": [
    "Settings > General > iPhone Storage: recommendations first (offload unused apps, review large attachments).",
    "Photos > Albums > Duplicates: merge duplicates. Recently Deleted: empty to reclaim.",
    "Messages large attachments: iPhone Storage > Messages > review videos/photos.",
    "Safari cache: Settings > Safari > Clear History and Website Data (logs you out of sites).",
    "Files app > Downloads and On My iPhone: old PDFs/zips/videos.",
  ],
  "api": "GET /api/cleanup/mobile returns this. PC: POST /api/cleanup/scan then POST /api/cleanup/apply with approval.",
}

CLEANUP_HTML = """<!doctype html><html lang=en><head><meta charset=utf-8>
<title>Valley Forever Cleanup</title><meta name=viewport content="width=device-width,initial-scale=1">
<style>body{background:#0b0e1a;color:#fff;font-family:system-ui;margin:0;padding:24px}
.card{background:#141a33;border:1px solid #2a3566;border-radius:16px;padding:16px;margin:12px 0}
button{background:#ff2e88;color:#fff;border:0;border-radius:999px;padding:12px 20px;cursor:pointer;min-height:48px}
button.safe{background:#1d7a4f} a{color:#37e0ff} pre{white-space:pre-wrap;word-break:break-all}
label{display:block;padding:8px 0;border-bottom:1px solid #2a3566}</style></head><body>
<h1>VALLEY FOREVER CLEANUP</h1>
<p>Preview first. Nothing is deleted until you approve exact items.
Approved items go to the Recycle Bin (Windows) or quarantine with a restore manifest.
Large files and duplicates are never auto-selected.</p>
<div class=card><h2>PC cleanup</h2>
<button onclick="scan()">Scan caches, temp, duplicates, large files</button>
<pre id=summary></pre><div id=items></div>
<button class=safe onclick="apply(true)">Dry run selected</button>
<button onclick="apply(false)">Approve: clean selected</button>
<pre id=result></pre></div>
<div class=card><h2>Mobile cleanup</h2><pre id=mobile>loading</pre></div>
<p><a href=/>Back to Valley</a> <a href=/pwa>Light PWA</a></p>
<script>
let plan=null;
const fmt=b=>(b/1048576).toFixed(1)+' MB';
async function scan(){summary.textContent='scanning...';
 let r=await fetch('/api/cleanup/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
 let j=await r.json();plan=j.plan_id;
 summary.textContent='Plan '+plan+' scanned '+j.scanned_files+' files, preview total '+fmt(j.total_bytes)+
  ', auto-selected (cache/temp) '+fmt(j.auto_selected_bytes)+'\\n'+JSON.stringify(j.by_category,null,2);
 items.innerHTML=j.items.map(i=>'<label><input type=checkbox value="'+i.id+'" '+(i.auto_selected?'checked':'')+
  '> ['+i.category+'] '+fmt(i.bytes)+' '+i.path+'<br><small>'+i.reason+', age '+i.age_days+'d</small></label>').join('');}
async function apply(dry){let ids=[...document.querySelectorAll('input:checked')].map(x=>x.value);
 if(!dry&&!confirm('Clean '+ids.length+' approved items to Recycle Bin/quarantine?'))return;
 let r=await fetch('/api/cleanup/apply',{method:'POST',headers:{'Content-Type':'application/json'},
 body:JSON.stringify({plan_id:plan,item_ids:ids,confirm:!dry,dry_run:dry})});
 result.textContent=JSON.stringify(await r.json(),null,2);}
fetch('/api/cleanup/mobile').then(r=>r.json()).then(j=>mobile.textContent=
 j.honest_limits.join('\\n')+'\\n\\nANDROID\\n'+j.android_steps.join('\\n')+'\\n\\nIOS\\n'+j.ios_steps.join('\\n'));
</script></body></html>"""
