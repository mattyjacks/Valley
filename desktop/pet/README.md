# Valley Forever desktop pet (Dec 19, 2026)

Matt: "I also want Valley to operate as a desktop pet."

## Implemented in repo on matt-pc (C:\GitHub5\Valley\desktop, v1.4.0)
- `desktop/pet/pet.js` main-process pet controller, `pet.html` renderer,
  `pet-preload.js` context-isolated bridge, `pet/poses/` 10 transparent
  WebP poses from the QC library (5 pose clusters x2: idle three-quarter,
  frontal talk, present-orb, hold-star happy, seated-laptop sit; red eyes,
  no freckles, white choker, headset; sources in poses/poses.json).
- Transparent frameless always-on-top window (screen-saver level, all
  workspaces), bottom-right of primary display work area by default,
  position remembered, clamped across multi-monitor/DPI changes
  (display-metrics-changed / display-removed re-clamp).
- Drag anywhere (click vs drag distinguished), click opens talk bubble +
  chat input, double-click opens main Valley Forever window, right-click
  menu: Talk, Open Valley Forever, poses, Sit, Wander, Sleep, Wake,
  Size (190/260/340/440), Opacity (100/85/70/55%), Activity
  (still/calm/normal/playful), wander toggle, speak-replies toggle,
  Hide desktop pet, Shut off Valley Forever.
- Idle bob animation, pose rotation by activity, wander along the bottom
  edge of the current display with flip + step animation, sit state,
  sleep after 5 min idle (Zzz, breathing, click to wake), talk animation.
- Speech bubble for greetings/replies; chat posts to local backend
  POST 127.0.0.1:8765/api/chat, optional Kokoro voice via /api/voice.
  Ctrl+Shift+V summons pet + talk input. Wake-word service unchanged and
  keeps listening independently.
- Settings persist in settings.json `pet` key (enabled/size/opacity/
  activity/wander/voice/x/y).
- Visibility rule preserved: pet window skips taskbar, but main window
  stays on taskbar and tray icon (exact "Valley Forever" + logo) is always
  present while running; tray + app menu get Desktop pet show/hide;
  Shut off Valley Forever stops everything. `--pet-only` mode: pet + tray
  visible, main window on demand. `--pet` second-instance toggles pet.
- Windows + Ubuntu: Electron transparent window; X11 full support,
  Wayland may limit always-on-top/absolute positioning (pet still shows
  and drags). pet/** added to electron-builder files; icon.png/icon.ico
  restored into desktop/ (build referenced them, repo lacked them; tray
  icon load now guarded so a missing icon can never crash startup).

## Verified live on matt-pc Dec 19, 2026 ~9:26-9:29 p.m. ET
- Unit tests `node desktop/pet/test_pet.js` PASS on matt-pc (menu items,
  shortcut, drag clamp, hide persists). node --check main/pet/preload OK.
- Screenshot test instance: pet visible transparent above taskbar on
  Matt's multi-monitor desktop (5380x1600 virtual screen).
- Pet-only instance launched live and left running for Matt with speech
  bubble "Yes sir? Click me to talk, drag me anywhere, right-click for
  my menu." Screenshots: valley-pet-live-closeup.jpg,
  valley-pet-screenshot2-small.jpg in this folder.
- One batched commit on matt-pc, NOT pushed (push would trigger the
  v1.4.0 release workflow; needs Matt go). Installed v1.3.0 app does not
  have the pet until the next release/reinstall; the live pet-only
  instance runs from the repo code meanwhile.

## Honest limits
- QC library poses are all neutral-serious closed-mouth (pose audit);
  smile/laugh/wave/open-mouth talking poses still need expressive
  generation. Pet animates pose swaps + motion, no lip sync yet.
- Chat reply quality depends on local backend brain; voice reply is
  queued Kokoro, not streamed.
- Ubuntu/Wayland pet not tested on real Ubuntu desktop yet.
