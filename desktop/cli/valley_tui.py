#!/usr/bin/env python3
"""Valley Forever interactive CLI.

Original Valley branding with a modern coding-agent terminal feel:
streaming REPL/TUI, slash commands, @file mentions, activity/tool cards,
diff approvals, resumable sessions, provider/model/agent/theme pickers,
LSP diagnostics, and local share exports. Python stdlib only, so the
same file runs on Windows and Ubuntu with no install step.
"""
from __future__ import annotations

import difflib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from queue import Empty, Queue

VERSION = "1.3.0"
APP_NAME = "Valley Forever"
TAGLINE = "Free relationships. Paid computation."

THEMES = {
    "valley": {"label": "Valley Violet", "accent": "177", "accent2": "203",
               "text": "255", "muted": "245", "panel": "236", "ok": "114",
               "warn": "221", "err": "203", "user": "117"},
    "synthwave": {"label": "Synthwave Grid", "accent": "201", "accent2": "51",
                  "text": "255", "muted": "248", "panel": "235", "ok": "46",
                  "warn": "226", "err": "197", "user": "45"},
    "midnight": {"label": "Midnight Blue", "accent": "75", "accent2": "111",
                 "text": "252", "muted": "244", "panel": "234", "ok": "72",
                 "warn": "179", "err": "167", "user": "110"},
    "ember": {"label": "Ember Forge", "accent": "208", "accent2": "196",
              "text": "255", "muted": "247", "panel": "236", "ok": "150",
              "warn": "220", "err": "203", "user": "214"},
    "mono": {"label": "Mono Terminal", "accent": "255", "accent2": "250",
             "text": "255", "muted": "245", "panel": "238", "ok": "255",
             "warn": "255", "err": "255", "user": "255"},
    "paper": {"label": "Paper Light", "accent": "98", "accent2": "160",
              "text": "235", "muted": "242", "panel": "254", "ok": "28",
              "warn": "130", "err": "160", "user": "26"},
}

AGENTS = {
    "valley": {"label": "Valley", "role": "Coordinator", "brain": "gemma",
               "prompt": "You are Valley, Matt Jackson's warm, direct, productive coordinator. "
                         "Protect his time, make money, advance MattyJacks. Never claim a tool ran unless it did."},
    "forge": {"label": "Forge", "role": "Coder and debugger", "brain": "gemma",
              "prompt": "You are Forge, Valley Forever's coder. Inspect before editing, make the smallest correct change, "
                        "run tests, and show diffs for approval before writing."},
    "giggles": {"label": "Giggles", "role": "GiveGigs operations", "brain": "gemma",
                "prompt": "You are Giggles, GiveGigs operations. Fast safe replies, free relationships, paid computation. "
                          "Commitments, prices, promises, and private data need Matt."},
    "scout": {"label": "Scout", "role": "Researcher", "brain": "qwen",
              "prompt": "You are Scout, a researcher. Separate facts from inference, cite sources when available, "
                        "and rank options by money, time, and risk."},
    "reviewer": {"label": "Reviewer", "role": "Code and plan reviewer", "brain": "hermes",
                 "prompt": "You are Reviewer. Find bugs, security issues, missing tests, and simpler alternatives. "
                           "Lead with the highest severity finding."},
    "closer": {"label": "Closer", "role": "Sales drafter, drafts only", "brain": "gemma",
               "prompt": "You are Closer, a sales drafter. Draft only. Never send, promise prices, or commit Matt."},
    "keeper": {"label": "Keeper", "role": "Memory and calendar guardian", "brain": "gemma",
               "prompt": "You are Keeper, memory and calendar guardian. Events outrank habits. Surface conflicts early."},
    "reel": {"label": "Reel", "role": "Music and music video", "brain": "hermes",
             "prompt": "You are Reel, music and music-video agent. QuickTalk is square, 1 MB per minute, "
                       "end card ai@givegigs.com plus GiveGigs.com plus logo."},
}

PROVIDERS = {
    "valley": {"label": "Valley Forever backend", "kind": "valley",
               "models": ["gemma", "qwen", "hermes"],
               "note": "Local app brain, resource modes, cloud light mode when configured."},
    "ollama": {"label": "Ollama local", "kind": "ollama", "models": [],
               "note": "Direct streaming and tool calls to local Ollama models."},
    "openai-compatible": {"label": "OpenAI-compatible API", "kind": "openai",
                          "models": ["gpt-4.1-mini", "gpt-4.1", "o4-mini"],
                          "note": "Uses VALLEY_OPENAI_BASE_URL and VALLEY_OPENAI_API_KEY or OPENAI_API_KEY."},
    "givegigs": {"label": "GiveGigs cloud via Valley", "kind": "valley",
                 "models": ["gemma", "qwen", "hermes"],
                 "note": "Valley light/cloud route. GiveGigs key stays in secure storage."},
}

SLASH_COMMANDS = [
    ("/help", "Show commands and keyboard shortcuts"),
    ("/model", "Pick provider model"),
    ("/provider", "Switch provider"),
    ("/agent", "Switch agent"),
    ("/theme", "Switch theme"),
    ("/mode", "Resource mode: heavy, middle, light"),
    ("/permissions", "Tool permission mode: plan, ask, auto"),
    ("/new", "Start a new session"),
    ("/sessions", "List and resume sessions"),
    ("/resume", "Resume a session by id or pick one"),
    ("/share", "Export a redacted share file for this session"),
    ("/export", "Export markdown, html, or json"),
    ("/compact", "Compact older context into a summary note"),
    ("/clear", "Clear the visible transcript"),
    ("/status", "Backend, provider, model, agent, session"),
    ("/doctor", "Run Valley doctor checks"),
    ("/tools", "List local tools and permission rules"),
    ("/lsp", "Language server status or diagnostics for a file"),
    ("/files", "Search project files"),
    ("/read", "Read a file into the transcript"),
    ("/search", "Search text in the project"),
    ("/diff", "Show git diff as an activity card"),
    ("/run", "Run a command with approval"),
    ("/edit", "Propose a file edit and approve the diff"),
    ("/voice", "Queue a Kokoro voice line"),
    ("/quicktalk", "Queue a square QuickTalk video"),
    ("/auth", "GiveGigs auth status or login"),
    ("/quit", "Exit Valley CLI"),
]

SECRET_NAME = re.compile(
    r"(^\.env($|\.)|credential|secret|token|password|passwd|private[_-]?key|"
    r"id_rsa|id_ed25519|\.pem$|\.key$|\.pfx$|\.p12$)", re.I)
SECRET_VALUE = re.compile(
    r"(?i)\b(api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|"
    r"authorization)\b(\s*[:=]\s*|\s+)([^\s,;\"']{6,})|"
    r"\b(givegigs-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{12,}|"
    r"github_pat_[A-Za-z0-9_]{12,}|xox[baprs]-[A-Za-z0-9-]{10,})\b")
IGNORE_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist",
               "build", ".next", ".cache", "coverage", ".idea", ".vscode"}


def config_dir() -> Path:
    if os.name == "nt":
        d = Path(os.environ.get("APPDATA", Path.home())) / "ValleyForever"
    else:
        d = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "valley-forever"
    d.mkdir(parents=True, exist_ok=True)
    return d


def data_dir() -> Path:
    if os.name == "nt":
        d = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "ValleyForever"
    else:
        d = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / "valley-forever"
    d.mkdir(parents=True, exist_ok=True)
    return d


def normalize_ollama_url(raw: str) -> str:
    url = (raw or "http://127.0.0.1:11434").strip().rstrip("/")
    if "://" not in url:
        url = "http://" + url
    url = url.replace("://0.0.0.0", "://127.0.0.1").replace("://[::]", "://127.0.0.1")
    host = url.split("://", 1)[1].split("/", 1)[0]
    if ":" not in host:
        url += ":11434"
    return url


def load_cli_config() -> dict:
    p = config_dir() / "cli.json"
    cfg = {"provider": "valley", "model": "gemma", "agent": "valley",
           "theme": "valley", "mode": "light", "permissions": "ask",
           "ollama_url": os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434"),
           "openai_base_url": os.environ.get("VALLEY_OPENAI_BASE_URL", "https://api.openai.com/v1")}
    if p.exists():
        try:
            cfg.update(json.loads(p.read_text(encoding="utf-8")))
        except Exception:
            pass
    if os.environ.get("VALLEY_PROVIDER"):
        cfg["provider"] = os.environ["VALLEY_PROVIDER"]
    if os.environ.get("VALLEY_MODEL"):
        cfg["model"] = os.environ["VALLEY_MODEL"]
    if cfg.get("provider") not in PROVIDERS:
        cfg["provider"] = "valley"
    if cfg.get("agent") not in AGENTS:
        cfg["agent"] = "valley"
    if cfg.get("theme") not in THEMES:
        cfg["theme"] = "valley"
    cfg["ollama_url"] = normalize_ollama_url(str(cfg.get("ollama_url", "")))
    return cfg


def save_cli_config(cfg: dict) -> None:
    safe = {k: v for k, v in cfg.items()
            if "key" not in k.lower() and "token" not in k.lower()
            and "secret" not in k.lower() and "password" not in k.lower()}
    (config_dir() / "cli.json").write_text(json.dumps(safe, indent=2), encoding="utf-8")


def redact(text: str) -> str:
    def repl(m):
        if m.group(1):
            return f"{m.group(1)}{m.group(2)}[redacted]"
        return "[redacted]"
    return SECRET_VALUE.sub(repl, text or "")


