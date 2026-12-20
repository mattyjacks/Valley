# Firmware matrix - Valley Linux (Debian bookworm, x86_64)

Rule: in-tree kernel driver + redistributable firmware blob, or it does not
ship. Anything needing an out-of-tree module (Broadcom STA/wl, NVIDIA
proprietary, Realtek vendor rtl88xxau DKMS) is excluded because the kernel
is Debian-signed and the root is read-only; those machines fall back per
the last column. Sizes are installed-package approximations for budgeting;
the squashfs zstd level-15 result is roughly 45-55% of installed size.

## Wifi

| Chip family | Driver | Debian package | ~Size | In squashfs | If missing/unsupported |
|---|---|---|---|---|---|
| Intel AX200/201/210/211, BE200, 9260/9560, 8265/7265 | iwlwifi | firmware-iwlwifi | 55MB | Yes, trimmed to 7265+ (`iwlwifi-7265*` and newer; drop 1000/5000-era) | USB tether / ethernet; UI says so |
| Realtek RTL8821/8822/8852/8922 (PCIe+USB), RTL8188/8192 | rtw88/rtw89/rtl8xxxu | firmware-realtek | 25MB | Yes | Same |
| Qualcomm Atheros QCA6174/9377/988x, QCNFA765 | ath10k/ath11k | firmware-atheros | 30MB | Yes, ath10k+ath11k only (drop ath6k/9k-htc) | Same |
| Broadcom BCM43xx (4350/43602/4377/4387, Apple T2-era) | brcmfmac | firmware-brcm80211 | 18MB | Yes | BCM43142/43228-class STA-only chips: no wifi, tether/ethernet prompt (documented, not a bug) |
| MediaTek MT7921/7922/7925, MT7612/7615 USB | mt7921e/mt76 | firmware-mediatek | 12MB | Yes | Same |
| Ralink/MediaTek RT2800 USB dongles | rt2800usb | firmware-misc-nonfree (partial) | incl. below | Yes | Same |
| Marvell 88W8xxx (Surface) | mwifiex | firmware-libertas | 6MB | Yes | Same |
| USB phone tether (RNDIS/ECM/NCM) | rndis_host/cdc_ether/cdc_ncm | in-kernel, no blob | 0 | Always | This IS the universal fallback; NM auto-connects |
| USB ethernet dongles (ASIX/Realtek RTL815x) | ax88179/r8152 | firmware-realtek (r8152 blob) | incl. | Yes | - |

## GPU / display

| GPU family | Driver | Debian package | ~Size | In squashfs | Fallback |
|---|---|---|---|---|---|
| Intel Gen9+ (Skylake->Arrow Lake) | i915 + iris (GL) / ANV (Vulkan) | firmware-misc-nonfree (GuC/HuC/DMC), mesa | incl. | Yes | crocus/llvmpipe tier L2 |
| Intel Gen4-8 | i915 + crocus | mesa | - | Yes | llvmpipe L2 |
| AMD GCN/RDNA (RX 400->RX 9000, APUs) | amdgpu + radeonsi / RADV | firmware-amd-graphics | 45MB trimmed (drop pre-Polaris) | Yes | llvmpipe L2; `amdgpu.dc=0` quirk list in modprobe conf |
| NVIDIA Kepler->Ada | nouveau + NVK (Vulkan, Turing+) / zink | firmware-misc-nonfree (nouveau blobs) | incl. | Yes | llvmpipe L2; reclocking limits stated honestly in UI |
| VirtIO-GPU / QEMU stdvga / Bochs | virtio-gpu / bochs-drm | mesa (virgl) | - | Yes | llvmpipe; this is the test path |
| No DRM device at all | simpledrm/fbdev | in-kernel | 0 | Always | Tier L3 console-safe (kmscon text UI + audio) |

## Audio / misc

| Device | Driver | Debian package | ~Size | In squashfs | Fallback |
|---|---|---|---|---|---|
| Intel HDA + SOF DSP (most laptops 2019+) | snd_hda_intel / snd_sof | firmware-sof-signed | 15MB | Yes | Legacy HDA path (`snd_intel_dspcfg.dsp_driver=1`) |
| AMD ACP / Ryzen audio, HDMI/DP audio | snd_acp / snd_hda | in-kernel + UCM | alsa-ucm-conf 3MB | Yes | HDMI sink via WirePlumber policy |
| USB headsets/mics | snd-usb-audio | in-kernel | 0 | Always | Preferred voice path; WP policy ranks USB mic first |
| Bluetooth (Intel/Realtek/Broadcom combos) | btusb | firmware-iwlwifi/realtek/brcm80211 (shared) | incl. | Yes | Wired audio; BT is bonus, never a blocker |
| CPU microcode | - | intel-microcode / amd64-microcode | 25MB both | Yes | Boots without; security posture prefers present |
| Webcam (UVC) | uvcvideo | in-kernel | 0 | Always | Voice-only mode; camera is opt-in anyway |

## Trim list (required to hit the size budget)

Applied at build time by deleting from the rootfs before mksquashfs:
pre-7265 iwlwifi blobs, ath6k/ath9k_htc, pre-Polaris amdgpu, server NIC
firmware (bnx2x/cxgb4/qlogic), nouveau pre-Kepler video blobs, DVB/tuner
firmware, `firmware-linux-nonfree` metapackage never installed at all -
only the named packages above. Expected total after trim (CSV sum, incl. microcode):
264MB installed, ~130MB in squashfs.

## Licensing note

All listed firmware is in Debian `non-free-firmware`, redistributable as
binary blobs with notices intact; keep `/usr/share/doc/*/copyright` in the
image (do not strip docs for these packages) and ship the notices file on
P1 `docs/` for the stick. No firmware is downloaded at runtime; offline
first boot must work.
