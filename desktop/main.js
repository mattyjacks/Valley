// Valley Forever desktop app - Electron (bundled Chromium, open source).
// No Edge, no Microsoft/Google sign-in, no sync prompts, ever.
// WebGL, gamepad, keyboard, DevTools (F12) all native Chromium.
// Automation API: localhost only, OFF by default, user toggles it in the
// menu (consent), token required, token file readable only by local user.
const { app, BrowserWindow, Menu, Tray, nativeImage, dialog, shell, ipcMain, safeStorage, screen, globalShortcut, session } = require('electron');
const { createPet } = require('./pet/pet');
const { createUpdater, displayVersion } = require('./updater');
const valleyAuth = require('./auth');
const givegigs = require('./givegigs');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');

// Linux integrated-GPU fallback (Ubuntu 26.04 SIGTRAP fix): opt-in env,
// CI/Xvfb software path, and auto-disable after a recorded GPU crash.
try {
  const gpuMarker = require('path').join(app.getPath('userData'), 'gpu-crash.marker');
  if (process.env.VALLEY_DISABLE_GPU === '1' || process.env.VALLEY_CI_XVFB === '1' ||
      require('fs').existsSync(gpuMarker)) app.disableHardwareAcceleration();
  app.on('gpu-process-crashed', () => {
    try { require('fs').mkdirSync(require('path').dirname(gpuMarker), { recursive: true });
      require('fs').writeFileSync(gpuMarker, new Date().toISOString()); } catch {}
  });
  app.on('child-process-gone', (e, d) => {
    if (d && d.type === 'GPU') { try {
      require('fs').mkdirSync(require('path').dirname(gpuMarker), { recursive: true });
      require('fs').writeFileSync(gpuMarker, new Date().toISOString()); } catch {} }
  });
} catch {}

const HOME_URL = process.env.VALLEY_URL || 'http://127.0.0.1:8765';
const API_PORT = 8766;
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
const tokenPath = () => path.join(app.getPath('userData'), 'automation-token.txt');
let win = null;
let tray = null;
let apiServer = null;
let shuttingOff = false;
let pet = null;
let updater = null;
const consoleLog = [];

function loadSettings() {
  try { return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); }
  catch { return { automation: false }; }
}
function saveSettings(s) {
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(s, null, 2));
}