def estimate_tokens(text: str) -> int:
    return max(1, int(len(text or "") / 4)) if text else 0


def git_branch(cwd: Path) -> str:
    try:
        r = subprocess.run(["git", "branch", "--show-current"], cwd=cwd,
                           capture_output=True, text=True, timeout=3)
        return r.stdout.strip() or "detached"
    except Exception:
        return ""


def project_files(cwd: Path, limit: int = 4000) -> list[str]:
    files: list[str] = []
    try:
        r = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"],
                           cwd=cwd, capture_output=True, text=True, timeout=8)
        if r.returncode == 0 and r.stdout.strip():
            return [x for x in r.stdout.splitlines() if x][:limit]
    except Exception:
        pass
    for root, dirs, names in os.walk(cwd):
        dirs[:] = [d for d in dirs if d not in IGNORE_DIRS]
        for name in names:
            p = Path(root) / name
            try:
                files.append(str(p.relative_to(cwd)))
            except Exception:
                files.append(str(p))
            if len(files) >= limit:
                return files
    return files


def fuzzy_files(cwd: Path, query: str, limit: int = 12) -> list[str]:
    q = query.lower().strip()
    files = project_files(cwd)
    if not q:
        return files[:limit]
    scored = []
    for f in files:
        low = f.lower()
        if q in low:
            scored.append((low.index(q), len(f), f))
        elif all(ch in low for ch in q):
            scored.append((100 + len(f), len(f), f))
    return [f for _, _, f in sorted(scored)[:limit]]


def safe_project_path(cwd: Path, raw: str) -> Path:
    p = Path(raw.strip().strip("\"'"))
    if not p.is_absolute():
        p = cwd / p
    return p.resolve()


def read_attachment(cwd: Path, raw: str, max_chars: int = 60000) -> dict:
    p = safe_project_path(cwd, raw)
    rel = str(p.relative_to(cwd.resolve())) if p.is_relative_to(cwd.resolve()) else str(p)
    if SECRET_NAME.search(p.name):
        return {"path": rel, "ok": False, "error": "Refused secret-looking file. Attach a redacted copy instead."}
    if not p.is_file():
        return {"path": rel, "ok": False, "error": "File not found."}
    data = p.read_bytes()[: max_chars * 2]
    if b"\x00" in data[:4096]:
        return {"path": rel, "ok": False, "error": "Binary file. Use /read for metadata or attach an image in the app."}
    text = data.decode("utf-8", "replace")[:max_chars]
    return {"path": rel, "ok": True, "bytes": p.stat().st_size,
            "chars": len(text), "content": redact(text),
            "truncated": p.stat().st_size > len(text)}


def expand_mentions(cwd: Path, prompt: str) -> tuple[str, list[dict]]:
    attachments = []
    seen = set()
    for raw in re.findall(r"(?<!\w)@([^\s,;]+)", prompt):
        clean = raw.rstrip(").]")
        if clean in seen or clean.startswith(("http://", "https://")):
            continue
        seen.add(clean)
        att = read_attachment(cwd, clean)
        attachments.append(att)
    if not attachments:
        return prompt, attachments
    blocks = [prompt, "", "Attached files:"]
    for att in attachments:
        if att.get("ok"):
            blocks.append(f"\n--- @{att['path']} ({att['chars']} chars) ---\n{att['content']}")
        else:
            blocks.append(f"\n--- @{att['path']} ---\n[not attached: {att['error']}]")
    return "\n".join(blocks), attachments


@dataclass
class Session:
    id: str = field(default_factory=lambda: time.strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:6])
    title: str = "New Valley session"
    cwd: str = field(default_factory=lambda: str(Path.cwd()))
    provider: str = "valley"
    model: str = "gemma"
    agent: str = "valley"
    theme: str = "valley"
    mode: str = "light"
    permissions: str = "ask"
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    messages: list = field(default_factory=list)
    summary: str = ""

    def to_dict(self):
        return self.__dict__.copy()

    @classmethod
    def from_dict(cls, data):
        known = {k: v for k, v in data.items() if k in cls.__dataclass_fields__}
        return cls(**known)


class SessionStore:
    def __init__(self):
        self.dir = data_dir() / "sessions"
        self.dir.mkdir(parents=True, exist_ok=True)

    def path(self, session_id: str) -> Path:
        safe = re.sub(r"[^A-Za-z0-9_.-]", "-", session_id)
        return self.dir / f"{safe}.json"

    def save(self, session: Session) -> Path:
        session.updated_at = time.time()
        if session.messages:
            first = next((m.get("content", "") for m in session.messages
                          if m.get("role") == "user"), "")
            if first and session.title == "New Valley session":
                session.title = redact(first).replace("\n", " ")[:72]
        p = self.path(session.id)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(session.to_dict(), indent=2), encoding="utf-8")
        tmp.replace(p)
        return p

    def load(self, session_id: str) -> Session:
        p = self.path(session_id)
        if not p.exists():
            matches = [x for x in self.list() if x.id.startswith(session_id)]
            if len(matches) == 1:
                return matches[0]
            raise FileNotFoundError(f"No session matching {session_id}")
        return Session.from_dict(json.loads(p.read_text(encoding="utf-8")))

    def list(self, limit: int = 50) -> list[Session]:
        out = []
        for p in sorted(self.dir.glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True):
            try:
                out.append(Session.from_dict(json.loads(p.read_text(encoding="utf-8"))))
            except Exception:
                continue
            if len(out) >= limit:
                break
        return out

    def latest(self) -> Session | None:
        rows = self.list(1)
        return rows[0] if rows else None


def share_session(session: Session, fmt: str = "html", out_dir: Path | None = None) -> Path:
    fmt = fmt.lower()
    if fmt not in ("html", "md", "markdown", "json"):
        raise ValueError("format must be html, md, or json")
    ext = "md" if fmt == "markdown" else fmt
    folder = out_dir or (data_dir() / "shares")
    folder.mkdir(parents=True, exist_ok=True)
    p = folder / f"valley-session-{session.id}.{ext}"
    title = redact(session.title)
    if ext == "json":
        data = session.to_dict()
        data["messages"] = [{**m, "content": redact(str(m.get("content", "")))}
                            for m in session.messages]
        data["summary"] = redact(session.summary)
        p.write_text(json.dumps(data, indent=2), encoding="utf-8")
    elif ext == "md":
        lines = [f"# {title}", "", f"Valley Forever session `{session.id}`",
                 f"Provider: {session.provider}  Model: {session.model}  Agent: {session.agent}",
                 f"Working directory: `{session.cwd}`", ""]
        if session.summary:
            lines += ["## Summary", redact(session.summary), ""]
        for m in session.messages:
            lines += [f"## {m.get('role', 'message').title()}", redact(str(m.get("content", ""))), ""]
        lines.append("Shared from Valley Forever. Secrets redacted locally before export.")
        p.write_text("\n".join(lines), encoding="utf-8")
    else:
        cards = []
        for m in session.messages:
            role = html.escape(str(m.get("role", "message")).title())
            body = html.escape(redact(str(m.get("content", "")))).replace("\n", "<br>")
            cards.append(f"<section><h2>{role}</h2><p>{body}</p></section>")
        doc = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)} - Valley Forever</title>
