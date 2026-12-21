import assert from 'node:assert';
import { confirmState, RULES, RECORD_TIMER_SEC } from '../src/timer.mjs';
let n=0; const ok=(c,m)=>{assert.ok(c,m);n++;};
ok(RECORD_TIMER_SEC===10,'10 seconds');
ok(!confirmState({elapsedSec:0}).enabled,'locked at 0s');
ok(confirmState({elapsedSec:4}).remainingSec===6,'counts down');
ok(confirmState({elapsedSec:4}).label.includes('6s'),'label shows seconds');
ok(!confirmState({elapsedSec:10}).enabled,'method still required');
ok(!confirmState({elapsedSec:30,method:'card'}).enabled,'re-entry still required, no deadline at 30s');
ok(confirmState({elapsedSec:10,method:'card',reenteredMatches:true}).enabled,'unlocks at 10s with proof');
ok(confirmState({elapsedSec:600,method:'manager',reenteredMatches:true}).enabled,'stays unlocked, never expires');
ok(!RULES.skip && !RULES.deadline && !RULES.readAloudPassword,'no skip/deadline/read-aloud');
console.log(`${n}/${n} pass`);
import { pageConfirmState, SETUP_PAGES } from '../src/timer.mjs';
let m=0; const ok2=(c,msg)=>{assert.ok(c,msg);m++;};
for (const p of SETUP_PAGES) {
  ok2(!pageConfirmState({page:p,elapsedSec:0}).enabled, p+' locked 0s');
  ok2(pageConfirmState({page:p,elapsedSec:2}).enabled, p+' unlocked 2s');
  ok2(pageConfirmState({page:p,elapsedSec:0}).declineEnabled, p+' decline instant');
}
ok2(!pageConfirmState({page:'master-password-recorded',elapsedSec:2}).enabled,'master recorded still 10s');
ok2(pageConfirmState({page:'master-password-recorded',elapsedSec:10}).enabled,'master recorded unlocks 10s');
ok2(pageConfirmState({page:'terms',elapsedSec:99}).enabled,'no expiry');
console.log(`setup-pages ${m}/${m} pass`);
