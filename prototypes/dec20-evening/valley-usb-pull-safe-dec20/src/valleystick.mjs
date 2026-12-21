// Valley Stick specifically: pull-anytime-safe for both editions.
// Portable (single exFAT, runs on Windows/macOS/Linux, iPhone/Android vault)
// and Boot (Valley Linux, Esc boot menu). Pulling is a feature, not a fault:
// it locks the vault, ends the session cleanly, and loses nothing confirmed.

export const EDITIONS = {
  portable: {
    fs: "exFAT", partitions: 1, mountsOn: ["windows", "macos", "linux", "iphone-files", "android-otg"],
    startFile: "START-VALLEY.html", autorun: false, // no safe autorun anywhere; one double-click
  },
  boot: {
    system: "squashfs-readonly-AB", overlay: "RAM", persistence: "journaled-batched-commits",
    bootKey: "Esc boot menu on Chromebook, UEFI USB on PC",
  },
};

// What pulling does, per edition. All of it is safe; some of it is protective.
export function onPull(edition, state = {}) {
  if (edition === "portable") {
    return {
      corrupt: false,
      vault: "locks immediately - stick is the physical key, pull = lock",
      app: "installed Valley keeps running; sensitive vault stays locked until stick returns",
      lose: state.committing ? "only the in-flight unconfirmed change" : "nothing confirmed",
      phone: "iPhone/Android: vault locks, installed app/PWA keeps working",
    };
  }
  return {
    corrupt: false,
    system: "read-only squashfs, cannot corrupt; session already in RAM keeps running",
    lose: state.committing ? "only the in-flight unconfirmed change" : "nothing confirmed",
    reinsert: "reattaches persistence by Valley identity hash, pending commits resume",
  };
}

// Valley Stick files are written temp-then-rename with hash manifest last,
// so a pull mid-provision/update leaves either the old complete stick or a
// detectably incomplete one that re-provisions - never a silently broken one.
export function provisionSteps() {
  return ["write-temp-files", "fsync", "rename-into-place", "hash-verify", "manifest-last", "fsync-dir", "safe-to-pull-pill"];
}

export function stickStateAfterPull(manifest) {
  if (!manifest) return { state: "blank-or-unknown", action: "offer-provision-or-plain-storage" };
  if (!manifest.complete || !manifest.hashOk) return { state: "incomplete", action: "re-provision, user files preserved" };
  return { state: "complete", action: "mount, zero writes if current" };
}

// The actual sticks Matt owns, graded honestly (Dec 20, 2026).
export const MATT_STICKS = [
  { name: "Valley Blue 1", grade: "boot-installer", pullSafe: "read-only live system; payload copy pending on matt-pc, Matt formats himself" },
  { name: "Dagger", grade: "B-pending-boot-test", pullSafe: "boot + firmware payload; api-keys folder preserved untouched, move to vault advised" },
  { name: "Silver Dual", grade: "C-portable-only", pullSafe: "portable only, never daily boot, never the only copy of anything" },
];
