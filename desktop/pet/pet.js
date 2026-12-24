// Valley Forever desktop pet (Matt, Dec 19 2026).
// Transparent always-on-top Valley who lives on the desktop: distinct
// QC-library poses, drag, click-to-talk chat bubble, idle animation,
// wander / sit / sleep, right-click menu, obvious hide + shut off.
// The pet window itself skips the taskbar, but Valley Forever as a whole
// never runs invisible: the main window stays on the taskbar and the tray
// icon (exact name "Valley Forever", logo) is always present while running.
// Poses: original Valley QC-library generations only, distinct Valley
// identity; no Muse avatar poses or branding copied.
// Windows + Ubuntu deb/AppImage (pet/** packaged; X11 full support,
// Wayland fallback window level; autostart option in pet menu).
// absolute positioning, pet still shows and drags).
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const DEFAULTS = { enabled: true, size: 260, opacity: 1, activity: 'normal',
  wander: true, voice: true, autostart: false, x: null, y: null };
const IS_WAYLAND = process.platform === 'linux' &&
  (process.env.XDG_SESSION_TYPE === 'wayland' || !!process.env.WAYLAND_DISPLAY);
const ACTIVITY = { still: 0, calm: 45000, normal: 22000, playful: 9000 };

function createPet(deps) {
  const { app, BrowserWindow, Menu, ipcMain, screen, globalShortcut,
    loadSettings, saveSettings, showWindow, openHub, shutOffEverything, iconPath,
    voiceMuted, toggleVoiceMute, updateStatus } = deps;
  let petWin = null;
  let state = 'idle';           // idle | wander | sit | sleep | talk
  let poseTimer = null, wanderTimer = null, sleepTimer = null;
  let lastInteract = Date.now();
  let dragOffset = null;
  let dragOrigin = null;

  const settings = () => Object.assign({}, DEFAULTS, (loadSettings() || {}).pet || {});
  function savePet(patch) {
    const s = loadSettings() || {};
    s.pet = Object.assign({}, DEFAULTS, s.pet || {}, patch);
    saveSettings(s);
    return s.pet;
  }
  const petSize = () => {
    const size = Math.min(520, Math.max(140, settings().size || 260));
    return { width: size, height: Math.round(size * 1.45) }; // room for bubble
  };
  function clampToDisplays(x, y) {
    const { width, height } = petSize();
    const displays = screen.getAllDisplays();
    const d = displays.find((di) => x >= di.workArea.x - width / 2 &&
      x < di.workArea.x + di.workArea.width &&
      y >= di.workArea.y - height / 2 && y < di.workArea.y + di.workArea.height)
      || screen.getPrimaryDisplay();
    const wa = d.workArea;
    return {
      x: Math.round(Math.min(Math.max(x, wa.x), wa.x + wa.width - width)),
      y: Math.round(Math.min(Math.max(y, wa.y), wa.y + wa.height - height)),
      display: d,
    };
  }
  function send(channel, payload) {
    if (petWin && !petWin.isDestroyed()) petWin.webContents.send(channel, payload);
  }
  function setState(next, say) {
    state = next;
    send('pet:state', { state, say: say || null });
  }
  function touch() {
    lastInteract = Date.now();
    if (state === 'sleep') setState('idle', 'Yes sir? I am awake.');
    scheduleSleep();
  }
  function scheduleSleep() {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(() => {
      if (settings().activity !== 'still') setState('sleep');
    }, 5 * 60 * 1000);
  }
  function schedulePose() {
    clearTimeout(poseTimer);
    const base = ACTIVITY[settings().activity] ?? ACTIVITY.normal;
    if (!base) return;
    poseTimer = setTimeout(() => {
      if (state === 'idle' || state === 'sit') send('pet:pose', { random: true });
      schedulePose();
    }, base * (0.7 + Math.random() * 0.6));
  }
  function stopWander() { clearInterval(wanderTimer); wanderTimer = null; }
  function wander() {
    if (!petWin || state === 'sleep') return;
    const s = settings();
    if (!s.wander || s.activity === 'still') return;
    setState('wander');
    const [x, y] = petWin.getPosition();
    const { width, height } = petSize();
    const display = screen.getDisplayMatching(petWin.getBounds());
    const wa = display.workArea;
    const targetX = Math.round(wa.x + Math.random() * Math.max(1, wa.width - width));
    const targetY = wa.y + wa.height - height; // walk along the bottom edge
    const steps = 90; let i = 0;
    const sx = x, sy = y;
    send('pet:face', { flip: targetX < sx });
    stopWander();
    wanderTimer = setInterval(() => {
      if (!petWin || petWin.isDestroyed() || state !== 'wander') return stopWander();
      i++;
      const t = i / steps, ease = t * t * (3 - 2 * t);
      petWin.setPosition(Math.round(sx + (targetX - sx) * ease),
        Math.round(sy + (targetY - sy) * ease));
      if (i >= steps) {
        stopWander();
        setState(Math.random() < 0.45 ? 'sit' : 'idle');
        const p = petWin.getPosition(); savePet({ x: p[0], y: p[1] });
      }
    }, 33);
  }
  function scheduleWander() {
    const base = ACTIVITY[settings().activity] ?? ACTIVITY.normal;
    if (!base) return;
    setTimeout(() => {
      if (state === 'idle' && Date.now() - lastInteract > 20000) wander();
      scheduleWander();
    }, base * 1.6 * (0.7 + Math.random() * 0.8));
  }

  function backend(pathname, body) {
    return new Promise((resolve) => {
      const data = JSON.stringify(body || {});
      const req = http.request({ host: '127.0.0.1', port: 8765, path: pathname,
        method: 'POST', timeout: 120000,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
        (res) => { let d = ''; res.on('data', (c) => d += c);
          res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve({ error: d }); } }); });
      req.on('error', (e) => resolve({ error: String(e) }));
      req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout' }); });
      req.end(data);
    });
  }
  async function talk(message) {
    touch(); setState('talk');
    const r = await backend('/api/chat', { message });
    const reply = (r && (r.reply || r.text || r.response || r.message)) ||
      'I could not reach my local brain just now. The main Valley Forever window has the full chat.';
    send('pet:say', { text: String(reply).slice(0, 1200) });
    if (settings().voice && !(voiceMuted && voiceMuted())) backend('/api/voice', { text: String(reply).slice(0, 500) });
    setState('idle');
    return reply;
  }

  function setAutostart(on) {
    savePet({ autostart: !!on });
    try {
      if (process.platform === 'linux') {
        const dir = path.join(app.getPath('home'), '.config', 'autostart');
        const file = path.join(dir, 'valley-forever.desktop');
        if (on) {
          fs.mkdirSync(dir, { recursive: true });
          const exec = process.env.APPIMAGE || process.execPath;
          fs.writeFileSync(file, '[Desktop Entry]\nType=Application\nName=Valley Forever\n' +
            'Comment=Valley Forever desktop pet\nExec="' + exec + '" --pet-only\n' +
            'Icon=valley-forever\nTerminal=false\nX-GNOME-Autostart-enabled=true\n');
        } else fs.rmSync(file, { force: true });
      } else if (app.setLoginItemSettings) {
        app.setLoginItemSettings({ openAtLogin: !!on, args: ['--pet-only'] });
      }
    } catch {}
    return settings();
  }
  function menuTemplate() {
    const s = settings();
    const sizeItem = (label, size) => ({ label, type: 'radio', checked: s.size === size,
      click: () => { savePet({ size }); applySettings(); } });
    const actItem = (label, activity) => ({ label, type: 'radio', checked: s.activity === activity,
      click: () => { savePet({ activity }); schedulePose(); touch(); } });
    return [
      { label: 'Valley Forever desktop pet', enabled: false },
      { label: 'Talk to Valley', click: () => { touch(); send('pet:focus-chat', {}); } },
      { label: 'Open Valley Forever', click: () => showWindow() },
      { label: 'GiveGigs Hub (Agent Mail + every feature)', click: () => { if (openHub) openHub(); } },
      { type: 'separator' },
      { label: 'Pose: present', click: () => send('pet:pose', { state: 'present' }) },
      { label: 'Pose: happy', click: () => send('pet:pose', { state: 'happy' }) },
      { label: 'Sit', click: () => { stopWander(); setState('sit'); } },
      { label: 'Wander', click: () => wander() },
      { label: 'Sleep', click: () => { stopWander(); setState('sleep'); } },
      { label: 'Wake up', click: () => touch() },
      { type: 'separator' },
      { label: 'Size', submenu: [sizeItem('Small', 190), sizeItem('Medium', 260),
        sizeItem('Large', 340), sizeItem('Extra large', 440)] },
      { label: 'Opacity', submenu: [100, 85, 70, 55].map((o) => ({
        label: o + '%', type: 'radio', checked: Math.round(s.opacity * 100) === o,
        click: () => { savePet({ opacity: o / 100 }); applySettings(); } })) },
      { label: 'Activity', submenu: [actItem('Still', 'still'), actItem('Calm', 'calm'),
        actItem('Normal', 'normal'), actItem('Playful', 'playful')] },
      { label: 'Wander on her own', type: 'checkbox', checked: !!s.wander,
        click: (i) => savePet({ wander: i.checked }) },
      { label: 'Speak replies aloud (Kokoro)', type: 'checkbox', checked: !!s.voice,
        click: (i) => savePet({ voice: i.checked }) },
      { label: (voiceMuted && voiceMuted()) ? 'Unmute Valley voice (Ctrl+Shift+M)' : 'Mute Valley voice (Ctrl+Shift+M)',
        click: () => toggleVoiceMute && toggleVoiceMute() },
      { label: updateStatus ? updateStatus().message : 'Updates check automatically', enabled: false },
      { label: 'Start pet at login (Ubuntu autostart)', type: 'checkbox', checked: !!s.autostart,
        click: (i) => setAutostart(i.checked) },
      ...(IS_WAYLAND ? [{ label: 'Wayland: pet uses fallback window level', enabled: false }] : []),
      { type: 'separator' },
      { label: 'Hide desktop pet', click: () => hide() },
      { label: 'Shut off Valley Forever', click: () => shutOffEverything() },
    ];
  }
  function applySettings() {
    if (!petWin || petWin.isDestroyed()) return;
    const s = settings(); const { width, height } = petSize();
    const [x, y] = petWin.getPosition();
    const c = clampToDisplays(x, y);
    petWin.setBounds({ x: c.x, y: c.y, width, height });
    petWin.setOpacity(Math.min(1, Math.max(0.3, s.opacity || 1)));
    send('pet:settings', s);
  }
  function show() {
    if (petWin && !petWin.isDestroyed()) { petWin.show(); petWin.focus(); return petWin; }
    const s = settings(); const { width, height } = petSize();
    const primary = screen.getPrimaryDisplay().workArea;
    const start = (s.x != null && s.y != null) ? clampToDisplays(s.x, s.y)
      : { x: primary.x + primary.width - width - 24, y: primary.y + primary.height - height - 8 };
    petWin = new BrowserWindow({
      x: start.x, y: start.y, width, height,
      transparent: true, frame: false, resizable: false, movable: true,
      alwaysOnTop: true, skipTaskbar: true, // pet only; main window + tray stay visible
      hasShadow: false, focusable: true, show: false,
      title: 'Valley Forever desktop pet', icon: iconPath,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
        preload: path.join(__dirname, 'pet-preload.js') },
    });
    petWin.setAlwaysOnTop(true, IS_WAYLAND ? 'normal' : 'screen-saver'); // Wayland fallback
    try { petWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: !IS_WAYLAND }); } catch {}
    petWin.setOpacity(Math.min(1, Math.max(0.3, s.opacity || 1)));
    // Transparent regions must not trap clicks meant for other apps.
    try { petWin.setIgnoreMouseEvents(true, { forward: true }); } catch {}
    petWin.loadFile(path.join(__dirname, 'pet.html'));
    petWin.once('ready-to-show', () => {
      petWin.showInactive();
      send('pet:settings', settings());
      setState('idle', 'Yes sir? Click me to talk, drag me anywhere, right-click for my menu.');
    });
    petWin.on('moved', () => {
      const p = petWin.getPosition(); savePet({ x: p[0], y: p[1] });
    });
    petWin.on('closed', () => { petWin = null; stopWander(); });
    schedulePose(); scheduleWander(); scheduleSleep();
    return petWin;
  }
  function hide() {
    savePet({ enabled: false });
    if (petWin && !petWin.isDestroyed()) petWin.close();
    petWin = null;
  }
  function toggle() {
    if (petWin && !petWin.isDestroyed() && petWin.isVisible()) hide();
    else { savePet({ enabled: true }); show(); }
  }

  ipcMain.handle('pet:talk', async (e, message) => {
    if (!petWin || e.sender !== petWin.webContents) return { ok: false };
    return { ok: true, reply: await talk(String(message || '').slice(0, 2000)) };
  });
  ipcMain.handle('pet:open-main', (e) => {
    if (petWin && e.sender === petWin.webContents) showWindow();
    return { ok: true };
  });
  ipcMain.handle('pet:menu', (e) => {
    if (petWin && e.sender === petWin.webContents)
      Menu.buildFromTemplate(menuTemplate()).popup({ window: petWin });
    return { ok: true };
  });
  ipcMain.handle('pet:hide', () => { hide(); return { ok: true }; });
  ipcMain.handle('pet:ignore-mouse', (e, ignore) => {
    if (!petWin || e.sender !== petWin.webContents) return { ok: false };
    try { petWin.setIgnoreMouseEvents(!!ignore, { forward: true }); } catch {}
    return { ok: true };
  });
  ipcMain.handle('pet:drag-start', (e, p) => {
    if (!petWin) return { ok: false };
    touch(); stopWander(); if (state === 'wander') setState('idle');
    try { petWin.setIgnoreMouseEvents(false); } catch {}
    const [x, y] = petWin.getPosition();
    dragOffset = { dx: (p.screenX || 0) - x, dy: (p.screenY || 0) - y };
    dragOrigin = { x, y, clientX: p.clientX || 0, clientY: p.clientY || 0, screenX: p.screenX, screenY: p.screenY };
    return { ok: true, wayland: IS_WAYLAND };
  });
  ipcMain.handle('pet:drag-move', (e, p) => {
    if (!petWin || !dragOffset || !dragOrigin) return { ok: false };
    let nextX;
    let nextY;
    if (IS_WAYLAND) {
      // Wayland screen coordinates are unreliable; move from the captured origin.
      nextX = dragOrigin.x + ((p.clientX || 0) - dragOrigin.clientX);
      nextY = dragOrigin.y + ((p.clientY || 0) - dragOrigin.clientY);
    } else {
      nextX = (p.screenX || 0) - dragOffset.dx;
      nextY = (p.screenY || 0) - dragOffset.dy;
    }
    const c = clampToDisplays(nextX, nextY);
    petWin.setPosition(c.x, c.y);
    return { ok: true };
  });
  ipcMain.handle('pet:drag-end', () => {
    dragOffset = null;
    dragOrigin = null;
    if (petWin) {
      const p = petWin.getPosition();
      const c = clampToDisplays(p[0], p[1]);
      petWin.setPosition(c.x, c.y);
      savePet({ x: c.x, y: c.y });
    }
    return { ok: true };
  });
  ipcMain.handle('pet:interact', () => { touch(); return { ok: true, state }; });
  ipcMain.handle('pet:settings', () => settings());

  // Wake/voice integration: Ctrl+Shift+V summons the pet and opens talk.
  // The wake-word service keeps listening independently; the pet shows the
  // same conversation surface and speaks replies through Kokoro.
  try {
    globalShortcut.register('CommandOrControl+Shift+V', () => {
      savePet({ enabled: true }); show(); touch(); send('pet:focus-chat', {});
    });
  } catch {}
  screen.on('display-metrics-changed', applySettings);
  screen.on('display-removed', applySettings);

  return { show, hide, toggle, settings, menuTemplate,
    syncMute: (muted) => send('pet:voice-muted', { muted }),
    syncUpdate: (status) => send('pet:update', status), setAutostart, isWayland: IS_WAYLAND,
    isVisible: () => !!(petWin && !petWin.isDestroyed() && petWin.isVisible()),
    say: (text) => send('pet:say', { text }),
    webContentsId: () => (petWin && !petWin.isDestroyed()) ? petWin.webContents.id : null };
}
module.exports = { createPet, DEFAULTS };
