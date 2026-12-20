#!/usr/bin/env python3
"""Lane B tests: bridge API, state validation, launcher allowlist, UI hooks,
shell scripts, installer. Run: python3 -m unittest discover -s tests -v"""
import json
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "bridge"))
import valley_bridge as vb  # noqa: E402


class BridgeCase(unittest.TestCase):
    demo = True

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.bridge = vb.Bridge(self.tmp.name, demo=self.demo)
        from http.server import ThreadingHTTPServer
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), vb.make_handler(self.bridge))
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.tmp.cleanup()

    def req(self, path, body=None, headers=None, raw=False):
        url = f"http://127.0.0.1:{self.port}{path}"
        data = None
        hdrs = dict(headers or {})
        if body is not None:
            data = body if raw else json.dumps(body).encode()
            hdrs.setdefault("Content-Type", "application/json")
        request = urllib.request.Request(url, data=data, headers=hdrs,
                                         method="POST" if body is not None else "GET")
        try:
            with urllib.request.urlopen(request, timeout=5) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    def jreq(self, path, body=None, **kw):
        code, text = self.req(path, body, **kw)
        return code, json.loads(text)


class TestBridge(BridgeCase):
    def test_health_and_index(self):
        code, data = self.jreq("/api/health")
        self.assertEqual((code, data["ok"], data["mode"]), (200, True, "demo"))
        code, html = self.req("/")
        self.assertEqual(code, 200)
        self.assertIn("Valley", html)

    def test_static_confinement(self):
        for path in ("/../apps.json", "/%2e%2e/apps.json", "/bridge/valley_bridge.py"):
            code, _ = self.req(path)
            self.assertIn(code, (403, 404), path)

    def test_apps_manifest(self):
        code, data = self.jreq("/api/apps")
        self.assertEqual(code, 200)
        self.assertEqual(set(data["apps"]), {"browser", "files", "terminal", "settings"})

    def test_launch_allowlist_only(self):
        code, data = self.jreq("/api/launch", {"app": "terminal"})
        self.assertEqual((code, data["mode"]), (200, "demo"))  # simulated, nothing spawned
        for bad in ({"app": "rm"}, {"app": "terminal", "args": ["-rf"]},
                    {"app": ["terminal"]}, {}, {"app": "../../bin/sh"}):
            code, _ = self.jreq("/api/launch", bad)
            self.assertIn(code, (400, 404), bad)

    def test_cross_origin_and_content_type_refused(self):
        code, _ = self.jreq("/api/launch", {"app": "terminal"},
                            headers={"Origin": "http://evil.example"})
        self.assertEqual(code, 403)
        code, _ = self.req("/api/launch", b'{"app":"terminal"}', raw=True,
                           headers={"Content-Type": "text/plain"})
        self.assertEqual(code, 400)

    def test_state_round_trip_and_validation(self):
        code, data = self.jreq("/api/state", {"background": "sunset", "outfit": "business",
                                              "largeText": True})
        self.assertEqual(code, 200)
        self.assertEqual(data["state"]["background"], "sunset")
        code, data = self.jreq("/api/state")
        self.assertEqual(data["state"]["outfit"], "business")
        saved = json.loads((Path(self.tmp.name) / "state.json").read_text())
        self.assertTrue(saved["largeText"])
        for bad in ({"background": "lava"}, {"outfit": "pajamas"},
                    {"largeText": "yes"}, {"volume": 11}):
            code, _ = self.jreq("/api/state", bad)
            self.assertEqual(code, 400, bad)
        # Rejected patches must not clobber good state.
        _, data = self.jreq("/api/state")
        self.assertEqual(data["state"]["background"], "sunset")

    def test_state_survives_reload_and_corruption(self):
        self.bridge.save_state({"background": "forest"})
        self.assertEqual(vb.Bridge(self.tmp.name, demo=True).state["background"], "forest")
        (Path(self.tmp.name) / "state.json").write_text("{corrupt")
        self.assertEqual(vb.Bridge(self.tmp.name, demo=True).state, vb.DEFAULT_STATE)


