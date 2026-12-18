import {test} from 'node:test'; import assert from 'node:assert';
import {decideRoute,OfflineQueue,mergeEvents,resolveSetting,powerCostMonthly,cloudCostMonthly,sessionScope} from '../src/hybrid.js';
const now=1_000_000_000;
const desk=(o={})=>({online:true,lastSeenMs:now,busy:false,...o});
const cloud=(o={})=>({enabled:true,balanceCents:500,...o});

test('desktop primary when fresh, even busy (governor queues)',()=>{
  assert.equal(decideRoute({desktop:desk(),cloud:cloud(),op:'chat',now}).route,'desktop');
  assert.match(decideRoute({desktop:desk({busy:true}),cloud:cloud(),op:'chat',now}).reason,/governor/);
});
test('stale desktop -> cloud under lease; no balance -> queue',()=>{
  const stale=desk({lastSeenMs:now-120_000});
  assert.equal(decideRoute({desktop:stale,cloud:cloud(),op:'chat',now}).route,'cloud');
  assert.equal(decideRoute({desktop:stale,cloud:cloud({balanceCents:0}),op:'chat',now}).route,'queue');
  assert.equal(decideRoute({desktop:stale,cloud:cloud({enabled:false}),op:'chat',now}).route,'queue');
});
test('live desktop lease blocks cloud split-brain',()=>{
  const stale=desk({lastSeenMs:now-120_000});
  const lease={holder:'desktop',expiresMs:now+60_000};
  assert.equal(decideRoute({desktop:stale,cloud:cloud(),op:'chat',now,lease}).route,'queue');
});
test('confirm ops never cloud/queue silently',()=>{
  const stale=desk({online:false,lastSeenMs:0});
  assert.equal(decideRoute({desktop:stale,cloud:cloud(),op:'mail:send',now}).route,'hold');
  assert.equal(decideRoute({desktop:desk(),cloud:cloud(),op:'payment',now}).route,'desktop');
});
test('queue idempotent, confirm rejected, expiry, ack-only drain',()=>{
  const q=new OfflineQueue();
  assert.equal(q.enqueue({idempotencyKey:'a',op:'chat',createdMs:1}).accepted,true);
  assert.equal(q.enqueue({idempotencyKey:'a',op:'chat',createdMs:2}).duplicate,true);
  assert.equal(q.enqueue({idempotencyKey:'b',op:'delete',createdMs:3}).accepted,false);
  q.enqueue({idempotencyKey:'c',op:'chat',createdMs:4,expiresMs:10});
  let out=q.drain(20,()=>({ack:false})); // a not acked -> stays, c behind it
  assert.equal(q.size,2);
  out=q.drain(20,()=>({ack:true}));
  assert.deepEqual(out.map(x=>x.status),['delivered','expired']); assert.equal(q.size,0);
});
test('event merge dedupes + deterministic order',()=>{
  const m=mergeEvents(
    [{id:'1',lamport:2,deviceId:'phone'},{id:'2',lamport:1,deviceId:'desktop'}],
    [{id:'1',lamport:2,deviceId:'phone'},{id:'3',lamport:2,deviceId:'desktop'}]);
  assert.deepEqual(m.map(e=>e.id),['2','3','1']);
});
test('setting LWW, desktop wins tie',()=>{
  assert.equal(resolveSetting([{value:'p',lamport:5,deviceId:'phone'},{value:'d',lamport:5,deviceId:'desktop'}]).value,'d');
  assert.equal(resolveSetting([{value:'p',lamport:6,deviceId:'phone'},{value:'d',lamport:5,deviceId:'desktop'}]).value,'p');
});
test('cost math: home idle vs cloud',()=>{
  const home=powerCostMonthly({idleWatts:25,activeWatts:65,activeHoursPerDay:4,pricePerKwh:0.30});
  assert.ok(home.dollars>5 && home.dollars<9, JSON.stringify(home));
  assert.equal(cloudCostMonthly({activeHoursPerDay:0}).total,0.70);
  assert.ok(cloudCostMonthly({activeHoursPerDay:24}).total>43);
});
test('phone session never holds GiveGigs key, mode isolated',()=>{
  const s=sessionScope('business');
  assert.equal(s.phoneHoldsGiveGigsKey,false); assert.equal(s.group,'valley-business');
});