// ---- Valley voice mute (Matt, Dec 19 2026): persistent, stops speech now --
function voiceMuted() { return !!loadSettings().voiceMuted; }
function stopAllSpeech() {
  for (const w of BrowserWindow.getAllWindows()) {
    try { w.webContents.executeJavaScript(
      "try{speechSynthesis.cancel()}catch(e){}" +
      "document.querySelectorAll('audio,video').forEach(a=>{try{a.pause();a.currentTime=0}catch(e){}});"
    ); } catch {}
  }
  // Backend: mark muted + cancel queued voice jobs.
  try {
    const data = JSON.stringify({ muted: voiceMuted() });
    const req = http.request({ host: '127.0.0.1', port: 8765, path: '/api/voice/mute',
      method: 'POST', timeout: 1500,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
      (res) => res.resume());
    req.on('error', () => {}); req.end(data);
  } catch {}
}
function setVoiceMuted(muted) {
  const s = loadSettings(); s.voiceMuted = !!muted; saveSettings(s);
  if (muted) stopAllSpeech();
  refreshChrome();
  for (const w of BrowserWindow.getAllWindows()) {
    try { w.webContents.send('valley:voice-muted', { muted: !!muted }); } catch {}
  }
  if (pet && pet.syncMute) pet.syncMute(!!muted);
  return { muted: !!muted };
}
function toggleVoiceMute() { return setVoiceMuted(!voiceMuted()); }
function updateStatus() {
  return updater ? updater.status()
    : { state: 'idle', currentVersion: displayVersion(app.getVersion()), northStar: '1.4.20',
        message: 'Valley ' + displayVersion(app.getVersion()) };
}
function refreshChrome() { try { buildMenu(); } catch {} try { rebuildTrayMenu(); } catch {} }
function injectStatusBar() {
  if (!win || win.isDestroyed()) return;
  const muted = voiceMuted();
  const msg = updateStatus().message.replace(/'/g, '');
  win.webContents.executeJavaScript(`(function(){
    let bar=document.getElementById('valley-status-bar');
    if(!bar){bar=document.createElement('div');bar.id='valley-status-bar';
      bar.style.cssText='position:fixed;left:12px;bottom:12px;z-index:2147483647;display:flex;gap:8px;align-items:center;background:rgba(10,10,22,.94);color:#fff;border:1px solid rgba(255,70,90,.7);border-radius:999px;padding:7px 10px;font:600 13px system-ui;box-shadow:0 8px 28px rgba(0,0,0,.5)';
      document.body.appendChild(bar);}
    bar.innerHTML='';
    const b=document.createElement('button');
    b.textContent=${JSON.stringify(muted ? 'Unmute Valley' : 'Mute Valley')};
    b.title='Mute or unmute Valley voice (Ctrl+Shift+M)';
    b.style.cssText='border:0;border-radius:999px;background:${muted ? '#22c55e' : '#e8263f'};color:#fff;padding:8px 14px;font-weight:800;cursor:pointer';
    b.onclick=function(){ if(window.valleyDesktop) window.valleyDesktop.toggleMute(); };
    const t=document.createElement('span'); t.textContent=${JSON.stringify(msg)};
    t.style.cssText='max-width:46vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    bar.appendChild(b); bar.appendChild(t);
  })()`).catch(() => {});
}
ipcMain.handle('valley:voice-muted', () => ({ muted: voiceMuted() }));
ipcMain.handle('valley:toggle-mute', () => toggleVoiceMute());
ipcMain.handle('valley:set-muted', (e, muted) => setVoiceMuted(!!muted));
ipcMain.handle('valley:update-status', () => updateStatus());
ipcMain.handle('valley:update-check', async () => updater ? updater.checkAndStage() : updateStatus());
ipcMain.handle('valley:update-install', () => {
  if (!updater) return { ok: false, error: 'updater unavailable' };
  const r = updater.installStaged();
  if (r.ok && r.restart) setTimeout(() => { shuttingOff = true; app.relaunch(); app.exit(0); }, 600);
  return r;
});
ipcMain.handle('valley:update-rollback', () => updater ? updater.rollback() : { ok: false });

function health() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:8765/api/health', { timeout: 900 }, (res) => {
      let d = ''; res.on('data', (c) => d += c);
      res.on('end', () => resolve(d.includes('"ok":true') || d.includes('"ok": true')));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}
const runTask = (name) => new Promise((r) =>
  execFile('schtasks', ['/Run', '/TN', name], () => r()));
const taskRunning = (name) => new Promise((r) =>
  execFile('schtasks', ['/Query', '/TN', name, '/FO', 'CSV', '/NH'],
    (e, out) => r(!e && out.includes('Running'))));

async function ensureServices() {
  if (process.platform === 'win32') {
    if (!(await health())) {
      await runTask('ValleyForeverApp');
      for (let i = 0; i < 40 && !(await health()); i++)
        await new Promise((r) => setTimeout(r, 500));
    }
    if (!(await taskRunning('ValleyWake'))) await runTask('ValleyWake');
    try { const ms = JSON.parse(fs.readFileSync('C:\\AI\\valley-master\\master-state.json','utf8'));
      if (ms.enabled) execFile('cmd',['/c','C:\\AI\\valley-master\\master-start.bat'],()=>{});
    } catch {}
  }
  if (!(await health())) {
    // Portable/installer on a fresh PC: start bundled backend with local
    // Python if present. Still standard user, never elevated.
    const backend = app.isPackaged
      ? path.join(process.resourcesPath, 'backend', 'app.py')
      : path.join(__dirname, 'backend', 'app.py');
    if (fs.existsSync(backend)) {
      for (const py of (process.platform === 'win32' ? ['py', 'python'] : ['python3', 'python'])) {
        try { spawn(py, [backend], { detached: true, stdio: 'ignore',
          cwd: path.dirname(backend) }).unref(); break; } catch {}
      }
      for (let i = 0; i < 40 && !(await health()); i++)
        await new Promise((r) => setTimeout(r, 500));
    }
  }
}


// ---- Admin permissions: OFF by default, least privilege -----------------
// Manifest is asInvoker: install, portable launch, and startup never prompt.
// UAC appears only after the user reads benefits/risks, ticks the
// acknowledgement checkbox, and clicks "Enable admin" in this dialog.
const ADMIN_BENEFITS = [
  'Clean system-wide temp/cache and other users\' stale files, not just your own profile.',
  'Install or repair Valley Forever services, scheduled tasks, and firewall rules in one step.',
  'Update or remove Valley Forever files in protected folders (Program Files) without manual steps.',
  'Read disk/health details Windows hides from standard users, for better cleanup and diagnostics.',
];
const ADMIN_RISKS = [
  'Anything Valley Forever runs while elevated can change or delete almost any file on this PC.',
  'A bug or a malicious file Valley is tricked into opening would inherit full admin power.',
  'Admin actions bypass protections that normally stop accidental system damage.',
  'Only enable this on a PC you own, and turn it off when you no longer need it.',
];
const adminStatePath = () => path.join(app.getPath('userData'), 'admin.json');
function loadAdmin() {
  try { return JSON.parse(fs.readFileSync(adminStatePath(), 'utf8')); }
  catch { return { enabled: false, acknowledged: false, enabled_at: null }; }
}
function saveAdmin(a) {
  fs.mkdirSync(path.dirname(adminStatePath()), { recursive: true });
  fs.writeFileSync(adminStatePath(), JSON.stringify(a, null, 2));
}
function isElevated() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(false);
    execFile('powershell', ['-NoProfile', '-Command',
      '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)'],
      (e, out) => resolve(!e && /True/i.test(out)));
  });
}
async function adminStatus() {
  const a = loadAdmin();
  return { enabled: !!a.enabled, acknowledged: !!a.acknowledged,
    enabled_at: a.enabled_at, process_elevated_now: await isElevated(),
    default: 'off - least privilege, standard user',
    benefits: ADMIN_BENEFITS, risks: ADMIN_RISKS };
}
async function enableAdmin() {
  // Informed consent first. No UAC until checkbox + Enable click.
  const r = await dialog.showMessageBox(win, {
    type: 'warning', title: 'Enable admin permissions?',
    message: 'Valley Forever normally runs as a standard user. Admin is optional.',
    detail: 'BENEFITS\n- ' + ADMIN_BENEFITS.join('\n- ') +
      '\n\nRISKS\n- ' + ADMIN_RISKS.join('\n- ') +
      '\n\nIf you continue, Windows will show its administrator (UAC) prompt. ' +
      'Nothing is elevated until you approve that prompt. You can disable admin any time in Settings.',
    checkboxLabel: 'I understand the benefits and risks, and I own this PC',
    checkboxChecked: false,
    buttons: ['Cancel', 'Enable admin (Windows will prompt)'],
    defaultId: 0, cancelId: 0,
  });
  if (r.response !== 1 || !r.checkboxChecked)
    return { ok: false, error: 'not acknowledged; no UAC prompt was shown', admin: await adminStatus() };
  // Only now: relaunch a tiny helper elevated. UAC prompt appears here.
  const args = ['--valley-admin-helper', '--admin-state=' + adminStatePath()];
  const ps = `try { $p = Start-Process -FilePath '${process.execPath.replace(/'/g, "''")}' -ArgumentList '${args.join("','")}' -Verb RunAs -Wait -PassThru; exit $p.ExitCode } catch { exit 1223 }`;
  const code = await new Promise((resolve) =>
    execFile('powershell', ['-NoProfile', '-Command', ps], (e) => resolve(e ? (e.code || 1) : 0)));
  const a = loadAdmin();
  if (code !== 0 || !a.enabled)
    return { ok: false, error: 'UAC declined or elevation not confirmed; admin stays off', admin: await adminStatus() };
  return { ok: true, admin: await adminStatus() };
}
async function disableAdmin() {
  saveAdmin({ enabled: false, acknowledged: false, enabled_at: null });
  return { ok: true, admin: await adminStatus(),
    note: 'Admin off. If this window is still elevated, restart Valley Forever to drop privilege.' };
}
ipcMain.handle('admin:status', () => adminStatus());
ipcMain.handle('admin:enable', () => enableAdmin());
ipcMain.handle('admin:disable', () => disableAdmin());

