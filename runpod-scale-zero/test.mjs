import assert from 'node:assert';
import {MockRunPod,Orchestrator,monthlyCost} from './orchestrator.mjs';
let t=1_000_000;const now=()=>t;
const rp=new MockRunPod({coldStartMs:0});
const orch=new Orchestrator({runpod:rp,idleMs:600e3,now});
// login + first message race -> ONE pod
const[a,b]=await Promise.all([orch.ensureSession('kevin',{trigger:'login'}),
  orch.ensureSession('kevin',{trigger:'first-message'})]);
assert.equal(a.podId,b.podId);assert.equal(rp.calls.filter(c=>c[0]==='create').length,1);
assert.equal((await orch.status('kevin')).state,'awake');
// second user isolated pod+volume
const c=await orch.ensureSession('matthew');assert.notEqual(c.podId,a.podId);
// heartbeat keeps alive; idle terminates
t+=9*60e3;orch.heartbeat('kevin');t+=9*60e3;
let stopped=await orch.sweep();
assert.deepEqual(stopped.map(s=>s.userId),['matthew']); // kevin heartbeated, matthew idle 18m
assert.equal((await orch.status('kevin')).state,'awake');
t+=11*60e3;stopped=await orch.sweep();
assert.deepEqual(stopped,[{userId:'kevin',reason:'idle'}]);
assert.equal((await orch.status('kevin')).state,'asleep');
// wake again after sleep -> fresh pod, same volume spec
const d=await orch.ensureSession('kevin');assert.notEqual(d.podId,a.podId);
// capacity failure surfaces, no phantom session
const orch2=new Orchestrator({runpod:new MockRunPod({failCreate:true}),now});
await assert.rejects(()=>orch2.ensureSession('x'),/capacity/);
assert.equal((await orch2.status('x')).state,'asleep');
// cost model
assert.deepEqual(monthlyCost({hoursPerDay:2}),{compute:3.65,storage:0.7,total:4.35});
assert.equal(monthlyCost({hoursPerDay:24}).total,44.53);
assert.equal(monthlyCost({hoursPerDay:0}).total,0.7); // asleep = volume only
console.log('ALL PASS');
