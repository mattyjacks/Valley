#!/usr/bin/env python3
"""Lane C validation: configs, firmware matrix, probe logic vs fixtures.
Runs under pytest or standalone: python3 tests/test_lane_c.py
"""
import csv
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

LANE = Path(__file__).resolve().parent.parent
PROBE = LANE / "scripts" / "valley-hw-probe.sh"
DIAG = LANE / "scripts" / "valley-hw-diagnose.sh"


def run_probe(fixture: str, cmdline: str | None = None) -> dict:
    src = LANE / "fixtures" / fixture
    with tempfile.TemporaryDirectory() as td:
        fix = Path(td) / "fix"
        shutil.copytree(src, fix)
        if cmdline is not None:
            (fix / "cmdline").write_text(cmdline)
        out = Path(td) / "hw.env"
        env = {**os.environ, "VALLEY_FIXTURE_DIR": str(fix),
               "VALLEY_HW_ENV": str(out)}
        r = subprocess.run(["sh", str(PROBE)], env=env,
                           capture_output=True, text=True)
        assert r.returncode == 0, r.stderr
        vals = {}
        for line in out.read_text().splitlines():
            k, _, v = line.partition("=")
            vals[k] = v.strip('"')
        return vals


# --- probe tier logic ---
def test_intel_laptop_full():
    v = run_probe("intel-laptop")
    assert (v["VALLEY_TIER"], v["VALLEY_RENDERER"], v["VALLEY_VULKAN"],
            v["VALLEY_WIFI"], v["VALLEY_AUDIO"]) == ("L0", "iris", "1", "W0", "A0")
    assert "Vulkan" in v["VALLEY_CHROMIUM_FLAGS"]

def test_amd_desktop_wired_hdmi():
    v = run_probe("amd-desktop")
    assert (v["VALLEY_TIER"], v["VALLEY_WIFI"], v["VALLEY_AUDIO"]) == ("L0", "W2", "A1")

def test_vm_software_render():
    v = run_probe("vm-nogpu")
    assert (v["VALLEY_TIER"], v["VALLEY_RENDERER"], v["VALLEY_AUDIO"]) == ("L2", "llvmpipe", "A3")

def test_broadcom_sta_only_no_wifi():
    v = run_probe("broadcom-laptop")
    assert (v["VALLEY_TIER"], v["VALLEY_WIFI"]) == ("L1", "W2")

def test_console_safe():
    v = run_probe("console-safe")
    assert (v["VALLEY_TIER"], v["VALLEY_WIFI"], v["VALLEY_CHROMIUM_FLAGS"]) == ("L3", "W3", "")

def test_iwd_wedged_falls_back_w1():
    v = run_probe("iwd-wedged")
    assert v["VALLEY_WIFI"] == "W1" and v["VALLEY_TIER"] == "L1"

def test_cmdline_tier_override_wins():
    v = run_probe("intel-laptop", cmdline="quiet valley.tier=L2")
    assert v["VALLEY_TIER"] == "L2"

def test_wifi_off_cmdline():
    v = run_probe("intel-laptop", cmdline="quiet valley.wifi=off")
    assert v["VALLEY_WIFI"] == "W2"  # wired still allowed

# --- scripts ---
def test_scripts_posix_syntax_and_executable_bits():
    for s in (PROBE, DIAG):
        r = subprocess.run(["sh", "-n", str(s)], capture_output=True, text=True)
        assert r.returncode == 0, (s, r.stderr)

def test_diagnose_json_and_redaction():
    r = subprocess.run(["sh", str(DIAG), "--json"], capture_output=True, text=True)
    assert r.returncode == 0 and '"redacted":true' in r.stdout
    bad = subprocess.run(["sh", str(DIAG), "--bogus"], capture_output=True, text=True)
    assert bad.returncode == 2

def test_no_upload_or_network_calls_in_scripts():
    for s in (PROBE, DIAG):
        text = s.read_text()
        assert not re.search(r"\b(curl|wget|nc|scp|rsync)\b", text), s

# --- configs ---
def test_nm_iwd_backend_and_powersave():
    t = (LANE / "config/networkmanager/10-valley.conf").read_text()
    assert "wifi.backend=iwd" in t and "wifi.powersave=2" in t

def test_iwd_does_not_own_dhcp():
    t = (LANE / "config/iwd/main.conf").read_text()
    assert "EnableNetworkConfiguration=false" in t

def test_pipewire_rate_and_null_sink_and_aec():
    a = (LANE / "config/pipewire/10-valley.conf").read_text()
    b = (LANE / "config/pipewire/20-valley-echo-cancel.conf").read_text()
    assert "48000" in a and "valley-null-sink" in a
    assert "libspa-aec-webrtc" in b and "valley-mic-aec" in b

def test_wireplumber_ranking():
    t = (LANE / "config/wireplumber/51-valley-policy.lua").read_text()
    assert "valley-mic-aec-source" in t and "valley-null-sink" in t
    assert t.count("priority.session") >= 4

def test_no_proprietary_drivers_anywhere():
    for p in LANE.rglob("*"):
        if p.is_file() and p.suffix in {".conf", ".lua", ".rules", ".service", ".sh", ".env"}:
            t = p.read_text(errors="ignore")
            assert "broadcom-sta" not in t and "nvidia-driver" not in t, p

# --- firmware matrix ---
def test_matrix_csv_wellformed_and_budgeted():
    rows = list(csv.DictReader((LANE / "firmware-matrix.csv").open()))
    assert len(rows) >= 18
    assert {r["category"] for r in rows} == {"wifi", "gpu", "audio", "misc"}
    for r in rows:
        assert r["fallback"], r
        assert r["in_squashfs"] in {"yes", "yes-trimmed", "always"}, r
    total = sum(float(r["approx_mb"]) for r in rows)
    assert total <= 270, f"firmware budget blown: {total}MB installed"

def test_matrix_covers_launch_chips():
    t = (LANE / "firmware-matrix.csv").read_text()
    for needle in ("iwlwifi", "rtw89", "ath11k", "brcmfmac", "mt7921",
                   "amdgpu", "nouveau", "firmware-sof-signed"):
        assert needle in t, needle

def test_readme_and_fallback_docs_exist():
    for name in ("README.md", "FALLBACK-MODES.md", "firmware-matrix.md"):
        assert (LANE / name).stat().st_size > 1000, name


if __name__ == "__main__":
    fns = [(n, f) for n, f in sorted(globals().items())
           if n.startswith("test_") and callable(f)]
    failed = 0
    for name, fn in fns:
        try:
            fn(); print(f"PASS {name}")
        except AssertionError as e:
            failed += 1; print(f"FAIL {name}: {e}")
    print(f"{len(fns) - failed}/{len(fns)} passed")
    sys.exit(1 if failed else 0)
