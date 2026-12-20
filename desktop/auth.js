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
const LOGIN_URL = 'https://givegigs.com/user/dashboard?tab=api-keys';
const OAUTH_AUTHORIZE_URL = 'https://givegigs.com/oauth/authorize';
const OAUTH_TOKEN_URL = 'https://givegigs.com/api/auth/oauth/token';
const MOBILE_LOGIN_URL = 'https://givegigs.com/api/auth/mobile-login';
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0 Safari/537.36 ValleyForever/1.4.3.3';

function validateGiveGigsKey(key, opts = {}) {
  const base = opts.baseUrl || GIVEGIGS_BASE;
  const clean = String(key || '').trim();
  return new Promise((resolve) => {
    if (!clean) return resolve({ ok: false, status: 0, error: 'Paste your GiveGigs API key first.' });
    if (!clean.startsWith('givegigs-'))
      return resolve({ ok: false, status: 0, error: 'GiveGigs API keys start with "givegigs-". Check the key and try again.' });
    let url;
    try { url = new URL('/api/ai/me', base); } catch { return resolve({ ok: false, status: 0, error: 'Bad GiveGigs base URL.' }); }
    if (url.protocol !== 'https:' && !(url.protocol==='http:' && (url.hostname==='127.0.0.1'||url.hostname==='localhost'))) return resolve({ ok:false, status:0, error:'Refusing non-HTTPS auth endpoint.' });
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
  const backend = safeStorage && safeStorage.getSelectedStorageBackend ? safeStorage.getSelectedStorageBackend() : null;
  if (safeStorage && safeStorage.isEncryptionAvailable() && backend !== 'basic_text') {
    blob = safeStorage.encryptString(clean);
  } else if (backend === 'basic_text') {
    // Linux basic_text is obfuscation, not encryption. Refuse to persist.
    throw new Error('OS keychain unavailable (basic_text). Refusing to store credential. Install gnome-keyring/kwallet, or use local-only mode.');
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


// OAuth 2.0 + PKCE (S256). GiveGigs backend endpoints may not be live yet;
// flows fail closed with a clear message, never fall back to password storage.
function pkcePair(){ const verifier=crypto.randomBytes(32).toString('base64url');
  const challenge=crypto.createHash('sha256').update(verifier).digest('base64url');
  return {verifier, challenge, state:crypto.randomBytes(16).toString('base64url')}; }
function oauthAuthorizeUrl(pkce, redirectUri){
  const u=new URL(OAUTH_AUTHORIZE_URL);
  u.searchParams.set('response_type','code'); u.searchParams.set('client_id','valley-forever');
  u.searchParams.set('redirect_uri', redirectUri||'valleyforever://auth/callback');
  u.searchParams.set('code_challenge', pkce.challenge); u.searchParams.set('code_challenge_method','S256');
  u.searchParams.set('state', pkce.state); u.searchParams.set('scope','profile read write mail:send blog:draft blog:publish jobs:write:external micromoney talk');
  return u.toString(); }
function postJson(urlStr, body, timeoutMs){
  return new Promise((resolve)=>{
    let url; try{url=new URL(urlStr);}catch{return resolve({ok:false,error:'Bad URL.'});}
    if(url.protocol!=='https:'&&!(url.protocol==='http:'&&(url.hostname==='127.0.0.1'||url.hostname==='localhost')))return resolve({ok:false,error:'Refusing non-HTTPS auth endpoint.'});
    const lib=url.protocol==='http:'?require('http'):https;
    const data=JSON.stringify(body);
    const req=lib.request(url,{method:'POST',timeout:timeoutMs||15000,
      headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data),'User-Agent':UA}},
      (res)=>{let d='';res.on('data',c=>{if(d.length<65536)d+=c;});res.on('end',()=>{
        let j=null; try{j=JSON.parse(d);}catch{}
        if(res.statusCode>=200&&res.statusCode<300&&j) resolve({ok:true,status:res.statusCode,json:j});
        else resolve({ok:false,status:res.statusCode,error:'Login failed (HTTP '+res.statusCode+'). Check your details, or use an API key. Email/password and OAuth need the GiveGigs auth endpoints live.'});
      });});
    req.on('timeout',()=>{req.destroy();resolve({ok:false,error:'Timed out reaching GiveGigs.'});});
    req.on('error',e=>resolve({ok:false,error:'Could not reach GiveGigs: '+e.message}));
    req.end(data); }); }
// Email+password: POSTed once over HTTPS, never stored/logged. Only the
// returned session/API token is kept (OS keychain via saveCredential).
async function loginWithPassword(email, password, opts={}){
  const e=String(email||'').trim(); const pw=String(password||'');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return {ok:false,error:'Enter a valid email address.'};
  if(pw.length<1) return {ok:false,error:'Enter your password.'};
  const r=await postJson(opts.url||MOBILE_LOGIN_URL,{email:e,password:pw,client:'valley-forever'},opts.timeoutMs);
  if(!r.ok) return r;
  const token=r.json.api_key||r.json.apiKey||r.json.access_token||r.json.token;
  if(!token) return {ok:false,error:'GiveGigs login succeeded but returned no token. Use an API key for now.'};
  return {ok:true, token, identity:r.json.identity||r.json.user||null, method:'email-password'};
}
async function exchangeOAuthCode(code, verifier, opts={}){
  const r=await postJson(opts.url||OAUTH_TOKEN_URL,{grant_type:'authorization_code',code:String(code||''),
    code_verifier:verifier,client_id:'valley-forever',redirect_uri:opts.redirectUri||'valleyforever://auth/callback'},opts.timeoutMs);
  if(!r.ok) return r;
  const token=r.json.api_key||r.json.apiKey||r.json.access_token||r.json.token;
  if(!token) return {ok:false,error:'OAuth exchange returned no token.'};
  return {ok:true, token, identity:r.json.identity||r.json.user||null, method:'oauth-pkce'};
}

module.exports = { pkcePair, oauthAuthorizeUrl, loginWithPassword, exchangeOAuthCode, OAUTH_AUTHORIZE_URL, GIVEGIGS_BASE, LOGIN_URL, validateGiveGigsKey, saveCredential, loadCredential, credentialStatus, clearCredential };
