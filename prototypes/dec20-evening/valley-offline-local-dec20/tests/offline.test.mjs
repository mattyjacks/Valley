import assert from'node:assert';import{capabilities,route}from'../src/offline.mjs';
let c=capabilities({online:false,ramGB:4,model:'gemma'});assert.equal(c.voiceIn,true);assert.equal(c.web,false);assert.equal(c.queueOutbound,true);assert.equal(c.fps,10);
assert.equal(route('chat',false),'local');assert.equal(route('email',false),'queue-until-online');assert.equal(route('web',true),'cloud-or-local');
console.log('6/6 pass');