// ---- Consent-gated local automation API (127.0.0.1 only, token required) ----
function startApi() {
  if (apiServer) return;
  let token;
  try { token = fs.readFileSync(tokenPath(), 'utf8').trim(); } catch { token = ''; }
  if (!token) {
    token = crypto.randomBytes(24).toString('hex');
    fs.mkdirSync(path.dirname(tokenPath()), { recursive: true });
    fs.writeFileSync(tokenPath(), token, { mode: 0o600 });
  }
  apiServer = http.createServer(async (req, res) => {
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(obj));
    };
    if (req.headers['x-valley-token'] !== token)
      return send(401, { ok: false, error: 'bad token' });
    let body = '';
    req.on('data', (c) => body += c);
    req.on('end', async () => {
      let j = {}; try { j = JSON.parse(body || '{}'); } catch {}
      try {
        if (!win) return send(503, { ok: false, error: 'no window' });
        const wc = win.webContents;
        if (req.url === '/status')
          return send(200, { ok: true, url: wc.getURL(), title: wc.getTitle() });
        if (req.url === '/navigate') {
          await wc.loadURL(j.url); return send(200, { ok: true, url: wc.getURL() });
        }
        if (req.url === '/screenshot') {
          const img = await wc.capturePage();
          const out = j.path || path.join(app.getPath('userData'), 'screenshot.png');
          fs.writeFileSync(out, img.toPNG());
          return send(200, { ok: true, path: out, bytes: img.toPNG().length });
        }
        if (req.url === '/key') {
          wc.sendInputEvent({ type: 'keyDown', keyCode: j.key });
          wc.sendInputEvent({ type: 'keyUp', keyCode: j.key });
          return send(200, { ok: true, key: j.key });
        }
        if (req.url === '/eval')
          return send(200, { ok: true, result: await wc.executeJavaScript(j.script) });
        if (req.url === '/console')
          return send(200, { ok: true, log: consoleLog.slice(-100) });
        if (req.url === '/fps') {
          const fps = await wc.executeJavaScript(`new Promise(r=>{let n=0;const t0=performance.now();function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(n/2);}requestAnimationFrame(f);})`);
          return send(200, { ok: true, fps });
        }
        return send(404, { ok: false, error: 'unknown endpoint' });
      } catch (e) { return send(500, { ok: false, error: String(e) }); }
    });
  });
  apiServer.listen(API_PORT, '127.0.0.1');
}
function stopApi() { if (apiServer) { apiServer.close(); apiServer = null; } }


