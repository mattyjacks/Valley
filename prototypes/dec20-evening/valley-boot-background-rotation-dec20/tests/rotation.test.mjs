import assert from 'node:assert';
import {BACKGROUNDS,backgroundForBoot,nextBoots,advance,POLICY} from '../src/rotation.mjs';
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name)};
t('30 backgrounds bundled',()=>assert.equal(BACKGROUNDS.length,30));
t('different every boot, no repeat until all 30 seen',()=>{
  const seq=nextBoots({seed:42,boot:0},30).map(b=>b.id);
  assert.equal(new Set(seq).size,30);});
t('never same twice in a row across bag boundary',()=>{
  const seq=nextBoots({seed:42,boot:0},95).map(b=>b.id);
  for(let i=1;i<seq.length;i++)assert.notEqual(seq[i],seq[i-1]);});
t('deterministic per device seed',()=>assert.equal(
  backgroundForBoot({seed:7,boot:13}).id,backgroundForBoot({seed:7,boot:13}).id));
t('different devices get different orders',()=>assert.notDeepEqual(
  nextBoots({seed:1},10).map(b=>b.id),nextBoots({seed:999},10).map(b=>b.id)));
t('calm-only pool rotates calm backgrounds',()=>{
  const seq=nextBoots({seed:3,mood:'calm'},15);
  assert.ok(seq.every(b=>b.mood==='calm'));assert.equal(new Set(seq.map(b=>b.id)).size,15);});
t('pinned favorite overrides rotation',()=>assert.equal(
  backgroundForBoot({mode:'pinned',pinned:'ocean-waves',boot:5}).id,'ocean-waves'));
t('unknown pin refused',()=>assert.throws(()=>backgroundForBoot({mode:'pinned',pinned:'nope'})));
t('advance increments exactly once and records last',()=>{
  const s=advance({seed:42,boot:0});assert.equal(s.boot,1);assert.ok(s.last);});
t('policy: rotate default, offline, zero quota, guest wipe safe',()=>{
  assert.equal(POLICY.defaultMode,'rotate');assert.equal(POLICY.quota,0);
  assert.ok(POLICY.counterStoredIn.includes('Guest wipe'));});
console.log(n+'/'+n+' pass');
