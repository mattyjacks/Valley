# Fallback modes - always reach a working Valley

Principle: degrade rendering first, audio second, connectivity last, and
never to a black screen. The boot probe (`scripts/valley-hw-probe.sh`)
picks a tier, writes `/run/valley/hw.env`, and the kiosk launcher obeys it.
A GRUB entry or kernel cmdline token (`valley.tier=L2`) always overrides
detection - support can force any tier over the phone.

## GPU / display ladder

| Tier | Trigger (probe) | Renderer | Chromium flags (delta from base) | Valley behavior |
|---|---|---|---|---|
| L0 full | DRM device + Mesa GL >= 4.5 or Vulkan device present | iris/radeonsi/nouveau hardware GL, Vulkan on | `--use-gl=egl --enable-features=Vulkan,VulkanFromANGLE` | 3D Valley, animated backgrounds, up to 60 FPS |
| L1 GL-only | Hardware GL ok, Vulkan missing/broken (old nouveau, virgl) | Hardware EGL/GLES | `--use-gl=egl --disable-features=Vulkan` | 3D Valley (WebGL), 10-30 FPS cap |
| L2 software | No hardware GL, or GL init crashed twice (crash counter in persistence) | llvmpipe EGL (`LIBGL_ALWAYS_SOFTWARE=1`) | `--use-gl=egl --disable-gpu-sandbox` + `LIBGL_ALWAYS_SOFTWARE=1` | 2D Valley poses, static background, 1-10 FPS; voice unaffected |
| L3 console-safe | No DRM/KMS at all, or `nomodeset`, or cage failed 3x | kmscon/fbcon text UI | Chromium not started | Text chat + voice via PipeWire; big-print instructions + diagnostics code on screen |

Crash-loop guard: kiosk supervisor increments
`$PERSIST/hw/crash-count` on cage/Chromium GPU-process death within 60s of
start; at 2, next boot drops one tier; a clean 10-minute run resets it.
Tier drops are announced in the UI ("Safe graphics mode - voice still
works") with a one-tap "try full graphics again" that clears the counter.

GRUB entries (extends v1 grub.cfg, default = auto):

```
menuentry "Valley Linux"            { linux ... quiet splash }
menuentry "Valley Linux (safe graphics)"   { linux ... valley.tier=L2 }
menuentry "Valley Linux (console safe)"    { linux ... valley.tier=L3 nomodeset }
menuentry "Valley Linux (no wifi radios)"  { linux ... valley.wifi=off }  # airplane/kiosk-lockdown
```

## Wifi / network ladder

| Mode | Trigger | Stack | Notes |
|---|---|---|---|
| W0 normal | wifi device + firmware loaded | NM + iwd backend | WPA3-SAE, roaming, captive-portal check on |
| W1 wpa fallback | iwd fails to start or device wedges twice | NM + wpa_supplicant (`wifi.backend` flipped by probe, profiles exported from iwd store first) | Known networks survive the flip; user sees nothing |
| W2 wired/tether | No wifi device, STA-only Broadcom, or firmware missing | NM ethernet + USB tether auto-connect | UI card: "Plug in ethernet or USB-tether your phone" with per-OS steps |
| W3 offline | No network at all | Local Valley only | Cached voice/models on P1, queued actions sync later; never a dead end screen |

rfkill: probe unblocks soft-blocked radios once at boot (hardware switch
stays respected and is named in the UI if it is the blocker).

## Audio ladder

| Mode | Trigger | Stack | Notes |
|---|---|---|---|
| A0 full | PipeWire + any sink/source | PipeWire/WirePlumber + echo-cancel mic | Default. USB mic > headset > built-in array |
| A1 no-mic | Sink only (HDMI TV, speakers, mic muted/blocked) | PipeWire playback, text input | Valley speaks, user types/taps; mic-permission card shown |
| A2 ALSA direct | PipeWire failed to start | Chromium `--alsa-output-device` path, no AEC | Headphones recommended banner (echo risk) |
| A3 silent | No audio device | Null sink (`module-null-sink` equivalent in PipeWire conf) | Captions always on; Chromium never blocks on audio init |

## What the probe writes (`/run/valley/hw.env`)

```
VALLEY_TIER=L0|L1|L2|L3
VALLEY_RENDERER=iris|radeonsi|nouveau|virgl|llvmpipe|none
VALLEY_VULKAN=1|0
VALLEY_WIFI=W0|W1|W2|W3
VALLEY_AUDIO=A0|A1|A2|A3
VALLEY_CHROMIUM_FLAGS="..."   # tier delta only; launcher adds base flags
```

The launcher sources this file; nothing else in the system parses hardware.
One file, one truth, trivially shown on the support screen.