// ---- Always visible, never purely background (Matt, Dec 19 2026) --------
// While Valley Forever runs there is ALWAYS a taskbar window and a tray
// icon: little Valley Forever logo, exact name "Valley Forever".
// Closing the window asks, with "Shut off" first. Shut off stops the app,
// wake word, Master Mode bridge, and Kokoro TTS cleanly. Nothing invisible.
const ICON_PATH = path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const endTask = (name) => new Promise((r) =>
  execFile('schtasks', ['/End', '/TN', name], () => r()));
const runBat = (file) => new Promise((r) => {
  if (!fs.existsSync(file)) return r();
  execFile('cmd', ['/c', file], { timeout: 15000 }, () => r());
});
async function shutOffEverything() {
  if (shuttingOff) return;
  shuttingOff = true;
  stopApi();
  if (process.platform === 'win32') {
  await runBat('C:\\AI\\valley-master\\master-stop.bat');
  for (const t of ['ValleyWake', 'KokoroTTS', 'ValleyForeverApp']) await endTask(t);
  // Wake/master/Kokoro launch detached pythonw, so ending the task alone
  // leaves them running invisibly. Kill by exact command line.
  await new Promise((r) => execFile('powershell', ['-NoProfile', '-Command',
    "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'valley_wake\\.py|master_bridge\\.py loop|kokoro_tts_server\\.py' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"],
    { timeout: 20000 }, () => r()));
  }
  if (tray) { tray.destroy(); tray = null; }
  app.quit();
}
function showWindow() {
  if (!win) { createWindow(); return; }
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}
function createTray() {
  if (tray) return;
  let img = fs.existsSync(ICON_PATH) ? nativeImage.createFromPath(ICON_PATH)
    : nativeImage.createEmpty();
  if (!img.isEmpty()) img = img.resize({ width: 16, height: 16 });
  tray = new Tray(img);
  rebuildTrayMenu();
  tray.on('click', showWindow);
  tray.on('double-click', showWindow);
}
function rebuildTrayMenu() {
  if (!tray) return;
  tray.setToolTip('Valley Forever running - ' + updateStatus().message);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Valley Forever ' + app.getVersion(), enabled: false },
    { label: updateStatus().message, enabled: false },
    { label: 'Open Valley Forever', click: showWindow },
    { label: 'Desktop pet: show / hide', click: () => pet && pet.toggle() },
    { label: 'Video call with Valley', click: () => openCallWindow() },
    { label: 'GiveGigs Hub (Agent Mail + every feature)', click: () => openHub() },
    { label: voiceMuted() ? 'Unmute Valley voice (Ctrl+Shift+M)' : 'Mute Valley voice (Ctrl+Shift+M)',
      click: () => toggleVoiceMute() },
    { label: 'Check for updates now', click: async () => { if (updater) await updater.checkAndStage(); refreshChrome(); injectStatusBar(); } },
    { label: 'Restart to install update', enabled: updateStatus().state === 'ready',
      click: () => { const r = updater && updater.installStaged();
        if (r && r.ok && r.restart) { shuttingOff = true; app.relaunch(); app.exit(0); } } },
    { type: 'separator' },
    { label: 'Shut off Valley Forever', click: () => shutOffEverything() },
  ]));
}
async function confirmClose(e) {
  if (shuttingOff) return;
  e.preventDefault();
  const r = await dialog.showMessageBox(win, {
    type: 'question', title: 'Valley Forever',
    message: 'Shut off Valley Forever completely?',
    detail: 'Shut off stops the app, the wake word, Master Mode, and voice. ' +
      'Minimize keeps Valley Forever visible on the taskbar and in the tray.',
    buttons: ['Shut off Valley Forever', 'Minimize to taskbar', 'Cancel'],
    defaultId: 0, cancelId: 2,
  });
  if (r.response === 0) shutOffEverything();
  else if (r.response === 1 && win) win.minimize();
}

