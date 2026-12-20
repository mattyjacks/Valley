#!/usr/bin/env python3
"""Proxy bench: gzip vs zstd levels on a sample tree tar (mksquashfs absent
on this VM, so squashfs itself is NOT measured - compression tradeoff only).
Sample: host /usr/share/doc + /usr/lib/python3.12 subset, labelled proxy."""
import subprocess, tarfile, time, os, json
from pathlib import Path
sample = Path("/tmp/valley-lane-a-sample.tar")
if not sample.exists():
    with tarfile.open(sample, "w") as t:
        for p in ["/usr/share/doc", "/usr/lib/python3.12"]:
            if os.path.exists(p): t.add(p, arcname=p.strip("/"))
print(f"sample tar: {sample.stat().st_size/1e6:.1f} MB")
rows = []
for name, comp, decomp in [
    ("gzip-6", ["gzip","-6","-c"], ["gzip","-d","-c"]),
    ("gzip-9", ["gzip","-9","-c"], ["gzip","-d","-c"]),
    ("zstd-3", ["zstd","-3","-c","-q"], ["zstd","-d","-c","-q"]),
    ("zstd-15", ["zstd","-15","-c","-q"], ["zstd","-d","-c","-q"]),
    ("zstd-19", ["zstd","-19","-c","-q"], ["zstd","-d","-c","-q"]),
]:
    out = f"/tmp/valley-lane-a-sample.{name}"
    t0=time.monotonic()
    with open(sample,"rb") as i, open(out,"wb") as o: subprocess.run(comp, stdin=i, stdout=o, check=True)
    ct=time.monotonic()-t0; size=os.path.getsize(out)
    t0=time.monotonic()
    with open(out,"rb") as i: subprocess.run(decomp, stdin=i, stdout=subprocess.DEVNULL, check=True)
    dt=time.monotonic()-t0
    rows.append({"codec":name,"bytes":size,"compress_s":round(ct,2),"decompress_s":round(dt,3)})
    print(rows[-1])
Path("out/compression.json").write_text(json.dumps(rows, indent=1))
