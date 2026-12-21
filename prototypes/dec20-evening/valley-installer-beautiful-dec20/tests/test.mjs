import fs from 'node:fs'; import assert from 'node:assert';
const root=new URL('..',import.meta.url).pathname;
const html=fs.readFileSync(root+'installer-animated.html','utf8');
for(const s of ['VALLEY LINUX 2026 AD v2.1','vb-terms-2026.2','Valley-Pink-7K3Q9AX4M2','No GRUB menu','prefers-reduced-motion','@keyframes dance']) assert(html.includes(s),s);
assert(!/—|–/.test(html),'no em/en dashes');
const screens=fs.readdirSync(root+'screens').filter(f=>f.endsWith('.png'));
assert.equal(screens.length,7);
for(const f of screens){const b=fs.readFileSync(root+'screens/'+f);assert.equal(b.readUInt32BE(16),1366,f);assert.equal(b.readUInt32BE(20),768,f)}
assert.equal(fs.readdirSync(root+'assets').filter(f=>f.endsWith('.webp')).length,9);
console.log('8/8 pass');