function buildMenu() {
  const s = loadSettings();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Valley Forever', submenu: [
      { label: 'Home', accelerator: 'CmdOrCtrl+H', click: () => win && win.loadURL(HOME_URL) },
      { label: 'GiveGigs Hub (Agent Mail + every feature)', accelerator: 'CmdOrCtrl+G', click: () => openHub() },
      { label: 'Agent Mail', click: () => { openHub(); } },
      { label: 'GiveGigs Dashboard', click: () => win && win.loadURL('https://givegigs.com/user/dashboard') },
      { label: 'GiveGigs Games', click: () => win && win.loadURL('https://games.givegigs.com') },
      { label: 'MattyJacks Shop', click: () => win && win.loadURL('https://shop.mattyjacks.com') },
      { label: 'GiveGigs account (login / API key)...', click: () => openFirstRun(true) },
      { label: 'Desktop pet: show / hide (Ctrl+Shift+V)', click: () => pet && pet.toggle() },
      { label: s.wakeConsent ? (s.wakeEnabled ? 'Hey Valley: on (mic visible when listening)' : 'Hey Valley: consented, currently off') : 'Hey Valley: consent required',
        enabled: false },
      { label: 'Allow Hey Valley wake word...', click: () => {
          const cur = loadSettings();
          dialog.showMessageBox(win, {
            type: 'question',
            buttons: ['Allow Hey Valley', 'Keep wake word off'],
            defaultId: 1, cancelId: 1,
            message: 'Allow Hey Valley to listen for the wake word?',
            detail: 'The microphone stays off until you allow this. A visible live indicator shows when listening. You can turn it off at any time. Wake word never starts silently.',
          }).then((r) => {
            if (r.response === 0) { cur.wakeConsent = true; cur.wakeEnabled = true; saveSettings(cur); refreshChrome(); }
          });
        } },
      { label: 'Turn Hey Valley off', click: () => {
          const cur = loadSettings(); cur.wakeEnabled = false; saveSettings(cur); refreshChrome();
        } },
      { label: 'Video call with Valley (Micro Money)', click: () => openCallWindow() },
      { label: 'Valley ROGZ status (master, local)', click: () => {
          const statusWin = new BrowserWindow({
            width: 760, height: 640, title: 'Valley ROGZ status',
            webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
          });
          statusWin.loadFile(path.join(__dirname, 'rogz-status.html'));
        } },
      { label: 'Uninstall Valley Forever (Ubuntu)...', click: () => uninstallValley() },
      { label: voiceMuted() ? 'Unmute Valley voice' : 'Mute Valley voice',
        accelerator: 'CmdOrCtrl+Shift+M', click: () => toggleVoiceMute() },
      { label: updateStatus().message, enabled: false },
      { label: 'Check for updates now', click: async () => { if (updater) await updater.checkAndStage(); refreshChrome(); injectStatusBar(); } },
      { label: 'Restart to install update', enabled: updateStatus().state === 'ready',
        click: () => { const r = updater && updater.installStaged();
          if (r && r.ok && r.restart) { shuttingOff = true; app.relaunch(); app.exit(0); } } },
      { type: 'separator' },
      { label: 'Allow local automation (Playwright API, 127.0.0.1 only)',
        type: 'checkbox', checked: !!s.automation,
        click: (item) => {
          const cur = loadSettings(); cur.automation = item.checked; saveSettings(cur);
          if (item.checked) startApi(); else stopApi();
          dialog.showMessageBox(win, { message: item.checked
            ? `Automation ON at http://127.0.0.1:${API_PORT} (token in ${tokenPath()})`
            : 'Automation OFF.' });
        } },
      { type: 'separator' },
      { label: 'Enable admin permissions... (off by default)', click: async () => {
          const r = await enableAdmin();
          dialog.showMessageBox(win, { message: r.ok ? 'Admin enabled.' : r.error }); } },
      { label: 'Disable admin permissions', click: async () => {
          await disableAdmin(); dialog.showMessageBox(win, { message: 'Admin off (standard user).' }); } },
      { type: 'separator' },
      { label: 'Shut off Valley Forever', accelerator: 'CmdOrCtrl+Q',
        click: () => shutOffEverything() },
    ]},
    { label: 'View', submenu: [
      { role: 'reload' }, { role: 'forceReload' },
      { label: 'DevTools (console/network)', accelerator: 'F12',
        click: () => win && win.webContents.toggleDevTools() },
      { role: 'togglefullscreen' }, { role: 'resetZoom' },
      { role: 'zoomIn' }, { role: 'zoomOut' },
    ]},
    { label: 'Edit', submenu: [
      { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
      { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
    ]},
  ]));
}



