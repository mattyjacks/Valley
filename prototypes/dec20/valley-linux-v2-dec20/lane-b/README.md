# Lane B - Valley Linux kiosk UI + apps (Dec 20 2026)

Local only. No deploy, no order, no image build. Builds on the existing
prototype at `~/workspace/valley-usb-dec20/valley-linux/` (Debian live,
Secure Boot shim/GRUB, cage + Chromium kiosk to `http://127.0.0.1:8765/`,
Ctrl+Alt+F2 support console) and fills in everything behind that URL.

## What is here

| Path | What |
|---|---|
| `kiosk/valley-kiosk.sh` | Starts the bridge, waits for health, runs Chromium `--kiosk` under `cage -s` (VT switch kept for the support console). Falls back to `file://` UI if the bridge cannot start; runs Chromium directly inside an existing Wayland/X session for desktop preview. `VALLEY_GPU=auto\|egl\|swiftshader` (safe-graphics GRUB entry sets `swiftshader`). |
| `bridge/valley_bridge.py` | Stdlib-only loopback server: serves `www/`, allowlisted app launching, persisted settings. No pip deps, so it fits the squashfs budget. |
| `apps.json` | Launcher allowlist: browser / files / terminal / settings, each an ordered list of argv candidates (never shell strings). |
| `www/` | The Valley UI (demo HTML/CSS/JS, zero external resources): Valley stage, animated backgrounds, outfit switch, app launcher, chat, settings dialog. |
| `systemd/valley-kiosk.service` | User unit, `Restart=on-failure` crash recovery. |
| `scripts/install.sh` | Copies into a rootfs/DESTDIR. Dry-run by default, `--apply` to write. |
| `scripts/demo.sh` | Desktop preview with simulated launches. |
| `tests/test_lane_b.py` | 14 tests, all passing (see below). |

## Try the demo (any desktop)

```sh
sh scripts/demo.sh          # then open http://127.0.0.1:8765/
python3 -m unittest discover -s tests -v
sh scripts/install.sh       # dry-run; add --apply --destdir DIR to install
```

Demo mode never spawns processes; launcher clicks report "would launch".
Opening `www/index.html` directly (`file://`) also works: that is exactly
the offline fallback the kiosk uses if the bridge dies.

## How it runs on the stick

1. Autologin the `valley` user on tty1 (logind seat session; cage needs it).
   In the image build: a `getty@tty1` drop-in with
   `ExecStart=-/sbin/agetty --autologin valley --noclear %I $TERM`, plus in
   valley's login profile: `[ "$(tty)" = /dev/tty1 ] && exec valley-kiosk.sh`
   (or enable the user unit and start it from the profile).
2. `valley-kiosk.sh` starts `valley_bridge.py` on `127.0.0.1:8765`, polls
   `/api/health` for ~5 s, then `cage -s -- chromium --kiosk ... <url>`.
3. Settings/background/outfit/accessibility state persists atomically to
   `$VALLEY_STATE_DIR/state.json` (default `~/.local/state/valley-kiosk`,
   which lives on the LUKS persistence partition in the production layout).
4. Launcher clicks POST an app *name* to the bridge, which spawns the first
   installed argv candidate from `apps.json` as a new Wayland client.
   Closing that app returns focus to Valley.

### Cage multi-window caveat (honest)

Cage is a single-application kiosk compositor. Additional Wayland clients
(the launched apps) are accepted and shown, but window management is
minimal by design: no taskbar, no alt-tab chrome, one app in front.
That matches the "Valley is the desktop" product intent, but it has **not**
been verified on real hardware or in QEMU in this lane (no cage/chromium
on this dev box). If a future cage version refuses secondary clients, the
fallback is swapping cage for `labwc`/`weston --shell=kiosk` behind the
same script - the bridge and UI do not change. Verify on the Samsung
laptop / QEMU image before promising app multitasking.

## Offline fallback (three layers)

1. **No internet:** the UI, backgrounds, outfits, settings, launcher and
   basic chat replies are all local. The status line says so plainly and
   chat answers honestly instead of pretending to think.
