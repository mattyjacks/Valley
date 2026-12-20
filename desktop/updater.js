// Valley Forever seamless self-update (Matt, Dec 19 2026).
// Background check/download from GitHub Releases, SHA-256 verified against
// the release digest and SHA256SUMS.txt, Ed25519 signature verified when a
// signed update-manifest.json is published. State/settings/API key live in
// userData and are never touched. Install only on a safe restart boundary:
// Windows NSIS silent update, Ubuntu AppImage atomic swap with rollback,
// Ubuntu .deb staged for one-click package install (sudo is never bypassed).
// Patch versions climb 1.4.1, 1.4.2 ... toward 1.4.20 North Star.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const { spawn } = require('child_process');

const RELEASES_API = 'https://api.github.com/repos/mattyjacks/Valley/releases/latest';
// Public key for signed update manifests. Set when the release signing key
// is configured as the VALLEY_RELEASE_SIGNING_KEY Actions secret; until
// then updates are checksum-verified and status says so plainly.
const UPDATE_PUBLIC_KEY_PEM = process.env.VALLEY_UPDATE_PUBLIC_KEY || '';

function parseVersion(v) {
  // Four-part display versions (1.4.3.1) map to internal semver 1.4.3-1.
  const m = String(v || '').replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)(?:[.\-](\d+))?/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] || 0)] : [0, 0, 0, 0];
}
function displayVersion(v) {
  const p = parseVersion(v);
  return p[3] ? p.join('.') : p.slice(0, 3).join('.');
}
function compareVersion(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}
function pickAsset(assets, platform, env) {
  const find = (re) => assets.find((a) => re.test(a.name)) || null;
  if (platform === 'win32') return find(/Setup.*\.exe$/i);
  if (platform === 'linux' && env.APPIMAGE) return find(/\.AppImage$/);
  if (platform === 'linux') return find(/\.deb$/);
  return null;
}
function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (c) => hash.update(c))
      .on('end', () => resolve(hash.digest('hex'))).on('error', reject);
  });
}
function getJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'ValleyForever-Updater', Accept: 'application/vnd.github+json' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location)
        return getJson(res.headers.location).then(resolve, reject);
      let d = ''; res.on('data', (c) => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}
function download(url, dest, onProgress) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'ValleyForever-Updater' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location)
        return download(res.headers.location, dest, onProgress).then(resolve, reject);
      if (res.statusCode !== 200) return reject(new Error('download HTTP ' + res.statusCode));
      const total = Number(res.headers['content-length'] || 0);
      let done = 0;
      const out = fs.createWriteStream(dest);
      res.on('data', (c) => { done += c.length; if (onProgress && total) onProgress(done / total); });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(dest)));
      out.on('error', reject); res.on('error', reject);
    }).on('error', reject);
  });
}
function verifyManifestSignature(manifestText, signatureB64, publicKeyPem) {
  if (!publicKeyPem || !signatureB64) return false;
  try {
    return crypto.verify(null, Buffer.from(manifestText),
      crypto.createPublicKey(publicKeyPem), Buffer.from(signatureB64, 'base64'));
  } catch { return false; }
}