// ---- Media permissions: allowlist only (v1.4.3.2) ------------------------
// Camera/mic only for our own call window and local backend origin.
// Everything else (notifications, geolocation, midi, usb, serial, hid,
// clipboard-read, fullscreen from remote pages) is denied by default.
function installPermissionHandlers() {
  const allowedOrigin = (url) => {
    try { const u = new URL(url);
      return u.protocol === 'file:' || u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    } catch { return false; }
  };
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
    const url = (details && details.requestingUrl) || wc.getURL();
    const ownWindow = (callWin && !callWin.isDestroyed() && wc.id === callWin.webContents.id) ||
      (pet && pet.webContentsId && wc.id === pet.webContentsId());
    if (permission === 'media' && ownWindow && allowedOrigin(url)) {
      const types = (details && details.mediaTypes) || [];
      if (types.includes('video')) return cb(false); // camera never auto-on
      return cb(true);
    }
    return cb(false);
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => {
    if (permission === 'media') return allowedOrigin(origin || '');
    return false;
  });
  // Block remote navigation hijacking the app window; external links go to browser.
  app.on('web-contents-created', (e, contents) => {
    contents.on('will-navigate', (ev, url) => {
      try { const u = new URL(url);
        if (!['file:', 'http:', 'https:'].includes(u.protocol)) ev.preventDefault();
      } catch { ev.preventDefault(); }
    });
  });
}
let callWin = null;
function openCallWindow() {
  if (callWin && !callWin.isDestroyed()) { callWin.show(); callWin.focus(); return { ok: true }; }
  callWin = new BrowserWindow({ width: 980, height: 820, title: 'Valley Forever - Video Call',
    icon: ICON_PATH, backgroundColor: '#0b0b12', skipTaskbar: false, show: true, center: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, 'preload.js') } });
  callWin.on('closed', () => { callWin = null; });
  callWin.loadFile(path.join(__dirname, 'call.html'));
  return { ok: true };
}
ipcMain.handle('valley:open-call', () => openCallWindow());

// ---- GiveGigs Hub: full feature parity (v1.4.3.3) ------------------------
// Agent Mail + every catalogued GiveGigs feature inside Valley Forever.
let hubWin = null;
function openHub() {
  if (hubWin && !hubWin.isDestroyed()) { hubWin.show(); hubWin.focus(); return { ok: true }; }
  hubWin = new BrowserWindow({ width: 1100, height: 860, title: 'Valley Forever - GiveGigs Hub',
    icon: ICON_PATH, backgroundColor: '#0b0b12', skipTaskbar: false, show: true, center: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, 'preload.js') } });
  hubWin.on('closed', () => { hubWin = null; });
  hubWin.loadFile(path.join(__dirname, 'givegigs-hub.html'));
  return { ok: true };
}
function hubSenderOk(e) {
  try {
    if (!hubWin || hubWin.isDestroyed() || e.sender.id !== hubWin.webContents.id) return false;
    const u = new URL(e.senderFrame.url);
    return u.protocol === 'file:' && decodeURIComponent(u.pathname).endsWith('/givegigs-hub.html');
  } catch { return false; }
}
async function approveGiveGigs(op, tier, body) {
  const r = await dialog.showMessageBox(hubWin || win, { type: 'question',
    title: tier === 'consequential' ? 'Confirm consequential GiveGigs action' : 'Confirm GiveGigs write',
    message: op.method + ' ' + op.path,
    detail: op.group + ' - scope ' + (op.requiredScope || op.scope || 'read') +
      (op.usesMicroMoney ? '\nThis spends Micro Money.' : '') +
      (body ? '\n\nBody:\n' + JSON.stringify(body, null, 2).slice(0, 1500) : ''),
    buttons: ['Cancel', tier === 'consequential' ? 'Yes, do it' : 'Confirm'], defaultId: 0, cancelId: 0 });
  return r.response === 1;
}
function ggCredential() { return valleyAuth.loadCredential(app.getPath('userData'), safeStorage); }
ipcMain.handle('valley:open-hub', () => openHub());
ipcMain.handle('givegigs:status', (e) => hubSenderOk(e) ? authStatus() : { configured: false });
ipcMain.handle('givegigs:catalog', (e) => hubSenderOk(e)
  ? { operations: givegigs.catalog.operations.map(({ _re, ...o }) => o),
      groups: givegigs.groups(), webSurfaces: givegigs.webSurfaces }
  : { operations: [], groups: [], webSurfaces: [] });
ipcMain.handle('givegigs:request', async (e, method, pathArg, body) => {
  if (!hubSenderOk(e)) return { ok: false, error: 'Blocked.' };
  return givegigs.request({ method, path: pathArg, body, credential: ggCredential(), approve: approveGiveGigs });
});
ipcMain.handle('givegigs:quick', async (e, name) => {
  if (!hubSenderOk(e)) return { ok: false, error: 'Blocked.' };
  const a = givegigs.api(ggCredential(), approveGiveGigs);
  const map = { me: a.me, mail: () => a.mailList(25, 0), jobs: () => a.jobs(), workers: () => a.workers(20),
    tasks: a.tasks, balance: a.balance, quota: a.quota, chat: a.chatUnread };
  return map[name] ? map[name]() : { ok: false, error: 'Unknown shortcut.' };
});
ipcMain.handle('givegigs:open-web', async (e, url) => {
  if (!hubSenderOk(e)) return { ok: false };
  const ok = givegigs.webSurfaces.some(w => w.url === url);
  if (!ok) return { ok: false, error: 'Not an allowlisted GiveGigs surface.' };
  if (win) { win.loadURL(url); showWindow(); } else await shell.openExternal(url);
  return { ok: true };
});

