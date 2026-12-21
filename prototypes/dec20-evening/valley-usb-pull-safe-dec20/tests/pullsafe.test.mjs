import assert from "node:assert";
import { stickLayout, COMMIT_STEPS, recoverAfterPull, pullVerdict, pullSignal, classifyInserted, reattach, commitWindow, VERSION } from "../src/pullsafe.mjs";

let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok", name); };

t("system read-only, writes to RAM, no swap/cache on stick", () => {
  const l = stickLayout();
  assert.equal(l.system.readOnly, true);
  assert.equal(l.overlay.where, "RAM");
  assert.ok(l.forbiddenOnStick.includes("swapfile"));
  assert.equal(l.persistence.writeCache, "off");
});
t("commit protocol is atomic rename + fsync + journal", () => {
  assert.deepEqual(COMMIT_STEPS, ["write-temp", "fsync-file", "rename", "fsync-dir", "journal-append", "fsync-journal"]);
});
t("torn journal tail ignored, never corrupt", () => {
  const r = recoverAfterPull([
    { seq: 1, checksumOk: true }, { seq: 2, checksumOk: true }, { seq: 3, checksumOk: false },
  ]);
  assert.equal(r.committed.length, 2);
  assert.equal(r.tornTailIgnored, 1);
  assert.equal(r.corrupt, false);
});
t("pull safe in every state, loss bounded and honest", () => {
  for (const s of [{}, { committing: true }, { unsavedInRam: true }]) {
    const v = pullVerdict(s);
    assert.equal(v.safe, true); assert.equal(v.corrupt, false);
  }
  assert.equal(pullVerdict({}).lose, "nothing");
});
t("green safe-to-pull pill except brief amber commit", () => {
  assert.equal(pullSignal({}).color, "green");
  assert.equal(pullSignal({ committing: true }).color, "amber");
});
t("swap classify: current mounts zero writes, outdated offers update", () => {
  assert.equal(classifyInserted({ valleyManifest: true, manifestHashOk: true, version: VERSION }).writes, 0);
  const up = classifyInserted({ valleyManifest: true, manifestHashOk: true, version: "old" });
  assert.equal(up.action, "offer-update"); assert.equal(up.needsMasterApprove, true);
});
t("unknown stick = plain storage, never auto-format; system refused", () => {
  assert.equal(classifyInserted({ empty: false }).action, "plain-storage");
  assert.equal(classifyInserted({ isSystemDisk: true }).action, "refuse");
  assert.equal(classifyInserted({ empty: true }).action, "offer-provision");
});
t("session survives swap, reattach by identity", () => {
  const r = reattach({ pendingCommits: 2 }, { valleyManifest: true, identity: "Valley-Pink-7K3Q9AX4M2" });
  assert.equal(r.sessionKept, true); assert.equal(r.resumedCommits, 2);
  assert.equal(reattach({}, {}).sessionKept, true);
});
t("health governor lengthens commit window, critical read-only", () => {
  assert.ok(commitWindow("yellow") > commitWindow("green"));
  assert.equal(commitWindow("critical"), Infinity);
});

console.log(`\n${n}/${n} tests pass`);