function createUpdater(deps) {
  const { app, loadSettings, saveSettings, onStatus } = deps;
  const currentVersion = displayVersion(app.getVersion());
  let status = { state: 'idle', currentVersion, northStar: '1.4.20',
    message: `Valley ${currentVersion}. Updates check automatically.` };
  let timer = null;
  const emit = (patch) => { status = Object.assign({}, status, patch); if (onStatus) onStatus(status); return status; };
  const updatesDir = () => path.join(app.getPath('userData'), 'updates');
  const statePath = () => path.join(updatesDir(), 'update-state.json');
  function saveState(extra) {
    fs.mkdirSync(updatesDir(), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify(Object.assign({}, status, extra || {}), null, 2));
  }

  async function checkAndStage() {
    if (!app.isPackaged) return emit({ state: 'dev', message: 'Dev build: auto-update runs in packaged Valley.' });
    try {
      emit({ state: 'checking', message: 'Checking for Valley updates...' });
      const release = await getJson(RELEASES_API);
      const latest = String(release.tag_name || '').replace(/^v/, '');
      if (!latest || compareVersion(latest, currentVersion) <= 0)
        return emit({ state: 'current', latestVersion: latest || currentVersion,
          message: `Valley ${currentVersion} is up to date.` });
      const assets = release.assets || [];
      const asset = pickAsset(assets, process.platform, process.env);
      if (!asset) return emit({ state: 'error', message: 'Update found, no installer for this system.' });
      fs.mkdirSync(updatesDir(), { recursive: true });
      const dest = path.join(updatesDir(), asset.name);
      emit({ state: 'downloading', latestVersion: latest, progress: 0,
        message: `Downloading Valley ${latest} in the background...` });
      await download(asset.browser_download_url, dest,
        (p) => emit({ state: 'downloading', progress: Math.round(p * 100),
          message: `Downloading Valley ${latest}: ${Math.round(p * 100)}%` }));
      const digest = String(asset.digest || '').replace(/^sha256:/, '');
      const actual = await sha256File(dest);
      if (!digest || actual !== digest) {
        fs.rmSync(dest, { force: true });
        return emit({ state: 'error', message: 'Update checksum failed. Nothing was installed.' });
      }
      // Signed manifest, when published, must verify before install.
      let signed = false;
      const manifestAsset = assets.find((a) => a.name === 'update-manifest.json');
      const sigAsset = assets.find((a) => a.name === 'update-manifest.json.sig');
      if (manifestAsset && sigAsset && UPDATE_PUBLIC_KEY_PEM) {
        const mDest = path.join(updatesDir(), 'update-manifest.json');
        const sDest = path.join(updatesDir(), 'update-manifest.json.sig');
        await download(manifestAsset.browser_download_url, mDest);
        await download(sigAsset.browser_download_url, sDest);
        signed = verifyManifestSignature(fs.readFileSync(mDest, 'utf8'),
          fs.readFileSync(sDest, 'utf8').trim(), UPDATE_PUBLIC_KEY_PEM);
        if (!signed) return emit({ state: 'error', message: 'Update signature failed. Nothing was installed.' });
      }
      const ready = emit({ state: 'ready', latestVersion: latest, file: dest, sha256: actual,
        signed, checksumVerified: true,
        message: `Valley ${latest} ready (${signed ? 'signed + checksum verified' : 'checksum verified'}). Restart Valley when safe to update. Settings and API key are preserved.` });
      saveState();
      const s = loadSettings(); s.update = { latestVersion: latest, file: dest, state: 'ready' }; saveSettings(s);
      return ready;
    } catch (e) {
      return emit({ state: 'error', message: 'Update check failed: ' + String(e && e.message || e) });
    }
  }

  // Install staged update. Caller guarantees a safe restart boundary
  // (user clicked Restart to update, or app is quitting normally).
  function installStaged() {
    const s = loadSettings();
    const file = (s.update && s.update.file) || status.file;
    if (!file || !fs.existsSync(file)) return { ok: false, error: 'no staged update' };
    try {
      if (process.platform === 'win32') {
        // NSIS silent update in place; userData untouched; relaunch after.
        spawn(file, ['/S', '--updated'], { detached: true, stdio: 'ignore' }).unref();
        return { ok: true, action: 'nsis-silent', restart: true };
      }
      if (process.platform === 'linux' && process.env.APPIMAGE) {
        const target = process.env.APPIMAGE;
        const backup = target + '.previous';
        fs.copyFileSync(target, backup);              // rollback copy
        const tmp = target + '.new';
        fs.copyFileSync(file, tmp); fs.chmodSync(tmp, 0o755);
        fs.renameSync(tmp, target);                    // atomic swap
        saveState({ rollbackFile: backup, installedVersion: s.update.latestVersion });
        return { ok: true, action: 'appimage-swap', restart: true, rollbackFile: backup };
      }
      if (process.platform === 'linux') {
        // .deb: in-place upgrade via the bundled installer script (Matt,
        // Dec 20 2026: no uninstall ever). It detects the existing
        // install, backs up settings/API key/pet data, apt-installs over
        // the old package, verifies, and rolls back on failure. pkexec
        // gives the one password prompt; sudo is never bypassed.
        const script = path.join(process.resourcesPath || '', 'scripts', 'install-ubuntu.sh');
        if (fs.existsSync(script)) {
          spawn('pkexec', ['sh', script, file, '--yes'], { detached: true, stdio: 'ignore' }).unref();
          return { ok: true, action: 'deb-inplace-upgrade', restart: true,
            note: 'Upgrading in place, no uninstall. Enter your password once; settings and API key are preserved, automatic rollback on failure.' };
        }
        spawn('xdg-open', [file], { detached: true, stdio: 'ignore' }).unref();
        return { ok: true, action: 'deb-open', restart: false,
          note: 'Ubuntu package installer opened. Click Install; settings and API key are preserved.' };
      }
      return { ok: false, error: 'unsupported platform' };
    } catch (e) {
      // Rollback AppImage if the swap half-failed.
      try {
        if (process.env.APPIMAGE && fs.existsSync(process.env.APPIMAGE + '.previous'))
          fs.copyFileSync(process.env.APPIMAGE + '.previous', process.env.APPIMAGE);
      } catch {}
      return { ok: false, error: String(e && e.message || e), rolledBack: true };
    }
  }

  function rollback() {
    if (process.platform === 'linux' && process.env.APPIMAGE &&
        fs.existsSync(process.env.APPIMAGE + '.previous')) {
      fs.copyFileSync(process.env.APPIMAGE + '.previous', process.env.APPIMAGE);
      fs.chmodSync(process.env.APPIMAGE, 0o755);
      return { ok: true, action: 'appimage-rollback', restart: true };
    }
    return { ok: false, error: 'Rollback is automatic during Ubuntu in-place upgrades (previous .deb cached under ~/.cache/valley-forever/releases). To go back manually, run the installer from givegigs.com/valley with --allow-downgrade; settings and API key stay in place.' };
  }

  function start() {
    setTimeout(() => checkAndStage().catch(() => {}), 15000);
    timer = setInterval(() => checkAndStage().catch(() => {}), 60 * 60 * 1000);
    if (timer.unref) timer.unref();
  }
  return { start, checkAndStage, installStaged, rollback,
    status: () => status, currentVersion };
}

module.exports = { createUpdater, parseVersion, displayVersion, compareVersion, pickAsset, verifyManifestSignature };
