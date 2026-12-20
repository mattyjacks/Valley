#!/usr/bin/env python3
"""Time QEMU boot to VALLEY-LINUX-BOOT-OK marker on serial file.
Direct-kernel mode isolates kernel+initrd+cmdline; --uefi boots an ESP image
via OVMF (shim/GRUB path). TCG only here (no /dev/kvm): wall times inflated,
relative comparisons only. Kills QEMU as soon as marker appears."""
import argparse, json, statistics, subprocess, sys, time, os
from pathlib import Path

MARKER = b"VALLEY-LINUX-BOOT-OK"

def run_once(cmd, serial_path, timeout):
    Path(serial_path).write_bytes(b"")
    t0 = time.monotonic()
    p = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        while time.monotonic() - t0 < timeout:
            if MARKER in Path(serial_path).read_bytes():
                return round(time.monotonic() - t0, 3)
            if p.poll() is not None:
                break
            time.sleep(0.05)
        return None
    finally:
        p.kill()
        try: p.wait(timeout=5)
        except subprocess.TimeoutExpired: pass

def direct_cmd(kernel, initrd, append, serial, smp=2, mem=512):
    return ["qemu-system-x86_64", "-m", str(mem), "-smp", str(smp),
            "-machine", "accel=tcg", "-display", "none", "-monitor", "none",
            "-serial", f"file:{serial}", "-kernel", kernel, "-initrd", initrd,
            "-append", append, "-no-reboot"]

def uefi_cmd(esp_img, vars_fd, serial, smp=2, mem=512):
    return ["qemu-system-x86_64", "-m", str(mem), "-smp", str(smp),
            # q35 required: i440fx+smm=on hangs OVMF before display init (measured)
            "-machine", "q35,accel=tcg,smm=on", "-display", "none", "-monitor", "none",
            "-serial", f"file:{serial}",
            "-global", "driver=cfi.pflash01,property=secure,value=on",
            "-drive", "if=pflash,format=raw,unit=0,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.secboot.fd",
            "-drive", f"if=pflash,format=raw,unit=1,file={vars_fd}",
            "-drive", f"file={esp_img},format=raw,if=ide,index=0", "-no-reboot"]

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--kernel"); ap.add_argument("--initrd"); ap.add_argument("--append", default="")
    ap.add_argument("--uefi-esp"); ap.add_argument("--vars")
    ap.add_argument("--runs", type=int, default=3); ap.add_argument("--timeout", type=float, default=120)
    ap.add_argument("--label", default="run"); ap.add_argument("--out", default="out/bench.jsonl")
    a = ap.parse_args()
    serial = "/tmp/valley-lane-a-serial.log"
    times = []
    for i in range(a.runs):
        cmd = (uefi_cmd(a.uefi_esp, a.vars, serial) if a.uefi_esp
               else direct_cmd(a.kernel, a.initrd, a.append, serial))
        t = run_once(cmd, serial, a.timeout)
        times.append(t); print(f"{a.label} run{i+1}: {t}s", flush=True)
    ok = [t for t in times if t is not None]
    rec = {"label": a.label, "times_s": times,
           "median_s": statistics.median(ok) if ok else None,
           "initrd_bytes": os.path.getsize(a.initrd) if a.initrd else None,
           "append": a.append or None, "uefi_esp": a.uefi_esp}
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    with open(a.out, "a") as f: f.write(json.dumps(rec) + "\n")
    print(json.dumps(rec))
    sys.exit(0 if ok else 1)
