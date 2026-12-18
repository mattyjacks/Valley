// Valley Forever — one-paste setup prototype (local only, no deploy)
// Security model:
//  - Browser NEVER stores the key (no localStorage/cookie), never logs it,
//    clears the input immediately, sends it once over loopback to this host.
//  - This host (NanoClaw host role) validates via GET /api/ai/me, then hands
//    the key to a Vault adapter. Default adapter = in-memory only (prototype).
//    Production adapters: OneCLI Agent Vault (NanoClaw default), OS keyring
//    (Tauri desktop), or GiveGigs server-side proxy (hosted). Raw key never
//    enters the NanoClaw container, bundle, config JSON, or logs.
//  - Only a SHA-256 fingerprint (first 8 hex) + scopes + auto-config persist.
//  - Binds 127.0.0.1 only. CSP, no-store, rate-limited, body-size capped.
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UPSTREAM = process.env.GIVEGIGS_API_BASE || 'https://givegigs.com';
const KEY_RE = /^givegigs-[A-Za-z0-9_-]{16,}$/;

// ---- Vault adapter interface -------------------------------------------
// put(ref, secret) / has(ref) / delete(ref). Swap for OneCLI/keyring/proxy.
class MemoryVault {
  #m = new Map();
  async put(ref, secret) { this.#m.set(ref, secret); }
  async has(ref) { return this.#m.has(ref); }
  async delete(ref) { this.#m.delete(ref); }
  // Deliberately NO get() exposed to app code: in production the vault/proxy
  // injects Authorization at egress; the agent/container never sees the key.
}
const vault = new MemoryVault();
let state = null; // {fingerprint, identity, scopes, config, configuredAt}
const attempts = []; // timestamps for rate limiting (no key material)

export function fingerprint(key) {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 8);
}

// Auto-config: everything derivable from the key alone, safe defaults.
export function autoConfig(me) {
  const scopes = me.scopes || me.permissions || [];
  const has = s => scopes.includes(s);
  return {
    app: 'Valley Forever',
    protocol: { name: 'valley-forever', version: '1.0.0',
      spec: 'VALLEY-FOREVER-PROTOCOL.md (open, versioned, plain-text)',
      exportFormats: ['json', 'sqlite', 'markdown'],
      note: 'No vendor lock: companion = portable documents; unknown fields preserved.' },
    runtime: 'nanoclaw',               // host process + container per session
    model: { provider: 'givegigs', adapter: 'givegigs-ai-api',
             note: 'Metered computation via GiveGigs; no second model key needed. BYOK/Ollama optional later.' },
    tools: {
      registry: 'givegigs-306-ops',
      read: true,
      write: has('write') || scopes.some(s => /write|draft/.test(s)),
      confirmationRequired: ['mail:send', 'blog:publish', 'jobs:write:external',
        'payments', 'delete', 'api-keys'],
      note: 'Writes/sends/spend always human-confirmed server-side.',
    },
    memory: { mode: 'local-first', store: 'indexeddb/sqlite-per-agent-group',
              sync: false, exportable: true },
    channels: { enabled: ['pwa'], available: ['telegram', 'email'],
                note: 'PWA works instantly; Telegram/email need a bot/mailbox link, so they are one-tap opt-ins after setup, not setup steps.' },
    safety: { aiDisclosure: true, romanticRoleplay: false, claimHuman: false,
              locked: true },
    schedule: { checkIns: 'opt-in', quietHours: '22:00-08:00 local' },
  };
}

async function validateKey(key) {
  const r = await fetch(`${UPSTREAM}/api/ai/me`, {
    headers: { Authorization: `Bearer ${key}`,
               'User-Agent': 'ValleyForever/0.1 (+https://givegigs.com)' },
    signal: AbortSignal.timeout(10000), redirect: 'error',
  });
  if (r.status === 401 || r.status === 403) return { ok: false, reason: 'rejected' };
  if (!r.ok) return { ok: false, reason: `upstream-${r.status}` };
  return { ok: true, me: await r.json() };
}

function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(obj));
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      const html = await readFile(path.join(HERE, 'public/index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'" });
      return res.end(html);
    }
    const STATIC = { '/valley-avatar.webp': 'image/webp',
      '/valley-avatar.css': 'text/css; charset=utf-8',
      '/valley-avatar.js': 'text/javascript; charset=utf-8' };
    if (req.method === 'GET' && STATIC[url.pathname]) {
      const file = await readFile(path.join(HERE, 'public', url.pathname.slice(1)));
      res.writeHead(200, { 'Content-Type': STATIC[url.pathname],
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(file);
    }
    if (req.method === 'GET' && url.pathname === '/api/status') {
      return send(res, 200, state
        ? { configured: true, app: 'Valley Forever', fingerprint: state.fingerprint,
            identity: state.identity, scopes: state.scopes, config: state.config }
        : { configured: false, app: 'Valley Forever' });
    }
    if (req.method === 'POST' && url.pathname === '/api/setup') {
      const now = Date.now();
      while (attempts.length && now - attempts[0] > 60000) attempts.shift();
      if (attempts.length >= 5) return send(res, 429, { error: 'Too many attempts; wait a minute.' });
      attempts.push(now);
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) return send(res, 413, { error: 'Too large.' });
      }
      let key;
      try { key = JSON.parse(body).apiKey?.trim(); } catch { /* fallthrough */ }
      body = null;
      if (!key || !KEY_RE.test(key)) {
        return send(res, 400, { error: 'That does not look like a GiveGigs API key (givegigs-…). Nothing was stored.' });
      }
      const v = await validateKey(key).catch(() => ({ ok: false, reason: 'unreachable' }));
      if (!v.ok) { key = null;
        return send(res, v.reason === 'rejected' ? 401 : 502,
          { error: v.reason === 'rejected'
              ? 'GiveGigs rejected that key. Nothing was stored.'
              : 'Could not reach GiveGigs to validate. Nothing was stored.' }); }
      const fp = fingerprint(key);
      await vault.put(`givegigs:${fp}`, key);   // vault/keyring/proxy in prod
      key = null;                               // drop reference immediately
      const me = v.me;
      state = { fingerprint: fp,
        identity: me.name || me.agent?.name || me.email || 'GiveGigs agent',
        scopes: me.scopes || me.permissions || [],
        config: autoConfig(me), configuredAt: new Date().toISOString() };
      console.log(`[valley-forever] configured fp=${fp} scopes=${state.scopes.length}`); // never the key
      return send(res, 200, { configured: true, app: 'Valley Forever',
        fingerprint: fp, identity: state.identity,
        scopes: state.scopes, config: state.config });
    }
    if (req.method === 'POST' && url.pathname === '/api/disconnect') {
      if (state) await vault.delete(`givegigs:${state.fingerprint}`);
      state = null;
      return send(res, 200, { configured: false, app: 'Valley Forever' });
    }
    return send(res, 404, { error: 'Not found.' });
  } catch { return send(res, 500, { error: 'Local setup error. Nothing was stored.' }); }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4177);
  server.listen(port, '127.0.0.1', () =>
    console.log(`Valley Forever one-paste setup: http://127.0.0.1:${port} (local only)`));
}
