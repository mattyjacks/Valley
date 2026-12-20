#!/usr/bin/env python3
"""Static safety/correctness tests for Lane A configs. Run: python3 tests/test_lane_a.py"""
import json, subprocess, sys
from pathlib import Path
root = Path(__file__).resolve().parent.parent
fails = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

grub = (root/"config/grub.cfg.fast").read_text()
check("grub timeout=0 hidden", "set timeout=0" in grub and "timeout_style=hidden" in grub)
check("grub safe+debug entries kept", "safe graphics" in grub and "debug" in grub)
check("fast entry no splash", "splash" not in grub.split("safe graphics")[0])
check("fast entry quiet loglevel=3", "quiet loglevel=3" in grub)
check("mitigations=off NOT default", "mitigations=off" not in grub)
check("persistence+luks kept", "persistence-encryption=luks" in grub)

trim = (root/"scripts/trim_rootfs.sh").read_text()
for keep in ["NetworkManager.service", "wpa_supplicant", "dbus.service", "systemd-logind"]:
    check(f"trim does not mask {keep}", f"ln -sf /dev/null \"$R/etc/systemd/system/{keep}" not in trim
          and keep not in trim.split("for u in")[1].split("do")[0])
check("trim masks apt-daily+plymouth", "apt-daily.timer" in trim and "plymouth-start" in trim)
check("journal volatile", "Storage=volatile" in trim)
check("nm wait-online capped 5s", "--timeout=5" in trim)

svc = (root/"config/valley-kiosk.service").read_text()
check("kiosk not after network-online", "network-online" not in svc.split("After=")[1].split("\n")[0])
check("kiosk restarts on failure", "Restart=on-failure" in svc)

initramfs = (root/"config/initramfs-tools.conf").read_text()
check("initramfs zstd", "COMPRESS=zstd" in initramfs)
check("initramfs MODULES=most (unknown hw)", "MODULES=most" in initramfs)

for sh in ["scripts/make_initrd_variants.sh","scripts/trim_rootfs.sh","scripts/make_squashfs.sh","scripts/make_esp_fast.sh",
           "config/valley-kiosk.sh.fast","config/initramfs-hook-trim"]:
    r = subprocess.run(["sh","-n",str(root/sh)])
    check(f"sh -n {sh}", r.returncode == 0)
for py in ["scripts/bench_qemu.py","scripts/bench_compression.py"]:
    r = subprocess.run([sys.executable,"-m","py_compile",str(root/py)])
    check(f"py_compile {py}", r.returncode == 0)

bench = root/"out/bench.jsonl"
if bench.exists():
    recs = [json.loads(l) for l in bench.read_text().splitlines() if l.strip()]
    check("bench records present", len(recs) >= 7)
    check("all direct variants booted (median set)",
          all(r["median_s"] for r in recs if not r["uefi_esp"]))
    base = next(r for r in recs if r["label"].startswith("1-"))
    fast = next(r for r in recs if r["label"].startswith("2-"))
    check("fast cmdline <= baseline median", fast["median_s"] <= base["median_s"])
comp = root/"out/compression.json"
if comp.exists():
    rows = {r["codec"]: r for r in json.loads(comp.read_text())}
    check("zstd-15 smaller than gzip-6", rows["zstd-15"]["bytes"] < rows["gzip-6"]["bytes"])
    check("zstd-3 decompress faster than gzip-6",
          rows["zstd-3"]["decompress_s"] < rows["gzip-6"]["decompress_s"])

print(f"\n{len(fails)} failures")
sys.exit(1 if fails else 0)
