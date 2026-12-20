# Lane C - Valley Linux wifi / audio / GPU hardware (Dec 20 2026)

Local design + config packet only. Nothing installed on real hardware.
Builds on the v1 packet in `~/workspace/valley-usb-dec20/valley-linux/`
(Debian bookworm live, MS-signed shim -> Debian GRUB -> signed kernel,
cage + Chromium kiosk, P2 ESP 1.1GB, squashfs zstd read-only root,
LUKS persistence on P3). This lane owns everything between "kernel booted"
and "Valley can hear, speak, see wifi, and draw at 1-60 FPS".

## Decisions (one line each, detail in linked files)

| Area | Decision | Why |
|---|---|---|
| Wifi stack | NetworkManager + **iwd backend** (`wifi.backend=iwd`), wpa_supplicant shipped as fallback | iwd: faster roam/scan, built-in SAE/WPA3, smaller attack surface; NM keeps one API for the kiosk UI + ethernet + tether |
| Firmware | Non-free firmware in squashfs, trimmed to the matrix; Broadcom STA **excluded** | STA is an out-of-tree module: breaks Secure Boot signing. brcmfmac covers most Broadcom; the rest get USB-tether/ethernet guidance |
| Audio | PipeWire + WirePlumber, 48 kHz, WebRTC echo-cancel on the mic path | Voice chat needs AEC; PipeWire gives Chromium a PulseAudio face and ALSA a single owner |
| GPU | Mesa (iris/radeonsi/nouveau+zink), EGL/GBM into cage, Vulkan where ANV/RADV/NVK exist | Open drivers only: signed kernel + in-tree modules = Secure Boot clean, no DKMS ever |
| Fallback | 4-tier ladder L0 full -> L3 console-safe, auto-detected at boot, GRUB override | A stranger's laptop must always reach *a* working Valley, even at llvmpipe 1 FPS |
| Diagnostics | Read-only `valley-hw-diagnose.sh`, redacted by default, never uploads | Support without asking users to paste MACs/SSIDs/serials |

## Files

- `firmware-matrix.md` / `firmware-matrix.csv` - chip -> driver -> Debian
  package -> size -> in/out of squashfs -> fallback if missing.
- `FALLBACK-MODES.md` - L0-L3 ladder, detection rules, GRUB entries,
  Chromium flags per tier, audio/wifi degradation tables.
- `config/` - drop-in files copied verbatim into the rootfs by the build:
  - `networkmanager/10-valley.conf`, `iwd/main.conf`
  - `pipewire/10-valley.conf`, `pipewire/20-valley-echo-cancel.conf`
  - `wireplumber/51-valley-policy.lua`
  - `modprobe.d/valley-hw.conf`, `udev/99-valley-hw.rules`
  - `environment/valley-hw.env` (template; boot probe rewrites the live copy)
  - `systemd/valley-hw-probe.service`
- `scripts/valley-hw-probe.sh` - boot-time detection; writes
  `/run/valley/hw.env` (tier, renderer, audio mode, wifi mode) that the
  kiosk launcher sources. Read-only w.r.t. hardware; safe to re-run.
- `scripts/valley-hw-diagnose.sh` - support bundle collector (text or
  `--json`), redacts MAC/SSID/serial/IP by default (`--no-redact` local only).
- `tests/test_lane_c.py` - config/matrix/script validation + probe logic
  against fixtures. Run: `python3 -m pytest tests/ -q` or plain
  `python3 tests/test_lane_c.py`.
- `fixtures/` - captured-style `lspci`/`wpctl`/`nmcli` samples the probe
  tests parse (Intel laptop, AMD desktop, no-GPU VM, Broadcom-only laptop).

## Integration with the v1 build script

`build_valley_linux.sh` package line grows (still `--no-install-recommends`):

```
firmware-linux-free firmware-iwlwifi firmware-realtek firmware-atheros
firmware-brcm80211 firmware-mediatek firmware-sof-signed
firmware-amd-graphics firmware-misc-nonfree intel-microcode amd64-microcode
network-manager iwd wpasupplicant bluez
pipewire pipewire-pulse pipewire-alsa wireplumber libspa-0.2-bluetooth
libgl1-mesa-dri libegl-mesa0 mesa-vulkan-drivers mesa-va-drivers
libvulkan1 vulkan-tools mesa-utils-bin alsa-utils rfkill usbutils pciutils
```

Size check against the 700-900MB squashfs target: firmware+microcode trimmed per
matrix 264MB installed (~130MB in squashfs), Mesa+Vulkan ~120MB, PipeWire/WP ~25MB, NM+iwd+bluez ~35MB.
That exceeds the v1 budget line "mesa+firmware ~250MB" installed, but
squashfs zstd compresses firmware blobs to roughly half, landing near
250MB in-image - only if the trim list in the matrix is applied (drop
server NIC firmware, old radeon, nouveau video-accel blobs for
pre-Kepler). Untrimmed it is ~390MB installed and eats the Chromium
headroom - the trim is not optional.

Config install step (build script, after kiosk copy):

```
cp -r lane-c/config/networkmanager/*  $ROOTFS/etc/NetworkManager/conf.d/
cp -r lane-c/config/iwd/*             $ROOTFS/etc/iwd/
mkdir -p $ROOTFS/etc/pipewire/pipewire.conf.d $ROOTFS/etc/wireplumber/main.lua.d
cp lane-c/config/pipewire/*           $ROOTFS/etc/pipewire/pipewire.conf.d/
cp lane-c/config/wireplumber/*        $ROOTFS/etc/wireplumber/main.lua.d/
cp lane-c/config/modprobe.d/*         $ROOTFS/etc/modprobe.d/
cp lane-c/config/udev/*               $ROOTFS/etc/udev/rules.d/
cp lane-c/scripts/valley-hw-*.sh      $ROOTFS/usr/local/bin/
cp lane-c/config/systemd/*            $ROOTFS/etc/systemd/system/
chroot $ROOTFS systemctl enable valley-hw-probe.service NetworkManager iwd
# pipewire/wireplumber are user units: enable via preset for the valley user
```

Persistence note: NM connection profiles live in
`/etc/NetworkManager/system-connections` on the overlay (P3 LUKS) - wifi
passwords never touch the read-only squashfs or the exFAT P1. iwd state
(`/var/lib/iwd`) is symlinked onto the same overlay path so backend
switching NM<->iwd fallback does not strand known networks; the probe
script performs the one-way profile export on fallback (see FALLBACK-MODES).

## Non-goals / holds

- No NVIDIA proprietary driver, no Broadcom STA, no DKMS anything:
  Secure Boot + read-only root make out-of-tree modules a non-starter.
- No install/test on real hardware in this lane; QEMU + fixtures only.
- Bluetooth audio is configured but not a launch blocker; wired/HDMI first.
