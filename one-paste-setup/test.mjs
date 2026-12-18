// Valley Forever one-paste setup tests — FAKE keys only, mock upstream.
import http from 'node:http';
import assert from 'node:assert';

const FAKE_GOOD = 'givegigs-FAKEtestkey0000000001';
const FAKE_BAD  = 'givegigs-FAKEwrongkey000000002';
let upstreamSawAuth = null;

const upstream = http.createServer((req, res) => {
  upstreamSawAuth = req.headers.authorization;
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/api/ai/me' && upstreamSawAuth === `Bearer ${FAKE_GOOD}`) {
    return res.end(JSON.stringify({ name: 'Test Agent',
      scopes: ['read', 'write', 'mail:read', 'mail:draft'] }));
  }
  res.statusCode = 401; res.end(JSON.stringify({ error: 'unauthorized' }));
});
await new Promise(r => upstream.listen(0, '127.0.0.1', r));
process.env.GIVEGIGS_API_BASE = `http://127.0.0.1:${upstream.address().port}`;

const { server, fingerprint, autoConfig } = await import('./server.mjs');
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const post = (p, body) => fetch(base + p, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// 1. Page names the app Valley Forever, single paste field
const html = await (await fetch(base + '/')).text();
assert.match(html, /Valley Forever/);
assert.match(html, /type="password"/);
assert.doesNotMatch(html, /localStorage\.setItem\([^)]*apiKey/);

// 2. Malformed key rejected, nothing stored
let r = await post('/api/setup', { apiKey: 'not-a-key' });
assert.equal(r.status, 400);
assert.equal((await (await fetch(base + '/api/status')).json()).configured, false);

// 3. Well-formed but wrong fake key rejected by upstream
r = await post('/api/setup', { apiKey: FAKE_BAD });
assert.equal(r.status, 401);
assert.equal((await (await fetch(base + '/api/status')).json()).configured, false);

// 4. Good fake key: validated, auto-configured, key never echoed
r = await post('/api/setup', { apiKey: FAKE_GOOD });
assert.equal(r.status, 200);
const bodyText = await r.text();
assert.ok(!bodyText.includes(FAKE_GOOD), 'key must never be echoed');
const s = JSON.parse(bodyText);
assert.equal(s.app, 'Valley Forever');
assert.equal(s.identity, 'Test Agent');
assert.equal(s.fingerprint, fingerprint(FAKE_GOOD));
assert.equal(s.config.runtime, 'nanoclaw');
assert.equal(s.config.model.provider, 'givegigs');
assert.equal(s.config.tools.write, true);
assert.ok(s.config.tools.confirmationRequired.includes('mail:send'));
assert.equal(s.config.memory.sync, false);
assert.deepEqual(s.config.channels.enabled, ['pwa']);
assert.equal(s.config.safety.locked, true);
assert.equal(s.config.protocol.version, '1.0.0');
assert.equal(upstreamSawAuth, `Bearer ${FAKE_GOOD}`); // header only, never URL

// 5. Status persists config without key material
const st = await (await fetch(base + '/api/status')).json();
assert.equal(st.configured, true);
assert.ok(!JSON.stringify(st).includes(FAKE_GOOD));

// 6. Disconnect forgets
r = await post('/api/disconnect', {});
assert.equal((await r.json()).configured, false);
assert.equal((await (await fetch(base + '/api/status')).json()).configured, false);

// 7. autoConfig is scope-driven (read-only key => no write)
assert.equal(autoConfig({ scopes: ['read'] }).tools.write, false);

server.close(); upstream.close();
console.log('Valley Forever one-paste setup: ALL TESTS PASS (fake keys, mock upstream)');