// ---- Ubuntu uninstaller (v1.4.3.2) ---------------------------------------
async function uninstallValley() {
  if (process.platform !== 'linux') {
    await dialog.showMessageBox(win, { message: 'On Windows, uninstall Valley Forever from Settings > Apps > Valley Forever.' });
    return { ok: false, error: 'windows-settings' };
  }
  const r = await dialog.showMessageBox(win, { type: 'warning', title: 'Uninstall Valley Forever?',
    message: 'Remove Valley Forever from this Ubuntu machine?',
    detail: 'Keep settings lets a reinstall restore your account, pet, and mute choices. Purge deletes settings and the saved GiveGigs credential too.',
    buttons: ['Cancel', 'Uninstall, keep settings', 'Uninstall and purge settings'],
    defaultId: 0, cancelId: 0 });
  if (r.response === 0) return { ok: false, error: 'cancelled' };
  const mode = r.response === 2 ? '--purge' : '--keep';
  const script = app.isPackaged
    ? path.join(process.resourcesPath, 'scripts', 'uninstall-ubuntu.sh')
    : path.join(__dirname, 'scripts', 'uninstall-ubuntu.sh');
  // Detached so it survives this app quitting; sudo prompt happens in script.
  try { spawn('sh', [script, mode, '--yes'], { detached: true, stdio: 'ignore' }).unref(); }
  catch (e) { return { ok: false, error: String(e) }; }
  setTimeout(() => { shuttingOff = true; app.quit(); }, 800);
  return { ok: true, mode };
}
ipcMain.handle('valley:uninstall', () => uninstallValley());

// ---- First-run GiveGigs account setup ------------------------------------
// Prompt on first run: log in on GiveGigs.com in the browser, or paste a
// GiveGigs API key. Key is validated (GET /api/ai/me) before storage in
// the OS keychain via safeStorage. Skip = local-only, ask again next launch
// until configured or the user picks Skip in the menu flow.
let firstRunWin = null;
function authStatus() { return valleyAuth.credentialStatus(app.getPath('userData'), safeStorage); }
function openFirstRun(force) {
  if (firstRunWin) { firstRunWin.show(); firstRunWin.focus(); return; }
  firstRunWin = new BrowserWindow({
    width: 640, height: 720, title: 'Valley Forever - Connect GiveGigs',
    icon: ICON_PATH, backgroundColor: '#0b0b12', skipTaskbar: false,
    show: true, center: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, 'preload.js') },
  });
  firstRunWin.on('closed', () => { firstRunWin = null; });
  firstRunWin.loadFile(path.join(__dirname, 'first-run.html'));
}
function authSenderOk(e) {
  try {
    if (!firstRunWin || firstRunWin.isDestroyed() || e.sender.id !== firstRunWin.webContents.id) return false;
    const u = new URL(e.senderFrame.url);
    return u.protocol === 'file:' && decodeURIComponent(u.pathname).endsWith('/first-run.html');
  } catch { return false; }
}
ipcMain.handle('auth:status', (e) => authSenderOk(e) ? authStatus() : { configured: false });
ipcMain.handle('auth:open-login', async (e) => {
  if (!authSenderOk(e)) return { ok: false };
  await shell.openExternal(valleyAuth.LOGIN_URL);
  return { ok: true, url: valleyAuth.LOGIN_URL };
});
ipcMain.handle('auth:save-key', async (e, key) => {
  if (!authSenderOk(e)) return { ok: false, error: 'Blocked.' };
  const v = await valleyAuth.validateGiveGigsKey(key);
  if (!v.ok) return v;
  const meta = valleyAuth.saveCredential(app.getPath('userData'), key, safeStorage, v.identity);
  setTimeout(() => { if (firstRunWin) firstRunWin.close(); if (!win) createWindow(); else showWindow(); }, 900);
  return { ok: true, identity: v.identity, storage: meta.storage };
});
let pendingPkce = null;
try { app.setAsDefaultProtocolClient('valleyforever'); } catch {}
async function handleOAuthCallback(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'valleyforever:' || !pendingPkce) return;
    if (u.searchParams.get('state') !== pendingPkce.state) return;
    const code = u.searchParams.get('code'); if (!code) return;
    const r = await valleyAuth.exchangeOAuthCode(code, pendingPkce.verifier);
    pendingPkce = null;
    if (r.ok) { valleyAuth.saveCredential(app.getPath('userData'), r.token, safeStorage, r.identity);
      if (firstRunWin) firstRunWin.close(); if (!win) createWindow(); else showWindow(); }
  } catch {}
}
app.on('open-url', (e, url) => { e.preventDefault(); handleOAuthCallback(url); });
ipcMain.handle('auth:open-oauth', async (e) => {
  if (!authSenderOk(e)) return { ok: false, error: 'Blocked.' };
  pendingPkce = valleyAuth.pkcePair();
  await shell.openExternal(valleyAuth.oauthAuthorizeUrl(pendingPkce));
  return { ok: true };
});
ipcMain.handle('auth:login-password', async (e, email, password) => {
  if (!authSenderOk(e)) return { ok: false, error: 'Blocked.' };
  const r = await valleyAuth.loginWithPassword(email, password);
  if (!r.ok) return r;
  const meta = valleyAuth.saveCredential(app.getPath('userData'), r.token, safeStorage, r.identity);
  setTimeout(() => { if (firstRunWin) firstRunWin.close(); if (!win) createWindow(); else showWindow(); }, 900);
  return { ok: true, identity: r.identity, storage: meta.storage, method: r.method };
});
ipcMain.handle('auth:skip', (e) => {
  if (!authSenderOk(e)) return { ok: false };
  if (firstRunWin) firstRunWin.close();
  if (!win) createWindow(); else showWindow();
  return { ok: true };
});

