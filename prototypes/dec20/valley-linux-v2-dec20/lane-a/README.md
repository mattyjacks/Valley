# Lane A - Valley Linux boot speed + QEMU tests (Dec 20 2026, local only)
No order/deploy/spend. Built on `~/workspace/valley-usb-dec20/valley-linux`
(prototype: shim+GRUB+signed kernel 6.8.0-155+busybox initrd, no full rootfs yet).

## Measured (QEMU TCG, no /dev/kvm on this VM, 2 vCPU/512MB, median of 3)
Time from QEMU launch to `VALLEY-LINUX-BOOT-OK` on serial. TCG inflates
absolute times; relative deltas are the signal. Raw: `out/bench.jsonl`.

| Variant | Median | vs baseline |
|---|---|---|
| Direct kernel, orig initrd, loglevel=7+earlyprintk (baseline) | 3.871s | - |
| Direct, orig initrd, fast cmdline (quiet loglevel=3 etc) | 3.616s | -0.255s (-6.6%) |
| Direct, fast init (no busybox --install), gzip-9 | 3.720s | noise |
| Direct, fast init, zstd-3 initrd (1.16MB) | 3.618s | noise |
| Direct, fast init, zstd-19 initrd (0.99MB, -10% size) | 3.672s | noise |
| Direct, fast init, uncompressed cpio (2.13MB) | 3.837s | worse |
| Direct, zstd-19 + mitigations=off | 3.773s | no gain in TCG |
| **UEFI OVMF secboot, baseline ESP (GRUB timeout=1, loglevel=7)** | **9.308s** | - |
| **UEFI OVMF secboot, fast ESP (timeout=0 hidden, quiet, zstd-19)** | **8.081s** | **-1.227s (-13.2%)** |

Honest read: at busybox-initrd scale, kernel decompression under TCG
dominates and initrd codec/init tweaks are within run noise (+/-0.2s).
The one clean, repeatable win is GRUB timeout 1->0 + quiet (UEFI row;
production build script had timeout=3 + splash, so real-world delta vs
that script is ~3s + Plymouth time). Codec choice matters at production
initrd size (~35MB), not 1MB - see compression proxy below.

## Compression proxy (mksquashfs absent on this VM - squashfs NOT measured)
125.2MB sample tar (host /usr/share/doc + python3.12), `out/compression.json`:
gzip-6 49.4MB/0.71s decompress; zstd-3 45.4MB/0.09s; zstd-15 41.7MB/0.11s;
zstd-19 39.6MB/0.10s. zstd-15 = 16% smaller than gzip-6 AND ~6.5x faster
decompress. Recommendation: squashfs zstd-3/256K default (fast build),
zstd-15 profile for USB2/read-bound sticks (`scripts/make_squashfs.sh`).
Verify on real rootfs with squashfs-tools on the build host.

## Optimizations delivered (config/ + scripts/)
1. `config/grub.cfg.fast` - timeout=0 hidden, text console (no gfxterm),
   fast/safe/debug entries, no splash. Recovery via Shift/Esc/firmware menu;
   TODO wire recordfail->safe fallback in production build.
2. `config/kernel-cmdline.md` - every flag justified; mitigations=off and
   tsc=reliable explicitly NOT default (opt-in old-hardware entry only).
3. `config/initramfs-tools.conf` + `config/initramfs-hook-trim` - zstd-3,
   MODULES=most kept (unknown-hardware promise), GPU/wifi firmware stripped
   from initrd (loads from squashfs), binaries stripped.
4. `scripts/trim_rootfs.sh` - masks apt-daily/man-db/e2scrub/fstrim/
   ModemManager/bluetooth/cups/avahi/plymouth/ldconfig timers+services,
   volatile capped journal, 20s start timeouts, NM wait-online capped 5s,
   live-config component skips, prebuilt ldconfig/font/python caches.
   Does NOT mask NetworkManager/wpa/dbus/logind (tested).
5. `config/valley-kiosk.service` + `valley-kiosk.sh.fast` + `preload.list` -
   kiosk starts without network-online (first frame offline, wifi picker in
   UI), preload page-in of cage/chromium libs, trimmed Chromium flags,
   pre-warmed profile dir in squashfs.
6. No `toram`: copying 700-900MB squashfs delays first frame.

## Reproduce
```
sh scripts/make_initrd_variants.sh
sh scripts/make_esp_fast.sh
python3 scripts/bench_qemu.py --label uefi-fast --uefi-esp out/esp-fast.img --vars out/vars-fast.fd --runs 3
python3 scripts/bench_compression.py
python3 tests/test_lane_a.py   # 31 checks, all PASS Dec 20 2026
```
Gotcha found: OVMF secboot + i440fx + smm=on hangs before display init;
use `-machine q35,smm=on` (bench script does). Serial at loglevel=7 to a
pipe also stalls boot badly - always serial-to-file when measuring.

## Limits / next (needs real rootfs + hardware)
- No full Debian squashfs root exists yet, so systemd/live-boot/kiosk trims
  are config-ready but unmeasured end-to-end. Measure with
  `systemd-analyze blame/critical-chain` + boot-to-first-frame timestamp
  once rootfs builds; expect NM-wait-online + Plymouth removal to be the
  biggest systemd-era wins.
- TCG only; re-run bench on KVM/real stick (USB2 vs USB3) before quoting
  absolute boot seconds to anyone.
- apparmor=0 in fast cmdline only valid if no profiles ship - decide at
  rootfs build, flagged in kernel-cmdline.md.
