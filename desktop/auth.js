// Valley Forever first-run GiveGigs account setup.
// Two paths, one setup step:
//   1. Log in on GiveGigs.com in the system browser (web login), generate
//      an API key in the dashboard, paste it here. GiveGigs has no OAuth
//      endpoint for desktop apps yet, so browser login + key paste is the
//      honest flow; the key is validated before it is stored.
//   2. Paste an existing GiveGigs API key directly.
// Validation: GET https://givegigs.com/api/ai/me with Bearer key.
// Storage: Electron safeStorage (OS keychain / DPAPI on Windows, libsecret
// on Ubuntu) encrypted blob in userData. Plaintext fallback only when the
// OS keychain is unavailable, file mode 0600, and status reports it.
const fs = require('fs');
const https = require('https');
const path = require('path');

const GIVEGIGS_BASE = 'https://givegigs.com';
const LOGIN_URL = 'https://givegigs.com/ai';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0 Safari/537.36 ValleyForever/1.2.0';

function validateGiveGigsKey(key, opts = {}) {
  const base = opts.baseUrl || GIVEGIGS_BASE;
  const clean = String(key || '').trim();
  return new Promise((resolve) => {
    if (!clean) return resolve({ ok: false, status: 0, error: 'Paste your GiveGigs API key first.' });
    if (!clean.startsWith('givegigs-'))
      return resolve({ ok: false, status: 0, error: 'GiveGigs API keys start with "givegigs-". Check the key and try again.' });
    let url;
    try { url = new URL('/api/ai/me', base); } catch { return resolve({ ok: false, status: 0, error: 'Bad GiveGigs base URL.' }); }
    const lib = url.protocol === 'http:' ? require('http') : https;
    const req = lib.get(url, {
      timeout: opts.timeoutMs || 15000,
      headers: { Authorization: 'Bearer ' + clean, 'User-Agent': UA, Accept: 'application/json' },
    }, (res) => {
      let d = '';
      res.on('data', (c) => { if (d.length < 65536) d += c; });
      res.on('end', () => {
        if (res.statusCode === 200) {
          let identity = null;
          try {
            const j = JSON.parse(d);
            const src = j.agent || j.user || j.me || j;
            identity = {
              name: src.name || src.display_name || src.username || null,
              scopes: src.scopes || j.scopes || null,
            };
          } catch {}
          resolve({ ok: true, status: 200, identity });
        } else if (res.statusCode === 401 || res.statusCode === 403) {
          resolve({ ok: false, status: res.statusCode, error: 'GiveGigs rejected that key (HTTP ' + res.statusCode + '). Generate a fresh key in your dashboard and paste it again.' });
        } else {
          resolve({ ok: false, status: res.statusCode, error: 'GiveGigs validation returned HTTP ' + res.statusCode + '. Try again in a moment.' });
        }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 0, error: 'Validation timed out. Check your connection and try again.' }); });
    req.on('error', (e) => resolve({ ok: false, status: 0, error: 'Could not reach GiveGigs: ' + e.message }));
  });
}

function credentialPath(userDataDir) { return path.join(userDataDir, 'givegigs-credential.bin'); }
function metaPath(userDataDir) { return path.join(userDataDir, 'givegigs-account.json'); }

function saveCredential(userDataDir, key, safeStorage, identity) {
  fs.mkdirSync(userDataDir, { recursive: true });
  const clean = String(key).trim();
  let storage = 'os-keychain';
  let blob;
  if (safeStorage && safeStorage.isEncryptionAvailable()) {
    blob = safeStorage.encryptString(clean);
  } else {
    storage = 'file-0600-no-keychain';
    blob = Buffer.from(clean, 'utf8');
  }
  fs.writeFileSync(credentialPath(userDataDir), blob, { mode: 0o600 });
  try { fs.chmodSync(credentialPath(userDataDir), 0o600); } catch {}
  const meta = {
    configured: true, storage,
    identity: identity || null,
    validated_at: new Date().toISOString(),
    validation: 'GET /api/ai/me HTTP 200',
  };
  fs.writeFileSync(metaPath(userDataDir), JSON.stringify(meta, null, 2), { mode: 0o600 });
  return meta;
}

function loadCredential(userDataDir, safeStorage) {
  try {
    const blob = fs.readFileSync(credentialPath(userDataDir));
    const meta = JSON.parse(fs.readFileSync(metaPath(userDataDir), 'utf8'));
    if (meta.storage === 'os-keychain' && safeStorage && safeStorage.isEncryptionAvailable())
      return safeStorage.decryptString(blob);
    return blob.toString('utf8');
  } catch { return null; }
}

function credentialStatus(userDataDir, safeStorage) {
  let meta = null;
  try { meta = JSON.parse(fs.readFileSync(metaPath(userDataDir), 'utf8')); } catch {}
  const exists = fs.existsSync(credentialPath(userDataDir));
  return {
    configured: !!(exists && meta && meta.configured),
    storage: meta ? meta.storage : null,
    keychain_available: !!(safeStorage && safeStorage.isEncryptionAvailable()),
    identity: meta ? meta.identity : null,
    validated_at: meta ? meta.validated_at : null,
    login_url: LOGIN_URL,
  };
}

function clearCredential(userDataDir) {
  for (const f of [credentialPath(userDataDir), metaPath(userDataDir)])
    try { fs.unlinkSync(f); } catch {}
}

module.exports = { GIVEGIGS_BASE, LOGIN_URL, validateGiveGigsKey, saveCredential, loadCredential, credentialStatus, clearCredential };
