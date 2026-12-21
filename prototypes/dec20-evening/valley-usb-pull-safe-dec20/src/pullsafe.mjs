// Valley USB pull-anytime-safe + swap 2026 AD. Pure logic prototype.
// Goal: yanking the stick at ANY moment loses nothing already confirmed,
// never corrupts the stick, and swapping sticks just works.

export const VERSION = "Valley Linux 2026 AD v2.1";

// ---- The layout that makes pulling safe ----------------------------------
// System partition is READ-ONLY squashfs: pulling mid-read cannot corrupt it.
// All session writes go to RAM (tmpfs overlay). The only writes to the stick
// are small, batched, journaled commits to the persistence area. There is no
// swap file, no browser cache, no logs on the stick.
export function stickLayout() {
  return {
    system: { fs: "squashfs", readOnly: true, slots: ["A", "B"] }, // A/B updates
    overlay: { fs: "tmpfs", where: "RAM" },
    persistence: { fs: "ext4-journal", mount: "sync,dirsync", writeCache: "off" },
    portableData: { fs: "exFAT", note: "single partition mounts iPhone/Android; files written temp-then-rename" },
    forbiddenOnStick: ["swapfile", "browser-cache", "logs", "thumbnails"],
  };
}

// ---- Commit protocol: pull during any step is safe -----------------------
// 1 write temp file  2 fsync file  3 rename (atomic)  4 fsync directory
// 5 append journal record with sha256  6 fsync journal.
// A pull before step 3 leaves the old version; after step 3 the new version
// is complete. A torn journal tail is detected by checksum and ignored.
export const COMMIT_STEPS = ["write-temp", "fsync-file", "rename", "fsync-dir", "journal-append", "fsync-journal"];

export function recoverAfterPull(journal) {
  // journal: [{seq, file, sha256, checksumOk}] possibly with a torn tail.
  const good = [];
  for (const rec of journal) {
    if (!rec.checksumOk) break; // torn tail: stop, everything before is truth
    good.push(rec);
  }
  return { committed: good, tornTailIgnored: journal.length - good.length, corrupt: false };
}

// Pull-safety verdict for every moment, honestly stated.
export function pullVerdict(state) {
  if (state.committing) return { safe: true, lose: "only the in-flight unconfirmed change", corrupt: false };
  if (state.unsavedInRam) return { safe: true, lose: "unsaved session work in RAM, warned on screen", corrupt: false };
  return { safe: true, lose: "nothing", corrupt: false };
}

// ---- Safe-to-pull signal ---------------------------------------------------
// Valley shows a green "Safe to pull" pill whenever no commit is in flight;
// amber "Saving... one second" only during the short batched commit window.
// The stick LED / on-screen pill is the contract, not a menu ritual.
export function pullSignal(state) {
  return state.committing
    ? { color: "amber", text: "Saving - one second", pullNow: "still safe, lose only this change" }
    : { color: "green", text: "Safe to pull", pullNow: "safe" };
}

// ---- Swap: pull one stick, plug another -----------------------------------
// Each stick carries its identity (Valley-<10-char hash>) and a signed
// manifest. On insert, Valley classifies before touching anything; user
// files are never read or overwritten; unknown sticks are offered as plain
// storage, never auto-formatted.
export function classifyInserted(stick) {
  if (stick.isSystemDisk) return { action: "refuse", reason: "system disk" };
  if (stick.fakeCapacity || stick.grade === "C-boot") return { action: "refuse-boot", reason: "unhealthy stick, portable files only" };
  if (stick.valleyManifest && stick.manifestHashOk) {
    return stick.version === VERSION
      ? { action: "mount-current", writes: 0 }
      : { action: "offer-update", from: stick.version, to: VERSION, needsMasterApprove: true };
  }
  if (stick.empty || stick.onlyOsLitter) return { action: "offer-provision", needsMasterApprove: true };
  return { action: "plain-storage", note: "unknown files preserved untouched, never auto-format" };
}

// Session survives a swap: state checkpointed to internal disk / RAM, so
// pulling the boot stick after boot keeps Valley running (system already in
// RAM overlay); reinserting any current Valley stick reattaches persistence
// by identity hash, not by drive letter or port.
export function reattach(session, stick) {
  if (!stick.valleyManifest) return { attached: false, sessionKept: true };
  return { attached: true, identity: stick.identity, sessionKept: true, resumedCommits: session.pendingCommits || 0 };
}

// Batched commit governor (from stick-quality packet): coalesce small
// writes, commit at idle/shutdown or every window, slower when health drops.
export function commitWindow(health) {
  return { green: 60, yellow: 300, red: 900, critical: Infinity }[health] ?? 60; // seconds; critical = read-only, migrate
}