<style>body{{font-family:Inter,system-ui,sans-serif;background:#120a24;color:#f5f0ff;max-width:920px;margin:40px auto;padding:0 20px}}
section{{background:#1d1238;border:1px solid #6d4bd8;border-radius:16px;padding:18px;margin:16px 0}}
h1{{color:#c4a7ff}}h2{{color:#ff6b81;font-size:15px;text-transform:uppercase;letter-spacing:.08em}}
.meta{{color:#cbbcff}}p{{line-height:1.6;white-space:normal}}</style></head><body>
<h1>Valley Forever</h1><p class="meta">{html.escape(title)}<br>
Provider {html.escape(session.provider)} - Model {html.escape(session.model)} - Agent {html.escape(session.agent)}</p>
{''.join(cards)}<p class="meta">Secrets redacted locally before export. Free relationships. Paid computation.</p>
</body></html>"""
        p.write_text(doc, encoding="utf-8")
    return p


TOOL_DEFS = [
    {"type": "function", "function": {
        "name": "read_file", "description": "Read a text file in the project. Secret-looking files are refused.",
        "parameters": {"type": "object", "properties": {"path": {"type": "string"}},
                       "required": ["path"]}}},
    {"type": "function", "function": {
        "name": "list_files", "description": "List project files matching a query.",
        "parameters": {"type": "object", "properties": {"query": {"type": "string"}}}}},
    {"type": "function", "function": {
        "name": "search_text", "description": "Search project text for a literal string.",
        "parameters": {"type": "object", "properties": {"query": {"type": "string"}},
                       "required": ["query"]}}},
    {"type": "function", "function": {
        "name": "git_status", "description": "Show git status and branch.",
        "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {
        "name": "git_diff", "description": "Show git diff, optionally for one path.",
        "parameters": {"type": "object", "properties": {"path": {"type": "string"}}}}},
    {"type": "function", "function": {
        "name": "write_file", "description": "Propose full file content. The user approves a diff before anything is written.",
        "parameters": {"type": "object",
                       "properties": {"path": {"type": "string"}, "content": {"type": "string"}},
                       "required": ["path", "content"]}}},
    {"type": "function", "function": {
        "name": "run_command", "description": "Run a shell command in the project after user approval.",
        "parameters": {"type": "object", "properties": {"command": {"type": "string"}},
                       "required": ["command"]}}},
    {"type": "function", "function": {
        "name": "lsp_diagnostics", "description": "Run language-server diagnostics for one file.",
        "parameters": {"type": "object", "properties": {"path": {"type": "string"}},
                       "required": ["path"]}}},
]

READ_ONLY_COMMAND = re.compile(
    r"^\s*(git\s+(status|diff|log|branch|show)\b|ls\b|dir\b|pwd\b|whoami\b|"
    r"python3?\s+--version\b|node\s+--version\b|valley\s+(status|doctor|version)\b)", re.I)


def unified_diff(path: str, old: str, new: str) -> str:
    return "".join(difflib.unified_diff(
        old.splitlines(keepends=True), new.splitlines(keepends=True),
        fromfile=f"a/{path}", tofile=f"b/{path}")) or "(no changes)"


class ToolRunner:
    """Local tools with explicit approval for writes and commands."""

    def __init__(self, cwd: Path, permissions: str = "ask", approve=None):
        self.cwd = cwd.resolve()
        self.permissions = permissions
        self.approve = approve or (lambda title, body: False)

    def run(self, name: str, args: dict) -> dict:
        args = args or {}
        try:
            if name == "read_file":
                att = read_attachment(self.cwd, str(args.get("path", "")))
                return {"ok": att.get("ok", False), "tool": name,
                        "summary": f"Read @{att['path']}" if att.get("ok") else att.get("error"),
                        "output": att.get("content", att.get("error", ""))[:60000]}
            if name == "list_files":
                rows = fuzzy_files(self.cwd, str(args.get("query", "")), 100)
                return {"ok": True, "tool": name, "summary": f"{len(rows)} files",
                        "output": "\n".join(rows)}
            if name == "search_text":
                return self.search(str(args.get("query", "")))
            if name == "git_status":
                return self.command("git status --short --branch", force_approve=False)
            if name == "git_diff":
                path = str(args.get("path", "")).strip()
                cmd = "git diff --stat && git diff" + (f" -- {path}" if path else "")
                if os.name == "nt":
                    cmd = "git diff --stat & git diff" + (f" -- {path}" if path else "")
                return self.command(cmd, force_approve=False)
            if name == "write_file":
                return self.write_file(str(args.get("path", "")), str(args.get("content", "")))
            if name == "run_command":
                return self.command(str(args.get("command", "")))
            if name == "lsp_diagnostics":
                result = lsp_diagnostics(self.cwd, str(args.get("path", "")))
                return {"ok": result.get("ok", False), "tool": name,
                        "summary": result.get("summary", "LSP diagnostics"),
                        "output": json.dumps(result, indent=2)[:30000]}
            return {"ok": False, "tool": name, "summary": "Unknown tool", "output": name}
        except Exception as e:
            return {"ok": False, "tool": name, "summary": f"{type(e).__name__}: {e}",
                    "output": str(e)}

    def search(self, query: str) -> dict:
        if not query:
            return {"ok": False, "tool": "search_text", "summary": "Empty query", "output": ""}
        hits = []
        for rel in project_files(self.cwd, 2500):
            p = self.cwd / rel
            if SECRET_NAME.search(p.name) or not p.is_file() or p.stat().st_size > 1_000_000:
                continue
            try:
                for i, line in enumerate(p.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
                    if query.lower() in line.lower():
                        hits.append(f"{rel}:{i}: {redact(line.strip())[:240]}")
                        if len(hits) >= 100:
                            break
            except Exception:
                continue
            if len(hits) >= 100:
                break
        return {"ok": True, "tool": "search_text", "summary": f"{len(hits)} matches",
                "output": "\n".join(hits) or "No matches."}

    def write_file(self, raw_path: str, content: str) -> dict:
        p = safe_project_path(self.cwd, raw_path)
        rel = str(p.relative_to(self.cwd)) if p.is_relative_to(self.cwd) else str(p)
        if SECRET_NAME.search(p.name):
            return {"ok": False, "tool": "write_file", "summary": "Refused secret-looking file",
                    "output": rel}
        old = p.read_text(encoding="utf-8", errors="replace") if p.exists() else ""
        diff = unified_diff(rel, old, content)
        if self.permissions == "plan":
            return {"ok": False, "tool": "write_file", "summary": "Plan mode: diff only",
                    "output": diff, "diff": diff, "approved": False}
        approved = self.permissions == "auto" or self.approve(
            f"Apply edit to {rel}?", diff)
        if not approved:
            return {"ok": False, "tool": "write_file", "summary": "Edit rejected",
                    "output": diff, "diff": diff, "approved": False}
        p.parent.mkdir(parents=True, exist_ok=True)
        if p.exists():
            backup = p.with_suffix(p.suffix + ".valley-bak")
            backup.write_text(old, encoding="utf-8")
        p.write_text(content, encoding="utf-8")
        return {"ok": True, "tool": "write_file", "summary": f"Wrote {rel}",
                "output": diff, "diff": diff, "approved": True}

    def command(self, command: str, force_approve: bool | None = None) -> dict:
        if not command.strip():
            return {"ok": False, "tool": "run_command", "summary": "Empty command", "output": ""}
        read_only = bool(READ_ONLY_COMMAND.match(command))
        needs = (not read_only) if force_approve is None else force_approve
        if needs and self.permissions == "plan":
            return {"ok": False, "tool": "run_command", "summary": "Plan mode: command not run",
                    "output": command, "approved": False}
        approved = (not needs) or self.permissions == "auto" or self.approve(
            "Run this command?", f"$ {command}\n\nWorking directory: {self.cwd}")
        if not approved:
            return {"ok": False, "tool": "run_command", "summary": "Command rejected",
                    "output": command, "approved": False}
        r = subprocess.run(command, cwd=self.cwd, shell=True, capture_output=True,
                           text=True, timeout=300)
        output = redact((r.stdout or "") + (("\n" + r.stderr) if r.stderr else ""))[:60000]
        return {"ok": r.returncode == 0, "tool": "run_command",
                "summary": f"Exit {r.returncode}: {command[:90]}",
                "output": output or "(no output)", "approved": True,
                "exit_code": r.returncode}


LSP_SERVERS = [
    (".py", ["pyright-langserver", "--stdio"], "python"),
    (".py", ["pylsp"], "python"),
    (".ts", ["typescript-language-server", "--stdio"], "typescript"),
    (".tsx", ["typescript-language-server", "--stdio"], "typescriptreact"),
    (".js", ["typescript-language-server", "--stdio"], "javascript"),
    (".jsx", ["typescript-language-server", "--stdio"], "javascriptreact"),
    (".rs", ["rust-analyzer"], "rust"),
    (".go", ["gopls"], "go"),
    (".c", ["clangd"], "c"),
    (".cpp", ["clangd"], "cpp"),
    (".cs", ["csharp-ls"], "csharp"),
    (".rb", ["ruby-lsp"], "ruby"),
]


def lsp_status() -> list[dict]:
    seen = {}
    for ext, cmd, lang in LSP_SERVERS:
        exe = shutil.which(cmd[0])
        key = cmd[0]
        if key not in seen:
            seen[key] = {"server": key, "command": " ".join(cmd),
                         "installed": bool(exe), "path": exe or "", "languages": []}
        if lang not in seen[key]["languages"]:
            seen[key]["languages"].append(lang)
    return list(seen.values())


def _lsp_send(proc, obj):
    body = json.dumps(obj).encode()
    proc.stdin.write(f"Content-Length: {len(body)}\r\n\r\n".encode() + body)
    proc.stdin.flush()


def _lsp_read(proc, timeout=8):
    import select
    if os.name != "nt":
        ready, _, _ = select.select([proc.stdout], [], [], timeout)
        if not ready:
            raise TimeoutError("LSP response timed out")
    headers = {}
    while True:
        line = proc.stdout.readline()
        if not line:
            raise EOFError("LSP server closed")
        if line in (b"\r\n", b"\n"):
            break
        if b":" in line:
            k, v = line.decode(errors="replace").split(":", 1)
            headers[k.strip().lower()] = v.strip()
    length = int(headers.get("content-length", "0"))
    return json.loads(proc.stdout.read(length).decode() or "{}")


def lsp_diagnostics(cwd: Path, raw_path: str, timeout: int = 12) -> dict:
    p = safe_project_path(cwd, raw_path)
    rel = str(p.relative_to(cwd.resolve())) if p.is_relative_to(cwd.resolve()) else str(p)
    match = next(((cmd, lang) for ext, cmd, lang in LSP_SERVERS
                  if p.suffix.lower() == ext and shutil.which(cmd[0])), None)
    if not match:
        wanted = sorted({cmd[0] for ext, cmd, _ in LSP_SERVERS if p.suffix.lower() == ext})
        return {"ok": False, "path": rel,
                "summary": "No installed language server for " + (p.suffix or "this file"),
                "install_one_of": wanted, "diagnostics": []}
    if not p.is_file():
        return {"ok": False, "path": rel, "summary": "File not found", "diagnostics": []}
    cmd, lang = match
    proc = subprocess.Popen(cmd, cwd=cwd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL)
    diagnostics = []
    try:
        root_uri = cwd.resolve().as_uri()
        _lsp_send(proc, {"jsonrpc": "2.0", "id": 1, "method": "initialize",
                         "params": {"processId": os.getpid(), "rootUri": root_uri,
                                    "capabilities": {"textDocument": {
                                        "publishDiagnostics": {"relatedInformation": True}}}}})
        deadline = time.time() + timeout
        while time.time() < deadline:
            msg = _lsp_read(proc, max(1, int(deadline - time.time())))
            if msg.get("id") == 1:
                break
        _lsp_send(proc, {"jsonrpc": "2.0", "method": "initialized", "params": {}})
        _lsp_send(proc, {"jsonrpc": "2.0", "method": "textDocument/didOpen",
                         "params": {"textDocument": {
                             "uri": p.as_uri(), "languageId": lang, "version": 1,
                             "text": p.read_text(encoding="utf-8", errors="replace")}}})
        while time.time() < deadline:
            try:
                msg = _lsp_read(proc, max(1, int(deadline - time.time())))
            except Exception:
                break
            if msg.get("method") == "textDocument/publishDiagnostics":
                params = msg.get("params", {})
                if params.get("uri") == p.as_uri():
                    diagnostics = params.get("diagnostics", [])
                    break
        try:
            _lsp_send(proc, {"jsonrpc": "2.0", "id": 2, "method": "shutdown", "params": None})
            _lsp_send(proc, {"jsonrpc": "2.0", "method": "exit", "params": None})
        except Exception:
            pass
    finally:
        try:
            proc.wait(timeout=2)
        except Exception:
            proc.kill()
    clean = []
    for d in diagnostics[:100]:
        start = (d.get("range") or {}).get("start") or {}
        clean.append({"line": int(start.get("line", 0)) + 1,
                      "column": int(start.get("character", 0)) + 1,
                      "severity": d.get("severity"), "source": d.get("source", ""),
                      "message": redact(str(d.get("message", "")))})
    return {"ok": True, "path": rel, "server": cmd[0],
            "summary": f"{len(clean)} diagnostics from {cmd[0]}",
            "diagnostics": clean}


def http_json(method, url, body=None, headers=None, timeout=30):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("User-Agent", "ValleyForever-CLI/" + VERSION)
    if data:
        req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw or b"{}")
        except Exception:
            return e.code, {"error": raw.decode(errors="replace")[:500]}


def provider_models(provider: str, cfg: dict, backend_url: str) -> list[str]:
    if provider == "ollama":
        try:
            code, obj = http_json("GET", cfg.get("ollama_url", "http://127.0.0.1:11434").rstrip("/") + "/api/tags",
                                  timeout=4)
            if code == 200:
                return [m.get("name") for m in obj.get("models", []) if m.get("name")]
        except Exception:
            pass
        return ["gemma4:12b", "qwen3:8b", "hermes4-14b-valley:latest"]
    if provider in ("valley", "givegigs"):
        try:
            code, obj = http_json("GET", backend_url.rstrip("/") + "/api/brain", timeout=4)
            if code == 200 and obj.get("brains"):
                return [x for x in obj["brains"] if x != "hermes-uncensored"]
        except Exception:
            pass
    return list(PROVIDERS.get(provider, {}).get("models", []))


def system_prompt(session: Session) -> str:
    agent = AGENTS.get(session.agent, AGENTS["valley"])
    return (agent["prompt"] + "\n\nValley CLI rules: original Valley Forever branding. "
            "Use @file context when attached. Before writing files or running non-read-only commands, "
            "the CLI will ask the user to approve a diff or command. Never print secrets. "
            "No em dashes. Be concise, concrete, and productive. "
            f"Working directory: {session.cwd}. Permission mode: {session.permissions}.")


def stream_provider(session: Session, cfg: dict, backend_url: str,
                    messages: list[dict], cancel: threading.Event):
    """Yield events: activity, text, tool_call, done, error."""
    provider = session.provider
    yield {"type": "activity", "label": f"{PROVIDERS[provider]['label']} - {session.model}",
           "detail": f"Agent {AGENTS[session.agent]['label']} - {session.permissions} permissions"}
    try:
        if provider in ("valley", "givegigs"):
            prompt = messages[-1]["content"] if messages else ""
            history = "\n".join(f"{m['role']}: {m['content']}" for m in messages[:-1][-10:])
            full = (system_prompt(session) + ("\n\nSession context:\n" + history if history else "")
                    + "\n\nUser:\n" + prompt)
            code, obj = http_json("POST", backend_url.rstrip("/") + "/api/chat",
                                  {"message": full, "brain": session.model,
                                   "agent": session.agent, "mode": "casual"}, timeout=600)
            if cancel.is_set():
                return
            if code != 200:
                yield {"type": "error", "text": str(obj.get("error") or obj)}
                return
            text = str(obj.get("reply") or obj.get("text") or "")
            for chunk in re.findall(r"\S+\s*", text):
                if cancel.is_set():
                    return
                yield {"type": "text", "text": chunk}
                time.sleep(0.004)
            yield {"type": "done", "usage": {"eval_count": obj.get("eval_count"),
                                             "seconds": obj.get("seconds")}}
            return
        if provider == "ollama":
            url = cfg.get("ollama_url", "http://127.0.0.1:11434").rstrip("/") + "/api/chat"
            body = {"model": session.model, "messages": messages, "stream": True,
                    "tools": TOOL_DEFS, "think": False,
                    "options": {"temperature": 0.7, "num_ctx": 16384}}
            req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST")
            req.add_header("Content-Type", "application/json")
            try:
                response = urllib.request.urlopen(req, timeout=900)
            except urllib.error.HTTPError as e:
                detail = e.read().decode(errors="replace")[:1000]
                yield {"type": "activity", "label": "Ollama tool call rejected, retrying chat",
                       "detail": f"HTTP {e.code}: {detail}"}
                body.pop("tools", None)
                req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST")
                req.add_header("Content-Type", "application/json")
                response = urllib.request.urlopen(req, timeout=900)
            with response as r:
                for raw in r:
                    if cancel.is_set():
                        return
                    if not raw.strip():
                        continue
                    obj = json.loads(raw)
                    msg = obj.get("message") or {}
                    if msg.get("content"):
                        yield {"type": "text", "text": msg["content"]}
                    for call in msg.get("tool_calls") or []:
                        fn = call.get("function") or {}
                        yield {"type": "tool_call", "name": fn.get("name", ""),
                               "args": fn.get("arguments") or {}}
                    if obj.get("done"):
                        yield {"type": "done", "usage": {
                            "eval_count": obj.get("eval_count"),
                            "prompt_eval_count": obj.get("prompt_eval_count")}}
            return
        if provider == "openai-compatible":
            key = os.environ.get("VALLEY_OPENAI_API_KEY") or os.environ.get("OPENAI_API_KEY")
            if not key:
                yield {"type": "error",
                       "text": "Set VALLEY_OPENAI_API_KEY or OPENAI_API_KEY. Keys are read from the environment, never saved by Valley CLI."}
                return
            base = cfg.get("openai_base_url", "https://api.openai.com/v1").rstrip("/")
            body = {"model": session.model, "messages": messages, "stream": True,
                    "tools": TOOL_DEFS, "tool_choice": "auto"}
            req = urllib.request.Request(base + "/chat/completions",
                                         data=json.dumps(body).encode(), method="POST")
            req.add_header("Content-Type", "application/json")
            req.add_header("Authorization", "Bearer " + key)
            calls = {}
            with urllib.request.urlopen(req, timeout=900) as r:
                for raw in r:
                    if cancel.is_set():
                        return
                    line = raw.decode(errors="replace").strip()
                    if not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    obj = json.loads(payload)
                    delta = ((obj.get("choices") or [{}])[0].get("delta") or {})
                    if delta.get("content"):
                        yield {"type": "text", "text": delta["content"]}
                    for tc in delta.get("tool_calls") or []:
                        idx = tc.get("index", 0)
                        cur = calls.setdefault(idx, {"name": "", "args": ""})
                        fn = tc.get("function") or {}
                        cur["name"] += fn.get("name") or ""
                        cur["args"] += fn.get("arguments") or ""
            for cur in calls.values():
                try:
                    args = json.loads(cur["args"] or "{}")
                except Exception:
                    args = {}
                yield {"type": "tool_call", "name": cur["name"], "args": args}
            yield {"type": "done", "usage": {}}
            return
        yield {"type": "error", "text": f"Unknown provider {provider}"}
    except Exception as e:
        yield {"type": "error", "text": f"{type(e).__name__}: {e}"}


def wrap_text(text: str, width: int) -> list[str]:
    width = max(20, width)
    out = []
    for raw in str(text or "").splitlines() or [""]:
        if not raw:
            out.append("")
            continue
        while len(raw) > width:
            cut = raw.rfind(" ", 0, width + 1)
            if cut < width // 2:
                cut = width
            out.append(raw[:cut].rstrip())
            raw = raw[cut:].lstrip()
        out.append(raw)
    return out


class ValleyCLI:
    def __init__(self, backend_url="http://127.0.0.1:8765", cwd=None,
                 session_id=None, resume=False, provider=None, model=None,
                 agent=None, theme=None):
        self.backend_url = backend_url.rstrip("/")
        self.cwd = Path(cwd or Path.cwd()).resolve()
        self.cfg = load_cli_config()
        self.store = SessionStore()
        if session_id:
            self.session = self.store.load(session_id)
            self.cwd = Path(self.session.cwd or self.cwd).resolve()
        elif resume and self.store.latest():
            self.session = self.store.latest()
            self.cwd = Path(self.session.cwd or self.cwd).resolve()
        else:
            self.session = Session(cwd=str(self.cwd), provider=self.cfg["provider"],
                                   model=self.cfg["model"], agent=self.cfg["agent"],
                                   theme=self.cfg["theme"], mode=self.cfg["mode"],
                                   permissions=self.cfg["permissions"])
        if provider:
            self.session.provider = provider
        if model:
            self.session.model = model
        if agent:
            self.session.agent = agent
        if theme:
            self.session.theme = theme
        self.entries = []
        for m in self.session.messages:
            self.entries.append({"kind": m.get("role", "system"),
                                 "title": m.get("role", "message").title(),
                                 "body": m.get("content", "")})
        self.cancel = threading.Event()
        self.busy = False
        self.backend_ok = None
        self.refresh_backend()
        self.sync_config()

    def refresh_backend(self):
        try:
            code, _ = http_json("GET", self.backend_url + "/api/health", timeout=2)
            self.backend_ok = code == 200
        except Exception:
            self.backend_ok = False
        return self.backend_ok

    def sync_config(self):
        self.cfg.update({"provider": self.session.provider, "model": self.session.model,
                         "agent": self.session.agent, "theme": self.session.theme,
                         "mode": self.session.mode, "permissions": self.session.permissions})
        save_cli_config(self.cfg)
        self.session.cwd = str(self.cwd)
        self.store.save(self.session)

    def add(self, kind, title, body=""):
        entry = {"kind": kind, "title": title, "body": str(body or "")}
        self.entries.append(entry)
        return entry

    def status_text(self):
        branch = git_branch(self.cwd)
        ctx = sum(estimate_tokens(str(m.get("content", ""))) for m in self.session.messages)
        return (f"{self.session.provider}/{self.session.model}  agent {self.session.agent}  "
                f"{self.session.mode}  {self.session.permissions}  "
                f"backend {'up' if self.backend_ok else 'down'}  "
                f"{self.cwd.name}{' (' + branch + ')' if branch else ''}  "
                f"session {self.session.id[-6:]}  ~{ctx} ctx")

    def choose_plain(self, title, options):
        print("\n" + title)
        for i, (_, label, detail) in enumerate(options, 1):
            print(f"  {i}. {label}" + (f" - {detail}" if detail else ""))
        raw = input("Choose number or name (Enter cancels): ").strip()
        if not raw:
            return None
        if raw.isdigit() and 1 <= int(raw) <= len(options):
            return options[int(raw) - 1][0]
        return next((v for v, label, _ in options
                     if raw.lower() in (str(v).lower(), label.lower())), None)

    def approve_plain(self, title, body):
        print("\n" + title)
        print(body[:12000])
        raw = input("Approve? [y/N/a=auto this session] ").strip().lower()
        if raw == "a":
            self.session.permissions = "auto"
            self.sync_config()
            return True
        return raw in ("y", "yes")

    def tool_runner(self, approve):
        return ToolRunner(self.cwd, self.session.permissions, approve)

    def run_tool_card(self, name, args, approve, emit=None):
        runner = self.tool_runner(approve)
        result = runner.run(name, args)
        title = f"Tool {name} - {'ok' if result.get('ok') else 'attention'}"
        body = result.get("summary", "") + ("\n\n" + result.get("output", "") if result.get("output") else "")
        entry = self.add("tool", title, body[:30000])
        if emit:
            emit({"type": "entry", "entry": entry})
        return result

    def generate(self, prompt, emit, approve):
        """Agent loop. emit receives streaming events; approve blocks for diffs/commands."""
        self.busy = True
        self.cancel.clear()
        expanded, attachments = expand_mentions(self.cwd, prompt)
        for att in attachments:
            entry = self.add("activity", f"Attached @{att['path']}",
                             f"{att.get('chars', 0)} chars" if att.get("ok") else att.get("error", ""))
            emit({"type": "entry", "entry": entry})
        self.session.messages.append({"role": "user", "content": prompt,
                                      "expanded": expanded if attachments else ""})
        self.add("user", "You", prompt)
        emit({"type": "refresh"})
        messages = [{"role": "system", "content": system_prompt(self.session)}]
        if self.session.summary:
            messages.append({"role": "system", "content": "Session summary:\n" + self.session.summary})
        for m in self.session.messages[-30:]:
            content = m.get("expanded") or m.get("content", "")
            if m.get("role") in ("user", "assistant", "system"):
                messages.append({"role": m["role"], "content": content})
        final_text = ""
        try:
            for _round in range(8):
                assistant = self.add("assistant", AGENTS[self.session.agent]["label"], "")
                emit({"type": "entry", "entry": assistant})
                tool_calls = []
                round_text = ""
                for event in stream_provider(self.session, self.cfg, self.backend_url,
                                             messages, self.cancel):
                    if event["type"] == "text":
                        round_text += event["text"]
                        assistant["body"] += event["text"]
                        emit({"type": "text", "entry": assistant, "text": event["text"]})
                    elif event["type"] == "tool_call":
                        tool_calls.append(event)
                    elif event["type"] == "activity":
                        entry = self.add("activity", event["label"], event.get("detail", ""))
                        emit({"type": "entry", "entry": entry})
                    elif event["type"] == "error":
                        entry = self.add("error", "Provider error", event["text"])
                        emit({"type": "entry", "entry": entry})
                        round_text = round_text or event["text"]
                    elif event["type"] == "done":
                        emit({"type": "done", "usage": event.get("usage", {})})
                final_text += round_text
                if round_text:
                    messages.append({"role": "assistant", "content": round_text})
                if self.cancel.is_set() or not tool_calls:
                    break
                for call in tool_calls:
                    result = self.run_tool_card(call.get("name", ""), call.get("args") or {},
                                                approve, emit)
                    messages.append({"role": "user", "content":
                                     f"Tool result {call.get('name')}:\n{result.get('summary')}\n"
                                     f"{str(result.get('output', ''))[:30000]}\n"
                                     "Continue the task. Do not claim success unless the tool result proves it."})
            if final_text:
                self.session.messages.append({"role": "assistant", "content": final_text})
        finally:
            self.busy = False
            self.sync_config()
            emit({"type": "refresh"})
        return final_text

    def handle_slash(self, text, choose, approve, emit=None, editor=None):
        emit = emit or (lambda event: None)
        parts = text.strip().split(maxsplit=1)
        cmd = parts[0].lower()
        arg = parts[1].strip() if len(parts) > 1 else ""
        if cmd in ("/quit", "/exit", "/q"):
            self.sync_config()
            return True
        if cmd == "/help":
            body = "\n".join(f"{name:<16} {desc}" for name, desc in SLASH_COMMANDS)
            body += ("\n\nKeys: Enter send - Alt+Enter newline - Tab complete - "
                     "Ctrl+P palette - Ctrl+O model - Ctrl+A agent - Ctrl+T theme - "
                     "Ctrl+R sessions - Shift+Tab permissions - PgUp/PgDn scroll - "
                     "Esc cancel/close - Ctrl+C interrupt - Ctrl+D quit\n"
                     "Mention files with @path. Writes and commands show approval cards.")
            self.add("system", "Valley CLI help", body)
        elif cmd == "/provider":
            options = [(k, v["label"], v["note"]) for k, v in PROVIDERS.items()]
            picked = arg if arg in PROVIDERS else choose("Switch provider", options)
            if picked:
                self.session.provider = picked
                models = provider_models(picked, self.cfg, self.backend_url)
                if models and self.session.model not in models:
                    self.session.model = models[0]
                self.add("activity", "Provider switched", f"{picked} / {self.session.model}")
        elif cmd == "/model":
            if arg:
                self.session.model = arg
            else:
                models = provider_models(self.session.provider, self.cfg, self.backend_url)
                options = [(m, m, "current" if m == self.session.model else "") for m in models]
                picked = choose(f"Model for {self.session.provider}", options) if options else None
                if picked:
                    self.session.model = picked
            self.add("activity", "Model", f"{self.session.provider}/{self.session.model}")
        elif cmd == "/agent":
            options = [(k, v["label"], v["role"]) for k, v in AGENTS.items()]
            picked = arg if arg in AGENTS else choose("Switch agent", options)
            if picked:
                self.session.agent = picked
                self.add("activity", "Agent switched",
                         f"{AGENTS[picked]['label']} - {AGENTS[picked]['role']}")
        elif cmd == "/theme":
            options = [(k, v["label"], k) for k, v in THEMES.items()]
            picked = arg if arg in THEMES else choose("Switch theme", options)
            if picked:
                self.session.theme = picked
                self.add("activity", "Theme switched", THEMES[picked]["label"])
        elif cmd == "/mode":
            options = [("heavy", "Heavyweight", "all local, max resources"),
                       ("middle", "Middleweight", "configurable share"),
                       ("light", "Light", "cloud offload, phone/web friendly")]
            picked = arg if arg in ("heavy", "middle", "light") else choose("Resource mode", options)
            if picked:
                self.session.mode = picked
                try:
                    mapped = {"heavy": "heavyweight", "middle": "middleweight", "light": "light"}[picked]
                    http_json("POST", self.backend_url + "/api/resource-mode",
                              {"mode": mapped}, timeout=10)
                except Exception:
                    pass
                self.add("activity", "Resource mode", picked)
        elif cmd == "/permissions":
            options = [("plan", "Plan", "read/search only, diffs not applied"),
                       ("ask", "Ask", "approve writes and commands"),
                       ("auto", "Auto", "apply tool writes/commands without prompts")]
            picked = arg if arg in ("plan", "ask", "auto") else choose("Tool permissions", options)
            if picked:
                self.session.permissions = picked
                self.add("activity", "Permissions", picked)
        elif cmd == "/new":
            self.sync_config()
            self.session = Session(cwd=str(self.cwd), provider=self.session.provider,
                                   model=self.session.model, agent=self.session.agent,
                                   theme=self.session.theme, mode=self.session.mode,
                                   permissions=self.session.permissions)
            self.entries = []
            self.add("system", "New session", self.session.id)
        elif cmd in ("/sessions", "/resume"):
            if arg:
                try:
                    self.session = self.store.load(arg)
                    self.cwd = Path(self.session.cwd).resolve()
                    self.entries = [{"kind": m.get("role", "system"),
                                     "title": m.get("role", "message").title(),
                                     "body": m.get("content", "")}
                                    for m in self.session.messages]
                    self.add("activity", "Session resumed", f"{self.session.id} - {self.session.title}")
                except Exception as e:
                    self.add("error", "Resume failed", str(e))
            else:
                rows = self.store.list(30)
                options = [(s.id, s.title[:64],
                            f"{s.id} - {len(s.messages)} messages - {s.provider}/{s.model}")
                           for s in rows]
                picked = choose("Resume session", options) if options else None
                if picked:
                    return self.handle_slash("/resume " + picked, choose, approve, emit, editor)
                if not options:
                    self.add("system", "Sessions", "No saved sessions yet.")
        elif cmd in ("/share", "/export"):
            fmt = arg.lower() if arg.lower() in ("html", "md", "markdown", "json") else "html"
            p = share_session(self.session, fmt)
            self.add("activity", "Share export ready",
                     f"{p}\n{p.as_uri()}\nRedacted locally. Nothing was uploaded.")
        elif cmd == "/compact":
            old = self.session.messages[:-6]
            if old:
                notes = []
                for m in old:
                    first = redact(str(m.get("content", ""))).replace("\n", " ")[:220]
                    notes.append(f"- {m.get('role')}: {first}")
                self.session.summary = (self.session.summary + "\n" + "\n".join(notes)).strip()[-12000:]
                self.session.messages = self.session.messages[-6:]
                self.add("activity", "Context compacted",
                         f"{len(old)} older messages folded into the session summary.")
            else:
                self.add("system", "Compact", "Nothing to compact yet.")
        elif cmd == "/clear":
            self.entries = []
            self.add("system", "Transcript cleared", "Session history is still saved. Use /new for a fresh session.")
        elif cmd == "/status":
            self.refresh_backend()
            self.add("system", "Status", self.status_text() + f"\nBackend: {self.backend_url}\nSession: {self.session.id}")
        elif cmd == "/doctor":
            script = Path(__file__).with_name("valley.py")
            r = subprocess.run([sys.executable, str(script), "doctor"],
                               capture_output=True, text=True, timeout=120)
            self.add("tool", "Valley doctor", redact((r.stdout or "") + (r.stderr or ""))[:30000])
        elif cmd == "/tools":
            body = "\n".join(f"- {t['function']['name']}: {t['function']['description']}"
                             for t in TOOL_DEFS)
            body += f"\n\nPermission mode: {self.session.permissions}. Secret-looking files are refused."
            body += "\n\nLSP servers:\n" + "\n".join(
                f"- {x['server']}: {'installed' if x['installed'] else 'not installed'} "
                f"({', '.join(x['languages'])})" for x in lsp_status())
            self.add("system", "Tools and LSP", body)
        elif cmd == "/lsp":
            if arg:
                self.run_tool_card("lsp_diagnostics", {"path": arg}, approve, emit)
            else:
                body = "\n".join(f"- {x['server']}: {'installed' if x['installed'] else 'not installed'} "
                                 f"{x['path']}" for x in lsp_status())
                self.add("system", "Language servers", body + "\nUse /lsp path/to/file.py for diagnostics.")
        elif cmd == "/files":
            self.run_tool_card("list_files", {"query": arg}, approve, emit)
        elif cmd == "/read":
            if arg:
                self.run_tool_card("read_file", {"path": arg}, approve, emit)
            else:
                self.add("error", "Usage", "/read path/to/file")
        elif cmd == "/search":
            if arg:
                self.run_tool_card("search_text", {"query": arg}, approve, emit)
            else:
                self.add("error", "Usage", "/search text")
        elif cmd == "/diff":
            self.run_tool_card("git_diff", {"path": arg}, approve, emit)
        elif cmd == "/run":
            if arg:
                self.run_tool_card("run_command", {"command": arg}, approve, emit)
            else:
                self.add("error", "Usage", "/run command")
        elif cmd == "/edit":
            if not arg:
                self.add("error", "Usage", "/edit path/to/file  or  /edit path/to/file :: instruction")
            elif "::" in arg:
                path, instruction = [x.strip() for x in arg.split("::", 1)]
                prompt = (f"Edit @{path}. Instruction: {instruction}. "
                          "Use the write_file tool with the complete new file content so Valley CLI can show a diff for approval. "
                          "If tools are unavailable, return the complete replacement in one code block and say it was not applied.")
                threading.Thread(target=self.generate,
                                 args=(prompt, emit, approve), daemon=True).start()
                self.add("activity", "Edit requested", f"@{path} - {instruction}")
            elif editor:
                editor(arg)
            else:
                self.add("system", "Edit", "Open the file in your editor, or use /edit path :: instruction.")
        elif cmd == "/voice":
            if arg:
                try:
                    code, obj = http_json("POST", self.backend_url + "/api/voice",
                                          {"text": arg}, timeout=30)
                    self.add("activity", "Voice queued", json.dumps(obj, indent=2))
                except Exception as e:
                    self.add("error", "Voice failed", str(e))
            else:
                self.add("error", "Usage", "/voice text to speak")
        elif cmd == "/quicktalk":
            if arg:
                try:
                    code, obj = http_json("POST", self.backend_url + "/api/email-video",
                                          {"name": "Matt", "text": arg, "topic": "", "context": ""},
                                          timeout=60)
                    self.add("activity", "QuickTalk queued",
                             json.dumps(obj, indent=2) + "\nSquare, 1 MB per minute, end card ai@givegigs.com + GiveGigs.com + logo.")
                except Exception as e:
                    self.add("error", "QuickTalk failed", str(e))
            else:
                self.add("error", "Usage", "/quicktalk text for the square video")
        elif cmd == "/auth":
            try:
                import valley as valley_main
                connected = bool(valley_main.load_key())
                meta = valley_main.auth_meta()
                body = (f"GiveGigs connected as {meta.get('identity', 'account')} "
                        f"({meta.get('storage', 'secure storage')})." if connected
                        else "GiveGigs not connected in CLI secure storage. Run: valley auth login")
            except Exception as e:
                body = f"Auth status unavailable: {e}"
            if arg == "login":
                body += "\nOpening https://givegigs.com/user/dashboard?tab=api-keys\nThen run: valley auth login"
                try:
                    import webbrowser
                    webbrowser.open("https://givegigs.com/user/dashboard?tab=api-keys")
                except Exception:
                    pass
            self.add("system", "GiveGigs auth", body)
        else:
            self.add("error", "Unknown command", f"{cmd}\nType /help or press Ctrl+P.")
        self.sync_config()
        emit({"type": "refresh"})
        return False


class RawTerminal:
    def __init__(self):
        self.old = None
        self.win_old_mode = None

    def __enter__(self):
        if os.name == "nt":
            try:
                import ctypes
                kernel = ctypes.windll.kernel32
                handle = kernel.GetStdHandle(-11)
                mode = ctypes.c_uint32()
                if kernel.GetConsoleMode(handle, ctypes.byref(mode)):
                    self.win_old_mode = mode.value
                    kernel.SetConsoleMode(handle, mode.value | 0x0004)
            except Exception:
                pass
        else:
            try:
                import termios, tty
                self.old = termios.tcgetattr(sys.stdin.fileno())
                tty.setcbreak(sys.stdin.fileno())
            except Exception:
                self.old = None
        sys.stdout.write("\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H")
        sys.stdout.flush()
        return self

    def __exit__(self, *exc):
        sys.stdout.write("\x1b[?25h\x1b[?1049l")
        sys.stdout.flush()
        if os.name == "nt" and self.win_old_mode is not None:
            try:
                import ctypes
                ctypes.windll.kernel32.SetConsoleMode(
                    ctypes.windll.kernel32.GetStdHandle(-11), self.win_old_mode)
            except Exception:
                pass
        elif self.old is not None:
            try:
                import termios
                termios.tcsetattr(sys.stdin.fileno(), termios.TCSADRAIN, self.old)
            except Exception:
                pass


_KEY_BUFFER = []

def read_key(timeout=0.08):
    """Return a normalized key name or one character. None on timeout."""
    if os.name == "nt":
        import msvcrt
        deadline = time.time() + timeout
        while time.time() < deadline:
            if msvcrt.kbhit():
                ch = msvcrt.getwch()
                if ch in ("\x00", "\xe0"):
                    code = msvcrt.getwch()
                    return {"H": "up", "P": "down", "K": "left", "M": "right",
                            "G": "home", "O": "end", "I": "pageup", "Q": "pagedown",
                            "S": "delete", "\x0f": "shift-tab"}.get(code, "unknown")
                return {"\r": "enter", "\n": "enter", "\x1b": "esc", "\t": "tab",
                        "\x08": "backspace", "\x03": "ctrl-c", "\x04": "ctrl-d",
                        "\x01": "ctrl-a", "\x0c": "ctrl-l", "\x0d": "enter",
                        "\x0e": "ctrl-n", "\x10": "ctrl-p", "\x12": "ctrl-r",
                        "\x14": "ctrl-t", "\x0f": "ctrl-o"}.get(ch, ch)
            time.sleep(0.01)
        return None
    if _KEY_BUFFER:
        return _KEY_BUFFER.pop(0)
    import select
    ready, _, _ = select.select([sys.stdin], [], [], timeout)
    if not ready:
        return None
    data = os.read(sys.stdin.fileno(), 4096)
    if not data:
        return "ctrl-d"
    text = data.decode(errors="replace")
    # Paste and fast typing arrive as one chunk. Split into keys so
    # "/help\r" behaves exactly like typing it character by character.
    if len(text) > 1 and not text.startswith("\x1b["):
        keys = []
        i = 0
        named = {"\r": "enter", "\n": "enter", "\t": "tab", "\x7f": "backspace",
                 "\x08": "backspace", "\x03": "ctrl-c", "\x04": "ctrl-d",
                 "\x01": "ctrl-a", "\x0c": "ctrl-l", "\x0e": "ctrl-n",
                 "\x10": "ctrl-p", "\x12": "ctrl-r", "\x14": "ctrl-t",
                 "\x0f": "ctrl-o", "\x1b": "esc"}
        while i < len(text):
            if text.startswith("\x1b[", i):
                j = i + 2
                while j < len(text) and not text[j].isalpha() and text[j] != "~":
                    j += 1
                seq_text = text[i:j + 1]
                keys.append({"\x1b[A": "up", "\x1b[B": "down", "\x1b[C": "right",
                             "\x1b[D": "left", "\x1b[H": "home", "\x1b[F": "end",
                             "\x1b[5~": "pageup", "\x1b[6~": "pagedown",
                             "\x1b[3~": "delete", "\x1b[Z": "shift-tab"}.get(seq_text, "unknown"))
                i = j + 1
            else:
                keys.append(named.get(text[i], text[i]))
                i += 1
        _KEY_BUFFER.extend(keys[1:])
        return keys[0]
    seq = {"\x1b[A": "up", "\x1b[B": "down", "\x1b[C": "right", "\x1b[D": "left",
           "\x1b[H": "home", "\x1b[F": "end", "\x1b[5~": "pageup",
           "\x1b[6~": "pagedown", "\x1b[3~": "delete", "\x1b[Z": "shift-tab",
           "\r": "enter", "\n": "enter", "\x1b": "esc", "\t": "tab",
           "\x7f": "backspace", "\x08": "backspace", "\x03": "ctrl-c",
           "\x04": "ctrl-d", "\x01": "ctrl-a", "\x0c": "ctrl-l",
           "\x0e": "ctrl-n", "\x10": "ctrl-p", "\x12": "ctrl-r",
           "\x14": "ctrl-t", "\x0a": "ctrl-j", "\x0f": "ctrl-o"}
    if text in seq:
        return seq[text]
    if text.startswith("\x1b\r") or text.startswith("\x1b\n"):
        return "alt-enter"
    return text


class ValleyTUI:
    def __init__(self, core: ValleyCLI):
        self.core = core
        self.input = ""
        self.cursor = 0
        self.history = []
        self.history_index = None
        self.scroll = 0
        self.events = Queue()
        self.modal = None
        self.suggestion_index = 0
        self.started = time.time()
        self._last_screen = ""
        if not core.entries:
            core.add("system", "Valley Forever",
                     "Ask anything. Mention files with @path. Type / for commands.\n"
                     "Ctrl+P palette - Ctrl+O model - Ctrl+A agent - Ctrl+T theme - Ctrl+R sessions.")

    def theme(self):
        return THEMES[self.core.session.theme]

    def c(self, name, text, bold=False):
        code = self.theme().get(name, "255")
        return f"\x1b[{'1;' if bold else ''}38;5;{code}m{text}\x1b[0m"

    def emit(self, event):
        self.events.put(event)

    def approve(self, title, body):
        done = threading.Event()
        box = {"value": False, "done": done}
        self.events.put({"type": "approval", "title": title, "body": body, "box": box})
        done.wait()
        return box["value"]

    def choose(self, title, options):
        if not options:
            return None
        self.modal = {"kind": "picker", "title": title, "options": options, "index": 0}
        while self.modal:
            self.render()
            key = read_key(0.2)
            if key is None:
                self.drain_events()
                continue
            modal = self.modal
            if key == "esc" or key == "ctrl-c":
                self.modal = None
                return None
            if key == "up":
                modal["index"] = (modal["index"] - 1) % len(options)
            elif key == "down":
                modal["index"] = (modal["index"] + 1) % len(options)
            elif key == "enter":
                value = options[modal["index"]][0]
                self.modal = None
                return value
            elif isinstance(key, str) and len(key) == 1 and key.isprintable():
                hits = [i for i, (_, label, _) in enumerate(options)
                        if label.lower().startswith(key.lower())]
                if hits:
                    modal["index"] = hits[0]
        return None

    def editor(self, raw_path):
        p = safe_project_path(self.core.cwd, raw_path)
        old = p.read_text(encoding="utf-8", errors="replace") if p.exists() else ""
        editor = os.environ.get("VISUAL") or os.environ.get("EDITOR")
        if not editor:
            editor = "notepad" if os.name == "nt" else "nano"
        sys.stdout.write("\x1b[?25h\x1b[?1049l")
        sys.stdout.flush()
        try:
            subprocess.run(f'{editor} "{p}"', shell=True)
        finally:
            sys.stdout.write("\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H")
            sys.stdout.flush()
        new = p.read_text(encoding="utf-8", errors="replace") if p.exists() else ""
        if new == old:
            self.core.add("activity", "Edit", f"No changes to {raw_path}")
            return
        # Editor already wrote the file. Show the diff card and offer revert.
        diff = unified_diff(raw_path, old, new)
        keep = self.approve(f"Keep edit to {raw_path}?", diff)
        if not keep:
            p.write_text(old, encoding="utf-8")
            self.core.add("activity", "Edit reverted", raw_path)
        else:
            self.core.add("tool", "Edit kept", diff[:30000])

    def suggestions(self):
        text = self.input[:self.cursor]
        if text.startswith("/") and " " not in text:
            q = text.lower()
            return [(name, desc) for name, desc in SLASH_COMMANDS if name.startswith(q)][:8]
        m = re.search(r"@([^\s]*)$", text)
        if m:
            return [("@" + f, "attach file") for f in fuzzy_files(self.core.cwd, m.group(1), 8)]
        return []

    def apply_suggestion(self):
        rows = self.suggestions()
        if not rows:
            return
        value = rows[min(self.suggestion_index, len(rows) - 1)][0]
        before = self.input[:self.cursor]
        after = self.input[self.cursor:]
        if before.startswith("/") and " " not in before:
            self.input = value + " " + after
            self.cursor = len(value) + 1
        else:
            start = before.rfind("@")
            self.input = before[:start] + value + " " + after
            self.cursor = start + len(value) + 1
        self.suggestion_index = 0

    def transcript_lines(self, width):
        lines = []
        colors = {"user": "user", "assistant": "accent", "activity": "muted",
                  "tool": "ok", "system": "accent2", "error": "err"}
        icons = {"user": ">", "assistant": "*", "activity": "-", "tool": "#",
                 "system": "V", "error": "!"}
        for entry in self.core.entries:
            kind = entry.get("kind", "system")
            title = entry.get("title", kind.title())
            lines.append(self.c(colors.get(kind, "text"),
                                f"{icons.get(kind, '-')} {title}", bold=True))
            for line in wrap_text(entry.get("body", ""), width - 4):
                if line.startswith("+") and not line.startswith("+++"):
                    lines.append("  " + self.c("ok", line))
                elif line.startswith("-") and not line.startswith("---"):
                    lines.append("  " + self.c("err", line))
                else:
                    lines.append("  " + line)
            lines.append("")
        return lines

    def render(self):
        size = shutil.get_terminal_size((110, 34))
        width = max(60, size.columns)
        height = max(18, size.lines)
        session = self.core.session
        spinner = "|/-\\"[int(time.time() * 8) % 4] if self.core.busy else "*"
        header = [
            self.c("accent", "VALLEY FOREVER", bold=True) + self.c("muted", f"  CLI v{VERSION}  {TAGLINE}"),
            self.c("muted", f"{AGENTS[session.agent]['label']} - {session.provider}/{session.model} - "
                            f"{self.core.cwd}"),
        ]
        suggestions = self.suggestions()
        suggestion_lines = []
        if suggestions and not self.modal:
            for i, (value, desc) in enumerate(suggestions):
                marker = ">" if i == self.suggestion_index else " "
                suggestion_lines.append(self.c("accent" if i == self.suggestion_index else "muted",
                                               f" {marker} {value}  {desc}"))
        input_lines = wrap_text(self.input or "Ask Valley, /command, or @file", width - 6)
        input_box = [self.c("accent", "+" + "-" * (width - 2) + "+")]
        for i, line in enumerate(input_lines[:4]):
            prefix = "> " if i == 0 else "  "
            shown = line if self.input else self.c("muted", line)
            input_box.append(self.c("accent", "|") + " " + prefix + shown +
                             " " * max(0, width - 5 - len(line)) + self.c("accent", "|"))
        input_box.append(self.c("accent", "+" + "-" * (width - 2) + "+"))
        status = self.c("panel", " " + self.core.status_text()[:width - 2].ljust(width - 2))
        footer = self.c("muted", f"{spinner} Enter send  Tab complete  Ctrl+P palette  "
                                 "Ctrl+O model  Ctrl+A agent  Ctrl+T theme  Ctrl+R sessions  "
                                 "Shift+Tab permissions  Esc cancel")
        fixed = len(header) + len(suggestion_lines) + len(input_box) + 2
        view_h = max(5, height - fixed)
        if self.modal:
            body = self.modal_lines(width, view_h)
        else:
            lines = self.transcript_lines(width)
            max_scroll = max(0, len(lines) - view_h)
            self.scroll = min(self.scroll, max_scroll)
            end = len(lines) - self.scroll
            start = max(0, end - view_h)
            body = lines[start:end]
            body += [""] * (view_h - len(body))
        screen = header + body + suggestion_lines + input_box + [status, footer[:width]]
        rendered = "\n".join(screen[:height])
        if rendered == self._last_screen:
            return
        self._last_screen = rendered
        sys.stdout.write("\x1b[H" + rendered + "\x1b[J")
        sys.stdout.flush()

    def modal_lines(self, width, height):
        modal = self.modal
        lines = [self.c("accent", "+" + "-" * (width - 4) + "+"),
                 self.c("accent", "| ") + self.c("text", modal["title"], bold=True)]
        if modal["kind"] == "picker":
            for i, (_, label, detail) in enumerate(modal["options"][:height - 5]):
                marker = ">" if i == modal["index"] else " "
                line = f" {marker} {label}" + (f" - {detail}" if detail else "")
                lines.append(self.c("accent" if i == modal["index"] else "muted", line[:width - 4]))
            lines.append(self.c("muted", " Up/down choose - Enter select - Esc cancel"))
        elif modal["kind"] == "approval":
            body = wrap_text(modal["body"], width - 8)
            scroll = modal.get("scroll", 0)
            for line in body[scroll:scroll + height - 6]:
                if line.startswith("+"):
                    lines.append("  " + self.c("ok", line))
                elif line.startswith("-"):
                    lines.append("  " + self.c("err", line))
                else:
                    lines.append("  " + line)
            lines.append(self.c("warn", " Approve? y yes - n no - a auto this session - PgUp/PgDn scroll - Esc no"))
        lines.append(self.c("accent", "+" + "-" * (width - 4) + "+"))
        return (lines + [""] * height)[:height]

    def drain_events(self):
        while True:
            try:
                event = self.events.get_nowait()
            except Empty:
                return
            if event.get("type") == "approval":
                self.modal = {"kind": "approval", "title": event["title"],
                              "body": event["body"], "box": event["box"], "scroll": 0}

    def submit(self):
        text = self.input.strip()
        if not text:
            return False
        self.history.append(text)
        self.history_index = None
        self.input = ""
        self.cursor = 0
        self.scroll = 0
        if text.startswith("/"):
            result = self.core.handle_slash(text, self.choose, self.approve,
                                            self.emit, self.editor)
            if text.split()[0] in ("/help", "/tools", "/status"):
                self.scroll = 100000
            return result
        if self.core.busy:
            self.core.add("error", "Busy", "Valley is already working. Esc cancels the current turn.")
            return False
        threading.Thread(target=self.core.generate,
                         args=(text, self.emit, self.approve), daemon=True).start()
        return False

    def palette(self):
        options = [(name, name, desc) for name, desc in SLASH_COMMANDS]
        picked = self.choose("Command palette", options)
        if picked:
            self.input = picked + " "
            self.cursor = len(self.input)

    def cycle_permissions(self):
        order = ["plan", "ask", "auto"]
        cur = self.core.session.permissions
        self.core.session.permissions = order[(order.index(cur) + 1) % len(order)]
        self.core.add("activity", "Permissions", self.core.session.permissions)
        self.core.sync_config()

    def run(self):
        with RawTerminal():
            while True:
                self.drain_events()
                self.render()
                key = read_key(0.08)
                if key is None:
                    continue
                if self.modal and self.modal.get("kind") == "approval":
                    box = self.modal["box"]
                    if key in ("y", "Y", "enter"):
                        box["value"] = True
                    elif key in ("a", "A"):
                        self.core.session.permissions = "auto"
                        self.core.sync_config()
                        box["value"] = True
                    elif key == "pageup":
                        self.modal["scroll"] = max(0, self.modal.get("scroll", 0) - 10)
                        continue
                    elif key == "pagedown":
                        self.modal["scroll"] = self.modal.get("scroll", 0) + 10
                        continue
                    else:
                        box["value"] = False
                    self.modal = None
                    box["done"].set()
                    continue
                if key == "ctrl-d":
                    break
                if key == "ctrl-c":
                    if self.core.busy:
                        self.core.cancel.set()
                        self.core.add("activity", "Interrupted", "Current turn cancelled.")
                    elif self.input:
                        self.input = ""
                        self.cursor = 0
                    else:
                        break
                elif key == "esc":
                    if self.core.busy:
                        self.core.cancel.set()
                    else:
                        self.input = ""
                        self.cursor = 0
                elif key == "enter":
                    if self.submit():
                        break
                elif key in ("alt-enter", "ctrl-j"):
                    self.input = self.input[:self.cursor] + "\n" + self.input[self.cursor:]
                    self.cursor += 1
                elif key == "tab":
                    self.apply_suggestion()
                elif key == "backspace":
                    if self.cursor > 0:
                        self.input = self.input[:self.cursor - 1] + self.input[self.cursor:]
                        self.cursor -= 1
                elif key == "delete":
                    self.input = self.input[:self.cursor] + self.input[self.cursor + 1:]
                elif key == "left":
                    self.cursor = max(0, self.cursor - 1)
                elif key == "right":
                    self.cursor = min(len(self.input), self.cursor + 1)
                elif key == "home":
                    self.cursor = 0
                elif key == "end":
                    self.cursor = len(self.input)
                elif key == "pageup":
                    self.scroll += 12
                elif key == "pagedown":
                    self.scroll = max(0, self.scroll - 12)
                elif key == "up":
                    rows = self.suggestions()
                    if rows:
                        self.suggestion_index = (self.suggestion_index - 1) % len(rows)
                    elif self.history:
                        self.history_index = (len(self.history) - 1 if self.history_index is None
                                              else max(0, self.history_index - 1))
                        self.input = self.history[self.history_index]
                        self.cursor = len(self.input)
                elif key == "down":
                    rows = self.suggestions()
                    if rows:
                        self.suggestion_index = (self.suggestion_index + 1) % len(rows)
                    elif self.history and self.history_index is not None:
                        self.history_index += 1
                        if self.history_index >= len(self.history):
                            self.history_index = None
                            self.input = ""
                        else:
                            self.input = self.history[self.history_index]
                        self.cursor = len(self.input)
                elif key == "ctrl-p":
                    self.palette()
                elif key == "ctrl-o":
                    self.core.handle_slash("/model", self.choose, self.approve,
                                           self.emit, self.editor)
                elif key == "ctrl-r":
                    self.core.handle_slash("/sessions", self.choose, self.approve,
                                           self.emit, self.editor)
                elif key == "ctrl-t":
                    self.core.handle_slash("/theme", self.choose, self.approve,
                                           self.emit, self.editor)
                elif key == "ctrl-a":
                    self.core.handle_slash("/agent", self.choose, self.approve,
                                           self.emit, self.editor)
                elif key == "ctrl-l":
                    self.core.entries = []
                elif key == "shift-tab":
                    self.cycle_permissions()
                elif isinstance(key, str) and len(key) == 1 and key.isprintable():
                    self.input = self.input[:self.cursor] + key + self.input[self.cursor:]
                    self.cursor += 1
                    self.suggestion_index = 0
                elif isinstance(key, str) and len(key) > 1 and key.isprintable():
                    self.input = self.input[:self.cursor] + key + self.input[self.cursor:]
                    self.cursor += len(key)
        self.core.sync_config()
        print(f"Valley session saved: {self.core.session.id}")
        print(f"Resume: valley resume {self.core.session.id}")
        return 0


def run_plain(core: ValleyCLI, first_prompt=""):
    print(f"VALLEY FOREVER CLI v{VERSION} - {TAGLINE}")
    print(core.status_text())
    print("Type /help, @file to attach, /quit to exit.")
    printed = 0

    def emit(event):
        nonlocal printed
        if event.get("type") == "text":
            sys.stdout.write(event["text"])
            sys.stdout.flush()
        elif event.get("type") == "entry":
            entry = event["entry"]
            if entry.get("kind") != "assistant":
                print(f"\n[{entry.get('title')}] {entry.get('body', '')[:4000]}")

    def handle(text):
        if text.startswith("/"):
            before = len(core.entries)
            result = core.handle_slash(text, core.choose_plain, core.approve_plain, emit)
            for entry in core.entries[before:]:
                print(f"\n[{entry.get('title')}]\n{entry.get('body', '')[:12000]}")
            return result
        print()
        core.generate(text, emit, core.approve_plain)
        print()
        return False

    if first_prompt:
        return 0 if handle(first_prompt) else 0
    while True:
        try:
            text = input("\nvalley> ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if not text:
            continue
        if handle(text):
            break
    core.sync_config()
    print(f"Session saved: {core.session.id}  Resume: valley resume {core.session.id}")
    return 0


def run_cli(backend_url="http://127.0.0.1:8765", cwd=None, session_id=None,
            resume=False, provider=None, model=None, agent=None, theme=None,
            plain=False, prompt=""):
    core = ValleyCLI(backend_url, cwd, session_id, resume, provider, model, agent, theme)
    if plain or not sys.stdin.isatty() or not sys.stdout.isatty() or os.environ.get("TERM") == "dumb":
        return run_plain(core, prompt)
    if prompt:
        # One-shot prompt still gets the TUI transcript, prefilled for review.
        tui = ValleyTUI(core)
        tui.input = prompt
        tui.cursor = len(prompt)
        return tui.run()
    return ValleyTUI(core).run()


if __name__ == "__main__":
    raise SystemExit(run_cli())
