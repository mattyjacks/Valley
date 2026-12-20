// v1.4.3.2: Micro Money meter, auth PKCE/password validation, uninstall script, banned poses.
const assert=require('assert'); const fs=require('fs'); const path=require('path');
const mm=require('./micromoney'); const auth=require('./auth');
assert.strictEqual(mm.MM_PER_DOLLAR,1000000);
assert.strictEqual(mm.PACKS[5].mm,100000000);
assert.strictEqual(mm.BALANCE_CAP_MM,250000000);
assert.strictEqual(mm.clampBalance(999999999),250000000);
const m=new mm.TalkMeter(10000000); let r; for(let i=0;i<3600;i++) r=m.tick();
assert.strictEqual(r.spent,5000000,'3600s = $5 exactly'); assert.strictEqual(r.balance,5000000);
const m2=new mm.TalkMeter(1000); r=m2.tick(60); assert.strictEqual(r.balance,0); assert.ok(r.exhausted);
const p=auth.pkcePair(); assert.ok(p.verifier.length>=43); assert.ok(auth.oauthAuthorizeUrl(p).includes('code_challenge_method=S256'));
(async()=>{
  assert.strictEqual((await auth.loginWithPassword('bad','x')).ok,false);
  assert.strictEqual((await auth.loginWithPassword('a@b.co','')).ok,false);
  const sh=fs.readFileSync(path.join(__dirname,'scripts','uninstall-ubuntu.sh'),'utf8');
  for(const needle of ['--purge','apt-get remove','apt-get purge','autostart','apparmor']) assert.ok(sh.includes(needle),needle);
  const call=fs.readFileSync(path.join(__dirname,'call.html'),'utf8');
  assert.ok(!/orb|laptop|hold-star/.test(call),'no banned poses in call');
  const pet=fs.readFileSync(path.join(__dirname,'pet','pet.html'),'utf8');
  assert.ok(!/present-orb|seated-laptop|hold-star/.test(pet),'no banned poses in pet');
  const main=fs.readFileSync(path.join(__dirname,'main.js'),'utf8');
  assert.ok(main.includes('setPermissionRequestHandler'),'media allowlist');
  assert.ok(main.includes('uninstallValley'),'uninstaller wired');
  console.log('v1.4.3.2 tests PASS');
})().catch(e=>{console.error(e);process.exit(1);});