2. **Bridge down / no python3:** kiosk script loads the same UI via
   `file://...?offline=1`; state falls back to `localStorage`, launcher
   explains itself, everything else still works.
3. **Chromium/cage crash:** systemd `Restart=on-failure` (3 s) brings
   Valley back; Ctrl+Alt+F2 console remains for support.

## Backgrounds and outfit hooks

- Backgrounds: `aurora`, `sunset`, `forest`, `midnight`, `plain` - pure
  animated CSS gradients (offline, GPU-cheap), paused under reduce-motion.
  This is the hook point for the production animated-background set:
  replace the CSS or mount a canvas into `#background`.
- Outfits: `casual` / `business` switch the stage placeholder's styling and
  label today; the production 2D/3D renderer mounts into `#valley-stage`
  and listens for events. Integration surface (`www/app.js`):
  - `window.ValleyKiosk.setBackground(name)` / `.setOutfit(name)` /
    `.launch(app)` / `.openSettings()` / `.getState()`
  - `document` events `valley:background` and `valley:outfit` with
    `{detail: {background|outfit}}`
  - Chat commands already wired: "background" cycles, "business outfit" /
    "casual outfit" switch - the same intents Valley Commander will send.
- The placeholder figure is a dependency-free SVG stand-in, **not** the
  production Valley art. Swap it, keep the hooks.

## Accessibility

Skip link to the composer, `aria-live` transcript/caption/status regions,
labelled settings dialog (`<dialog>` gives focus trapping + Esc), visible
4 px focus ring, 48 px minimum touch targets, keyboard shortcuts
(Alt+1..4 apps, Alt+S settings), large-text toggle, high-contrast theme,
reduce-motion toggle (plus `prefers-reduced-motion` respected), captions
toggle for Valley's speech line. Settings persist per stick.

## Bridge API and security

`GET /api/health`, `GET /api/apps`, `POST /api/launch {"app": name}`,
`GET|POST /api/state`. Binds `127.0.0.1` only; POSTs must be same-origin
JSON with an 8 KB body cap; launch accepts exactly one allowlisted app
name - no client-supplied argv, no shell anywhere; static serving is
confined to `www/`; state values are enum/boolean validated and written
atomically (power-cut safe). Residual risk, stated plainly: any local
process can call the launch endpoint, which is why the allowlist is four
fixed desktop apps. Chat text is rendered with `textContent` only, and
the page ships a restrictive CSP meta tag.

## Image integration (delta to build_valley_linux.sh)

Current package line already has `cage chromium`. Add for Lane B:
`python3 foot thunar firefox-esr network-manager-gnome` (terminal, files,
browser, wifi/settings UI; `nm-connection-editor` is the settings app,
with the in-UI settings dialog as fallback). Then run
`scripts/install.sh --apply --destdir "$ROOTFS"` in the build, add the
tty1 autologin drop-in, and point the existing kiosk autostart at
`/usr/local/bin/valley-kiosk.sh`. Estimated added squashfs size: python3
~25 MB, firefox-esr is the big one (~70 MB compressed) - if the 1.1 GB ESP
budget squeezes, drop firefox and the browser button reuses Chromium with
a separate profile (already the third candidate in `apps.json`).

## Verified vs not

- Verified here: 14/14 unit tests (bridge endpoints, allowlist rejection
  incl. extra-args and non-string payloads, cross-origin/content-type
  refusal, static-path confinement, state round-trip/corruption recovery,
  UI a11y hooks, no external resources, shell syntax, installer dry-run +
  apply into a temp DESTDIR); demo server smoke-tested with curl
  (health, simulated launch, index); `node --check` on `app.js`.
- Not verified: cage/Chromium on real hardware or QEMU (neither installed
  on this box), secondary-app window behavior under cage, GPU flag
  choices per chipset, wifi join flow, production Valley renderer/brain
  wiring (chat `reply()` is an honest offline stub), LUKS persistence
  interplay. Those belong to the image-build lane + hardware test.