class TestLiveLaunchFallback(BridgeCase):
    demo = False

    def test_missing_apps_report_honestly(self):
        # This dev box has none of the kiosk apps; on the stick they exist.
        # Either way: settings falls back to the in-UI dialog, others 200/503,
        # and nothing outside the allowlist ever runs.
        code, data = self.jreq("/api/launch", {"app": "settings"})
        self.assertEqual(code, 200)
        self.assertTrue(data.get("binary") or data.get("action") == "open-settings-ui")
        code, _ = self.jreq("/api/launch", {"app": "browser"})
        self.assertIn(code, (200, 503))


class TestUiAndScripts(unittest.TestCase):
    def read(self, rel):
        return (ROOT / rel).read_text()

    def test_no_external_resources(self):
        for rel in ("www/index.html", "www/styles.css", "www/app.js"):
            text = self.read(rel)
            self.assertNotIn("http://", text.replace("http://127.0.0.1", ""), rel)
            self.assertNotIn("https://", text, rel)

    def test_accessibility_hooks(self):
        html, css, js = self.read("www/index.html"), self.read("www/styles.css"), self.read("www/app.js")
        for needle in ('class="skip-link"', 'aria-live="polite"', 'role="status"',
                       "<dialog", 'aria-labelledby="settings-title"',
                       'for="composer-input"', "Alt+1", "Ctrl+Alt+F2"):
            self.assertIn(needle, html)
        for needle in ("prefers-reduced-motion", ":focus-visible",
                       'data-high-contrast="true"', 'data-large-text="true"',
                       "min-height:48px"):
            self.assertIn(needle, css)
        for needle in ("valley:background", "valley:outfit", "window.ValleyKiosk",
                       "textContent", "localStorage"):
            self.assertIn(needle, js)
        self.assertNotIn("innerHTML", js)  # chat text can never inject markup

    def test_backgrounds_and_outfits_consistent(self):
        html, js = self.read("www/index.html"), self.read("www/app.js")
        for bg in vb.BACKGROUNDS:
            self.assertIn(f'value="{bg}"', html)
            self.assertIn(f'"{bg}"', js)
        for outfit in vb.OUTFITS:
            self.assertIn(f'value="{outfit}"', html)

    def test_apps_json_argv_only(self):
        apps = json.loads(self.read("apps.json"))["apps"]
        self.assertEqual(set(apps), {"browser", "files", "terminal", "settings"})
        for spec in apps.values():
            for argv in spec["candidates"]:
                self.assertIsInstance(argv, list)
                self.assertTrue(all(isinstance(a, str) and ";" not in a and "|" not in a
                                    for a in argv))

    def test_shell_scripts_syntax_and_flags(self):
        for rel in ("kiosk/valley-kiosk.sh", "scripts/install.sh", "scripts/demo.sh"):
            subprocess.run(["sh", "-n", str(ROOT / rel)], check=True)
        kiosk = self.read("kiosk/valley-kiosk.sh")
        for needle in ("cage -s", "--kiosk", "--ozone-platform=wayland",
                       "file://", "/api/health", "VALLEY_GPU", "trap cleanup"):
            self.assertIn(needle, kiosk)

    def test_installer_dry_run_and_apply(self):
        with tempfile.TemporaryDirectory() as tmp:
            dry = subprocess.run(["sh", str(ROOT / "scripts/install.sh"),
                                  "--destdir", tmp], capture_output=True, text=True)
            self.assertEqual(dry.returncode, 0, dry.stderr)
            self.assertIn("dry-run", dry.stdout)
            self.assertFalse((Path(tmp) / "usr/local/share/valley-kiosk").exists())
            applied = subprocess.run(["sh", str(ROOT / "scripts/install.sh"),
                                      "--apply", "--destdir", tmp],
                                     capture_output=True, text=True)
            self.assertEqual(applied.returncode, 0, applied.stderr)
            share = Path(tmp) / "usr/local/share/valley-kiosk"
            for rel in ("www/index.html", "www/app.js", "bridge/valley_bridge.py",
                        "apps.json", "kiosk/valley-kiosk.sh"):
                self.assertTrue((share / rel).is_file(), rel)
            wrapper = Path(tmp) / "usr/local/bin/valley-kiosk.sh"
            self.assertIn("VALLEY_HOME=/usr/local/share/valley-kiosk", wrapper.read_text())
            unit = Path(tmp) / "usr/local/lib/systemd/user/valley-kiosk.service"
            self.assertIn("Restart=on-failure", unit.read_text())


if __name__ == "__main__":
    unittest.main()
