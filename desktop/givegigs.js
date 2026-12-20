// Valley Forever GiveGigs parity client (v1.4.3.3).
// Every catalogued GiveGigs operation (305 ops / 188 endpoints / 37 groups,
// snapshot from GET /api/ai/mcp) is reachable from Valley Forever through
// this one allowlisted client: Agent Mail, jobs, workers, gigs/tasks,
// dashboard data, Micro Money, tools, agent accounts, chat, social, blog,
// CRM, invoices, projects, wiki, orgs, real estate, dating, compute, etc.
// Web-only surfaces (Games, Shop, dashboard pages) open in-app.
//
// Safety model:
// - Only catalogued method+path patterns may be called. No arbitrary URLs.
// - Credential (API key / OAuth token / email-login token) stays in the OS
//   keychain, is sent only to https://givegigs.com, never logged.
// - Approval tiers: read = auto; write = confirm dialog in main process;
//   consequential (send mail/message, publish, delete, spend Micro Money,
//   hire, apply, sponsor) = explicit confirm naming method+path.
// - Session-only endpoints are marked; API keys get an honest 401 from
//   GiveGigs and Valley surfaces the web sign-in path instead.
// - Client-side rate limiting mirrors server limits (100 read/min,
//   20 write/min) and honors Retry-After.
const https = require('https');
const catalog = require('./givegigs-catalog.json');

const BASE = 'https://givegigs.com';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0 Safari/537.36 ValleyForever/1.4.3.3';

const CONSEQUENTIAL = [
  /\/agent-mail\/approve/, /\/ai\/chat\/[^/]+\/hire/, /\/jobs\/[^/]+\/apply/,
  /\/micromoney\/sponsor/, /\/posts\/[^/]+\/publish/, /\/ai\/compute$/,
  /\/ai\/tasks\/[^/]+\/apply/, /\/promote\/generate/, /\/invoice/,
  /\/date\//, /\/orgs\/[^/]+\/invites/, /\/delegations\/(switch|exit)/,
];

function patternToRegex(p) {
  const esc = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\{[^}]+\\\}/g, '[^/]+');
  return new RegExp('^' + esc + '$');
}
for (const op of catalog.operations) op._re = patternToRegex(op.path.split('?')[0]);

function findOperation(method, path) {
  const clean = String(path || '').split('?')[0];
  return catalog.operations.find(o => o.method === method && o._re.test(clean)) || null;
}

function approvalTier(op) {
  if (!op) return 'blocked';
  if (op.readOnly || op.method === 'GET' || op.method === 'OPTIONS') return 'read';
  if (op.destructive || op.method === 'DELETE' || op.usesMicroMoney ||
      CONSEQUENTIAL.some(re => re.test(op.path))) return 'consequential';
  return 'write';
}

function groups() {
  const by = {};
  for (const op of catalog.operations) {
    by[op.group] = by[op.group] || { name: op.group, operations: 0, reads: 0, writes: 0, sessionOnly: 0, skill: op.skill };
    by[op.group].operations++;
    if (op.readOnly) by[op.group].reads++; else by[op.group].writes++;
    if (op.authMode === 'session') by[op.group].sessionOnly++;
  }
  return Object.values(by).sort((a, b) => a.name.localeCompare(b.name));
}

// Simple token buckets mirroring GiveGigs rate limits.
const buckets = { read: [], write: [] };
function rateOk(tier, now = Date.now()) {
  const key = tier === 'read' ? 'read' : 'write';
  const limit = key === 'read' ? 100 : 20;
  buckets[key] = buckets[key].filter(t => now - t < 60000);
  if (buckets[key].length >= limit) return false;
  buckets[key].push(now);
  return true;
}

// request({method, path, body, credential, approve, fetchImpl})
// approve(op, tier) must resolve true for write/consequential tiers.
async function request(opts) {
  const method = String(opts.method || 'GET').toUpperCase();
  const path = String(opts.path || '');
  if (!path.startsWith('/api/')) return { ok: false, status: 0, error: 'Only GiveGigs /api/ paths are allowed.' };
  const op = findOperation(method, path);
  if (!op) return { ok: false, status: 0, error: 'Not a catalogued GiveGigs operation: ' + method + ' ' + path };
  if (op.availability && op.availability !== 'available')
    return { ok: false, status: 503, error: 'GiveGigs marks this operation ' + op.availability + '.', op: pub(op) };
  const tier = approvalTier(op);
  if (tier !== 'read') {
    if (!opts.approve) return { ok: false, status: 0, error: 'Approval required (' + tier + ').', tier, op: pub(op) };
    const yes = await opts.approve(pub(op), tier, opts.body || null);
    if (!yes) return { ok: false, status: 0, error: 'Cancelled by user.', tier, op: pub(op) };
  }
  if (!rateOk(tier)) return { ok: false, status: 429, error: 'Valley client rate limit; wait a minute.', tier, op: pub(op) };
  const doFetch = opts.fetchImpl || defaultFetch;
  const r = await doFetch(method, BASE + path, opts.body || null, opts.credential || null);
  return { ...r, tier, op: pub(op) };
}

function pub(op) {
  const { _re, ...rest } = op; return rest;
}

function defaultFetch(method, url, body, credential) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'User-Agent': UA, Accept: 'application/json' };
    if (credential) headers.Authorization = 'Bearer ' + credential;
    if (data) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(data); }
    if (method !== 'GET') headers['Idempotency-Key'] = require('crypto').randomUUID();
    const req = https.request(url, { method, headers, timeout: 30000 }, (res) => {
      let d = '';
      res.on('data', c => { if (d.length < 1048576) d += c; });
      res.on('end', () => {
        let json = null; try { json = JSON.parse(d); } catch {}
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode,
          json, text: json ? undefined : d.slice(0, 4000),
          retryAfter: res.headers['retry-after'] || null });
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 0, error: 'Timed out reaching GiveGigs.' }); });
    req.on('error', e => resolve({ ok: false, status: 0, error: 'Could not reach GiveGigs: ' + e.message }));
    if (data) req.write(data);
    req.end();
  });
}

// Convenience wrappers for the surfaces Valley uses most.
const api = (credential, approve) => ({
  me: () => request({ path: '/api/ai/me', credential }),
  tools: () => request({ path: '/api/ai/tools', credential }),
  mailList: (limit = 25, offset = 0) => request({ path: `/api/agent-mail/list?limit=${limit}&offset=${offset}`, credential }),
  mailThread: (id) => request({ path: '/api/agent-mail/thread?id=' + encodeURIComponent(id), credential }),
  mailDraft: (body) => request({ method: 'POST', path: '/api/agent-mail/draft', body, credential, approve }),
  mailApprove: (body) => request({ method: 'POST', path: '/api/agent-mail/approve', body, credential, approve }),
  jobs: (q = '') => request({ path: '/api/jobs' + q, credential }),
  workers: (limit = 20) => request({ path: '/api/ai/workers?limit=' + limit, credential }),
  tasks: () => request({ path: '/api/ai/tasks', credential }),
  balance: () => request({ path: '/api/ai/micromoney/balance', credential }),
  quota: () => request({ path: '/api/ai/quota', credential }),
  search: (q, types) => request({ path: '/api/ai/search?q=' + encodeURIComponent(q) + (types ? '&types=' + types : ''), credential }),
  chatUnread: () => request({ path: '/api/ai/chat/unread', credential }),
  notifications: () => request({ path: '/api/notifications/count', credential }),
});

module.exports = { catalog, groups, findOperation, approvalTier, request, api, BASE,
  webSurfaces: catalog.webSurfaces };
