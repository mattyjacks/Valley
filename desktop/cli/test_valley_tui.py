#!/usr/bin/env python3
"""Valley CLI TUI unit tests. Run: python -m unittest test_valley_tui -v"""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import valley_tui as vt


class ValleyTuiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.cwd = Path(self.tmp.name)
        (self.cwd / "hello.py").write_text("print('hello valley')\n", encoding="utf-8")
        (self.cwd / ".env").write_text("API_KEY=super-secret-value\n", encoding="utf-8")
        self.env = patch.dict(os.environ, {
            "XDG_CONFIG_HOME": str(self.cwd / "config"),
            "XDG_DATA_HOME": str(self.cwd / "data"),
            "APPDATA": str(self.cwd / "config"),
            "LOCALAPPDATA": str(self.cwd / "data"),
        })
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_mentions_attach_text_and_refuse_secret(self):
        prompt, atts = vt.expand_mentions(self.cwd, "Review @hello.py and @.env")
        self.assertIn("hello valley", prompt)
        self.assertNotIn("super-secret-value", prompt)
        self.assertEqual([a["ok"] for a in atts], [True, False])

    def test_redact_share_exports(self):
        s = vt.Session(cwd=str(self.cwd), title="Test api_key=abcdef123456")
        s.messages = [{"role": "user", "content": "key sk-1234567890abcdef please"},
                      {"role": "assistant", "content": "Done"}]
        for fmt in ("html", "md", "json"):
            p = vt.share_session(s, fmt, self.cwd / "shares")
            text = p.read_text(encoding="utf-8")
            self.assertNotIn("sk-1234567890abcdef", text)
            self.assertIn("redacted", text.lower())

    def test_session_resume_round_trip(self):
        store = vt.SessionStore()
        s = vt.Session(cwd=str(self.cwd), provider="ollama", model="qwen3:8b",
                       agent="forge", theme="synthwave")
        s.messages = [{"role": "user", "content": "Build it"}]
        store.save(s)
        loaded = store.load(s.id[:12])
        self.assertEqual(loaded.model, "qwen3:8b")
        self.assertEqual(loaded.agent, "forge")
        self.assertEqual(store.latest().id, s.id)

    def test_diff_approval_reject_and_approve(self):
        target = self.cwd / "hello.py"
        runner = vt.ToolRunner(self.cwd, "ask", approve=lambda title, body: False)
        result = runner.run("write_file", {"path": "hello.py", "content": "print('new')\n"})
        self.assertFalse(result["ok"])
        self.assertIn("-print('hello valley')", result["diff"])
        self.assertEqual(target.read_text(), "print('hello valley')\n")
        runner = vt.ToolRunner(self.cwd, "ask", approve=lambda title, body: True)
        result = runner.run("write_file", {"path": "hello.py", "content": "print('new')\n"})
        self.assertTrue(result["ok"])
        self.assertEqual(target.read_text(), "print('new')\n")

    def test_plan_mode_and_command_approval(self):
        runner = vt.ToolRunner(self.cwd, "plan", approve=lambda title, body: True)
        self.assertFalse(runner.run("run_command", {"command": "echo hi"})["ok"])
        runner = vt.ToolRunner(self.cwd, "ask", approve=lambda title, body: False)
        self.assertFalse(runner.run("run_command", {"command": "echo hi"})["ok"])
        runner = vt.ToolRunner(self.cwd, "ask", approve=lambda title, body: False)
        result = runner.run("run_command", {"command": "git status --short"})
        self.assertIn("approved", result)
        self.assertTrue(result["approved"])

    def test_catalogs_and_slash_commands(self):
        self.assertIn("valley", vt.THEMES)
        self.assertIn("forge", vt.AGENTS)
        self.assertIn("ollama", vt.PROVIDERS)
        names = {name for name, _ in vt.SLASH_COMMANDS}
        self.assertTrue({"/model", "/provider", "/agent", "/theme", "/sessions",
                         "/share", "/lsp", "/diff"}.issubset(names))

    def test_lsp_status_and_missing_server(self):
        rows = vt.lsp_status()
        self.assertTrue(any(r["server"] == "pyright-langserver" for r in rows))
        with patch.object(vt.shutil, "which", return_value=None):
            result = vt.lsp_diagnostics(self.cwd, "hello.py")
        self.assertFalse(result["ok"])
        self.assertIn("pyright-langserver", result["install_one_of"])

    def test_core_slash_switches_and_share(self):
        core = vt.ValleyCLI("http://127.0.0.1:9", cwd=self.cwd)
        core.handle_slash("/theme synthwave", core.choose_plain, core.approve_plain)
        core.handle_slash("/agent forge", core.choose_plain, core.approve_plain)
        core.handle_slash("/provider ollama", core.choose_plain, core.approve_plain)
        core.handle_slash("/model qwen3:8b", core.choose_plain, core.approve_plain)
        core.handle_slash("/permissions plan", core.choose_plain, core.approve_plain)
        self.assertEqual(core.session.theme, "synthwave")
        self.assertEqual(core.session.agent, "forge")
        self.assertEqual(core.session.provider, "ollama")
        self.assertEqual(core.session.model, "qwen3:8b")
        self.assertEqual(core.session.permissions, "plan")
        core.handle_slash("/share md", core.choose_plain, core.approve_plain)
        self.assertTrue(any("Share export ready" in e["title"] for e in core.entries))

    def test_tui_suggestions_and_render(self):
        core = vt.ValleyCLI("http://127.0.0.1:9", cwd=self.cwd)
        tui = vt.ValleyTUI(core)
        tui.input = "/mo"
        tui.cursor = len(tui.input)
        self.assertIn("/model", [x[0] for x in tui.suggestions()])
        tui.apply_suggestion()
        self.assertTrue(tui.input.startswith("/model"))
        tui.input = "Review @hel"
        tui.cursor = len(tui.input)
        self.assertIn("@hello.py", [x[0] for x in tui.suggestions()])
        lines = tui.transcript_lines(90)
        self.assertTrue(lines)
        modal = {"kind": "picker", "title": "Model", "index": 0,
                 "options": [("gemma", "gemma", "current")]}
        tui.modal = modal
        self.assertTrue(any("Model" in line for line in tui.modal_lines(90, 12)))

    def test_config_never_saves_keys(self):
        cfg = vt.load_cli_config()
        cfg["api_key"] = "should-not-save"
        cfg["theme"] = "ember"
        vt.save_cli_config(cfg)
        saved = json.loads((vt.config_dir() / "cli.json").read_text())
        self.assertNotIn("api_key", saved)
        self.assertEqual(saved["theme"], "ember")


if __name__ == "__main__":
    unittest.main()
