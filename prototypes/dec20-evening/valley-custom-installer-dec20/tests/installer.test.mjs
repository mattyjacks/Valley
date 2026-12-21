import assert from "node:assert";
import { bootConfig, dedupeBootEntries, SCREENS, canAdvance, writesAllowed, installPlan, recoveryMenu, VERSION } from "../src/installer.mjs";

let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const ID = "Valley-Pink-7K3Q9AX4M2";

t("no GRUB, hidden menu, one Valley entry", () => {
  const b = bootConfig(ID);
  assert.equal(b.grub, null);
  assert.equal(b.timeoutSeconds, 0);
  assert.equal(b.entries.filter((e) => e.kind === "valley").length, 1);
  assert.ok(b.entries[0].title.includes(ID) && b.entries[0].title.includes(VERSION));
  assert.ok(!JSON.stringify(b).toLowerCase().includes("debian"));
});
t("other OS preserved in boot + recovery", () => {
  const other = [{ id: "windows", title: "Windows", efi: "/EFI/Microsoft/bootmgfw.efi" }];
  assert.ok(bootConfig(ID, { otherOs: other }).entries.some((e) => e.title === "Windows"));
  assert.ok(recoveryMenu(ID, { otherOs: other }).some((e) => e.label === "Start Windows"));
});
t("dedupe collapses two debian entries, keeps Windows", () => {
  const d = dedupeBootEntries([
    { label: "debian" }, { label: "debian" },
    { label: "Windows Boot Manager" },
    { label: "Valley Linux 2026 AD v2.0 (Valley-Pink-7K3Q9AX4M2)" },
  ], ID);
  assert.equal(d.remove.length, 3);
  assert.equal(d.keep.length, 1);
  assert.ok(d.create.label.includes(ID));
  assert.equal(d.dryRun, true);
});
t("terms before password, decline blocks", () => {
  assert.ok(SCREENS.indexOf("terms") < SCREENS.indexOf("master-password"));
  assert.equal(canAdvance("master-password", { termsAccepted: false, passwordLength: 20 }), false);
  assert.equal(canAdvance("master-password", { termsAccepted: true, passwordLength: 20 }), true);
});
t("no writes before typed erase confirm", () => {
  const base = { termsAccepted: true, friendlyName: "Pink", targetDisk: { known: true, isSystemDisk: false } };
  assert.equal(writesAllowed({ ...base, eraseTyped: "" }), false);
  assert.equal(writesAllowed({ ...base, eraseTyped: "Pink" }), true);
  assert.equal(writesAllowed({ ...base, eraseTyped: "ERASE", targetDisk: { known: true, isSystemDisk: true } }), false);
});
t("name rules: Debian refused", () => {
  assert.equal(canAdvance("name", { friendlyName: "Debian" }), false);
  assert.equal(canAdvance("name", { friendlyName: "Pink" }), true);
});
t("recorded-confirm and recovery cannot skip", () => {
  assert.equal(canAdvance("recorded-confirm", {}), false);
  assert.equal(canAdvance("recorded-confirm", { recordedMethod: "card", reenteredMatches: true }), true);
  assert.equal(canAdvance("recovery-code", { recoveryGroupsTypedBack: 1 }), false);
  assert.equal(canAdvance("recovery-code", { recoveryGroupsTypedBack: 2 }), true);
});
t("plan: 128GB pink ASUS layout, labels fit, firmware step present", () => {
  const p = installPlan({ diskGb: 128, identity: ID, hash: "7K3Q9AX4M2" });
  assert.equal(p.ok, true);
  assert.equal(p.partitions.reduce((a, x) => a + x.gb, 0), 128);
  for (const part of p.partitions) assert.ok(part.label.length <= 16, part.label);
  assert.ok(p.steps.includes("bundled-firmware"));
  assert.ok(p.steps.includes("efi-entry-single"));
  assert.ok(p.engine.includes("cryptsetup") && !p.engine.includes("grub-install"));
});
t("plan refuses tiny disk", () => {
  assert.equal(installPlan({ diskGb: 16, identity: ID, hash: "7K3Q9AX4M2" }).ok, false);
});
t("swarm consent explicit, screens end done", () => {
  assert.equal(canAdvance("people", {}), false);
  assert.equal(canAdvance("people", { swarmConsent: false }), true);
  assert.equal(SCREENS[SCREENS.length - 1], "done");
  assert.ok(SCREENS.indexOf("erase-confirm") < SCREENS.indexOf("installing"));
});

console.log(`\n${n}/${n} tests pass`);