function initPet() {
  if (pet) { if (pet.settings().enabled) pet.show(); return; }
  pet = createPet({ app, BrowserWindow, Menu, ipcMain, screen, globalShortcut,
    loadSettings, saveSettings, showWindow, openHub, shutOffEverything, voiceMuted, toggleVoiceMute, updateStatus,
    iconPath: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined });
  if (pet.settings().enabled) pet.show();
}
async function createWindow() {
  await ensureServices();
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 720, minHeight: 520,
    title: 'Valley Forever',
    icon: ICON_PATH,
    backgroundColor: '#0b0b12',
    autoHideMenuBar: false,
    skipTaskbar: false,
    show: true,
    center: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, 'preload.js') },
  });
  win.webContents.on('console-message', (e, level, message) => {
    consoleLog.push({ level, message, at: new Date().toISOString() });
    if (consoleLog.length > 500) consoleLog.shift();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url); return { action: 'deny' };
  });
  win.on('close', confirmClose);
  win.on('closed', () => { win = null; });
  buildMenu();
  createTray();
  initPet();
  if (loadSettings().automation) startApi();
  win.webContents.on('dom-ready', injectStatusBar);
  await win.loadURL(HOME_URL);
  injectStatusBar();
  win.center(); win.show(); win.focus();
}

if (process.argv.includes('--valley-admin-helper')) {
  // Runs only after UAC approval. Records proof, exits. No window.
  app.whenReady().then(async () => {
    const arg = process.argv.find((a) => a.startsWith('--admin-state='));
    const target = arg ? arg.slice('--admin-state='.length) : adminStatePath();
    if (await isElevated()) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, JSON.stringify({ enabled: true, acknowledged: true,
        enabled_at: new Date().toISOString(), elevated_proof: true }, null, 2));
      app.exit(0);
    } else app.exit(1);
  });
} else if (process.argv.includes('--valley-admin-status')) {
  app.whenReady().then(async () => {
    console.log(JSON.stringify(await adminStatus())); app.exit(0);
  });
} else if (process.argv.includes('--valley-auth-status')) {
  app.whenReady().then(() => {
    console.log(JSON.stringify(authStatus())); app.exit(0);
  });
} else if (process.argv.includes('--ensure-only')) {
  // Legacy flag: Valley Forever is never purely background, so this now
  // opens the visible taskbar window + tray like a normal launch.
  app.whenReady().then(createWindow);
} else {
  if (!app.requestSingleInstanceLock()) app.quit();
  else {
    app.on('second-instance', (e, argv) => {
      if (argv.includes('--shut-off')) shutOffEverything();
      else if (argv.some(a => a.startsWith('valleyforever://'))) handleOAuthCallback(argv.find(a => a.startsWith('valleyforever://')));
      else if (argv.includes('--pet')) { initPet(); pet.toggle(); }
      else showWindow();
    });
    app.whenReady().then(async () => {
      installPermissionHandlers();
      updater = createUpdater({ app, loadSettings, saveSettings,
        onStatus: () => { refreshChrome(); injectStatusBar();
          if (pet && pet.syncUpdate) pet.syncUpdate(updateStatus()); } });
      updater.start();
      try { globalShortcut.register('CommandOrControl+Shift+M', () => toggleVoiceMute()); } catch {}
      if (process.argv.includes('--pet-only')) {
        // Desktop-pet mode: pet + tray visible, main window on demand
        // (double-click pet / tray Open). Never invisible.
        buildMenu(); try { createTray(); } catch {} initPet();
        if (pet && !pet.settings().enabled) pet.toggle();
      }
      else if (!authStatus().configured) { try { createTray(); } catch {} initPet(); openFirstRun(false); }
      else createWindow();
    });
    app.on('window-all-closed', () => { if (shuttingOff) app.quit(); });
    app.on('activate', showWindow);
  }
}
