# Connect to the internet - setup step (Dec 20, 2026)

Local batch only: nothing installed, no network joined, nothing deployed.
19/19 tests pass (`tests/connect.test.mjs`).

Matt, Dec 20, 2026 about 8:12-8:13 p.m. ET: find the actual Valley Forever
logo and put it on the generated things; Business Valley outfit display;
Connect Wi-Fi setup step; general internet / Ethernet protocols;
inter-machine transfer.

## Actual logo (found, not invented)
Pink/blue neon hexagon Valley portrait, 1024x1024 transparent WebP, from
Google Drive User Data / Images, QC'd Dec 18, 2026
(`~/workspace/valley-forever-logo-drive-qc-dec18/`). SHA256
`569e0129361251bc79d657a49d7a669ae3c92c32adbe05b0967173031c3912ac`.
Canonical copy: `~/workspace/valley-actual-logo-dec20/assets/`
(webp + png), copied into the assets of boot, installer, outfit-choice,
and desktop-background packets. Applied by
`~/workspace/valley-actual-logo-dec20/apply_logo.py`:

- Boot frame 00: actual logo featured large over VALLEY FOREVER, then
  Casual vs Business choice. Business card now shows the real business
  outfit sprite (white suit, floating waist-up), fixing the casual
  placeholder. Frame 01 first light: logo blooms. Frames 02-06: logo
  badge top-right.
- Installer screens 01-07: logo badge top-right; animated installer too.
- Outfit chooser: logo top-right; Business Valley in white suit.
- Desktop backgrounds 01-06: small logo bottom-left.
- The invented red rounded-square white-V mark is retired everywhere.

Caveat from Dec 18 QC: hexagon frame is translucent glow, reads solid on
dark, nearly disappears on white. All generated surfaces are dark, so it
reads correctly. Upscale/2048 PNG and a wordmark version remain owed.

## Connect Wi-Fi setup step
Wizard order: logo + Casual/Business choice, terms, name, Master
password (10s recorded-confirm), **Connect to the internet**, installing.
2-second confirm timer like every setup page. Optional, never blocks:
Connect and Skip - offline are equal weight, Valley works fully offline.

Screens: `screens/connect-wifi-casual.png` and
`screens/connect-wifi-business.png` (1366x768, actual logo badge, outfit
matches the start choice). Wired into the installer sequence as
`screens/05-wifi.png` (installing/done renumbered 06/07) and into
`installer-animated.html`.

Transports, in order (`src/connect.mjs`):
1. **Ethernet** - plug in, connects by itself. DHCPv4 + IPv6
   SLAAC/DHCPv6, auto-negotiation, USB Ethernet adapters.
2. **Wi-Fi** - WPA2/WPA3-Personal, WPA2-Enterprise 802.1X, open +
   captive portal. Firmware bundled offline (Realtek rtw8821c pink
   ASUS), so setup never needs the network it is joining.
3. **Phone tether** - USB RNDIS/CDC-NCM, Bluetooth PAN; metered, so
   updates/swarm pause.
4. **Offline** - skip; local voice/brain/files/dance/outbox.

Rules: router DNS first with DoT/DoH upgrade, captive portal in a
sandboxed window, PUBLIC Wi-Fi session-only labeled and wiped on logout,
saved Master networks join password-hidden and cannot be viewed/edited
from Public, Wi-Fi passwords only in the Master LUKS shard, never
logged or read aloud.

## Inter-machine transfer
ValleyBook to ValleyBook / Stick / phone: mDNS discovery or QR pairing,
or a direct Ethernet cable with link-local addressing, no router.
Both screens show the same pairing code plus the 10-char Signed Valley
identity; Master confirms on both. Hybrid post-quantum transport
(X25519 + ML-KEM-768), chunked hash-verified resume, pull-anytime safe.
Moves files/settings/outfit/outbox; never Master password, recovery
code, vault keys, or Wi-Fi passwords. Valley Stick is the zero-network
sneakernet path with the same manifest verify.

Gates: Matt batch go; installer image wiring (NetworkManager profiles,
firmware bundle, captive-portal window); pink ASUS dogfood (Wi-Fi join,
Ethernet auto, skip-offline, wrong password, captive portal); transfer
pairing drill between two machines; logo 2048 PNG/wordmark.
