import assert from "node:assert";
import { EDITIONS, onPull, provisionSteps, stickStateAfterPull, MATT_STICKS } from "../src/valleystick.mjs";

let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok", name); };

t("portable: single exFAT, phones mount, no autorun promise", () => {
  assert.equal(EDITIONS.portable.partitions, 1);
  assert.ok(EDITIONS.portable.mountsOn.includes("iphone-files"));
  assert.equal(EDITIONS.portable.autorun, false);
});
t("pull portable locks vault, app keeps running, no corruption", () => {
  const r = onPull("portable");
  assert.equal(r.corrupt, false);
  assert.ok(r.vault.includes("locks"));
  assert.ok(r.app.includes("keeps running"));
});
t("pull boot keeps session in RAM, reinsert reattaches", () => {
  const r = onPull("boot", { committing: true });
  assert.equal(r.corrupt, false);
  assert.ok(r.lose.includes("unconfirmed"));
  assert.ok(r.reinsert.includes("identity"));
});
t("provision manifest last, incomplete stick re-provisions", () => {
  const s = provisionSteps();
  assert.ok(s.indexOf("manifest-last") > s.indexOf("hash-verify"));
  assert.equal(stickStateAfterPull({ complete: false, hashOk: false }).state, "incomplete");
  assert.equal(stickStateAfterPull({ complete: true, hashOk: true }).state, "complete");
  assert.equal(stickStateAfterPull(null).state, "blank-or-unknown");
});
t("Matt sticks graded, Silver Dual never boot/only-copy", () => {
  assert.equal(MATT_STICKS.length, 3);
  assert.ok(MATT_STICKS.find((s) => s.name === "Silver Dual").pullSafe.includes("never"));
});

console.log(`\n${n}/${n} tests pass`);
