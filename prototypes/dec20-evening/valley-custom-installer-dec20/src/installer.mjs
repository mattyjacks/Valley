// Valley Custom Installer 2026 AD - replaces the GRUB menu and the Debian
// installer menu with one Valley experience. Local prototype: pure planning
// and state logic, no disk is ever touched by this code.

export const VERSION = "Valley Linux 2026 AD v2.1";
export const TERMS_VERSION = "vb-terms-2026.2";

// ---- Boot: no GRUB menu, ever -------------------------------------------
// Firmware -> shim (Secure Boot) -> systemd-boot with timeout 0 (hidden)
// -> signed UKI (Unified Kernel Image: kernel+initrd+cmdline in one EFI
// binary) -> Plymouth Valley splash -> terms/login. The user sees Valley,
// never a text bootloader menu and never the word Debian.
export function bootConfig(identity, { otherOs = [] } = {}) {
  const title = `${VERSION} (${identity})`;
  return {
    loader: "systemd-boot",
    timeoutSeconds: 0, // menu hidden; hold Esc/Shift at power-on for recovery
    editor: false, // no kernel cmdline editing from the menu
    defaultEntry: "valley.conf",
    entries: [
      { file: "valley.conf", title, uki: "/EFI/Valley/valley.efi", kind: "valley" },
      { file: "valley-recovery.conf", title: `Valley Recovery (${identity})`, uki: "/EFI/Valley/valley-recovery.efi", kind: "recovery" },
      // Other OSes are preserved and honestly labeled, never deleted.
      ...otherOs.map((os) => ({ file: `${os.id}.conf`, title: os.title, efi: os.efi, kind: "other" })),
    ],
    efiBootEntry: { label: title, path: "\\EFI\\Valley\\shimx64.efi" },
    splash: "plymouth-valley-animated", // Valley morphs/bob, version pill
    grub: null, // GRUB is not installed; nothing to show, nothing to break
  };
}

// Exactly one Valley EFI entry; bare "debian" and stale Valley entries for
// this machine collapse into it. Other OS entries untouched. Dry-run first.
export function dedupeBootEntries(existing, identity) {
  const canonical = `${VERSION} (${identity})`;
  const keep = [], remove = [];
  let haveCanonical = false;
  for (const e of existing) {
    const label = e.label.trim();
    if (label === canonical && !haveCanonical) { keep.push(e); haveCanonical = true; }
    else if (/^debian$/i.test(label) || label.startsWith("Valley Linux") || label.startsWith("Valley Recovery")) remove.push(e);
    else keep.push(e); // Windows etc. never touched
  }
  return { keep, remove, create: haveCanonical ? null : { label: canonical }, dryRun: true };
}

// ---- Installer wizard screens (the Debian menu is gone) ------------------
// Order is a safety contract: terms before password, recorded-confirm before
// finish, erase confirmation is explicit and typed, nothing written before it.
export const SCREENS = [
  "welcome",        // Valley animated, version pill, language/accessibility, read-aloud
  "terms",          // full terms, accept/decline equal weight; decline = exit, nothing written
  "name",           // friendly name -> Valley-<Name>-<10-char hash>, hash shown, rename later
  "disk",           // pick target disk; system/running disk and unknown disks refused
  "plan",           // plain-language plan: erase vs alongside, shards, sizes; dry-run shown
  "erase-confirm",  // type the friendly name (or ERASE) to confirm; back always available
  "master-password",// only reachable after terms accepted
  "recorded-confirm", // write it down + re-enter to prove; no skip
  "recovery-code",  // Mac-style code shown once, type back two groups
  "people",         // optional subadmins/users/public on-off; swarm consent separate, default off
  "wifi",           // bundled firmware first (rtw8821c etc.), join now or skip; never blocks install
  "installing",     // progress with Valley dancing to the progress beat; journal, resumable
  "verify",         // hash-verify image, one boot entry assert, first-boot self-test queued
  "done",           // remove stick, restart into Valley; QR help + sealed card reminder
];

export function canAdvance(screen, state) {
  switch (screen) {
    case "terms": return state.termsAccepted === true;
    case "name": return /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/.test(state.friendlyName || "") && !/^debian$/i.test(state.friendlyName);
    case "disk": return !!state.targetDisk && state.targetDisk.isSystemDisk !== true && state.targetDisk.known === true;
    case "erase-confirm": return state.eraseTyped === state.friendlyName || state.eraseTyped === "ERASE";
    case "master-password": return state.termsAccepted === true && (state.passwordLength || 0) >= 12;
    case "recorded-confirm": return state.recordedMethod != null && state.reenteredMatches === true;
    case "recovery-code": return state.recoveryGroupsTypedBack === 2;
    case "people": return state.swarmConsent === true || state.swarmConsent === false; // explicit either way, default off
    default: return true;
  }
}

// Nothing is written to disk before erase-confirm passes. Ever.
export function writesAllowed(state) {
  return state.termsAccepted === true && canAdvance("erase-confirm", state) && canAdvance("disk", state);
}

// ---- Install plan (proven tools under a Valley face) ---------------------
// The wizard is custom; the engine is not hand-rolled partitioning. It drives
// sgdisk + cryptsetup (LUKS2) + mkfs + squashfs unpack + systemd-boot/UKI +
// efibootmgr, journaling every step so a power cut resumes or rolls back.
export function installPlan({ diskGb, identity, hash, dualBoot = false }) {
  if (diskGb < 32) return { ok: false, reason: "disk too small, 32 GB minimum" };
  const espGb = 1, recoveryGb = 4;
  const systemGb = Math.max(16, Math.round(diskGb * 0.25));
  const dataGb = diskGb - espGb - recoveryGb - systemGb;
  return {
    ok: true,
    identity,
    dualBoot,
    partitions: [
      { role: "esp", label: "VALLEYBOOT", fs: "fat32", gb: espGb, mount: "/boot/efi" },
      { role: "system", label: `V-${hash}-S`, fs: "ext4", gb: systemGb, luks: "LUKS2", slots: ["master", "subadmin", "user", "recovery"] },
      { role: "data", label: `V-${hash}`, fs: "ext4", gb: dataGb, luks: "LUKS2", shards: ["Master", "User", "Public-ephemeral", "Vault-master-only"] },
      { role: "recovery", label: "VALLEYREC", fs: "ext4", gb: recoveryGb, readOnly: true },
    ],
    steps: [
      "journal-start", "partition", "luks-format", "mkfs", "unpack-valley-image",
      "bundled-firmware", "identity-record", "uki-sign", "systemd-boot-install",
      "efi-entry-single", "dedupe-old-entries", "plymouth-splash",
      "big-valley-forever-icon", "animated-background-default",
      "hash-verify", "first-boot-selftest-queue", "journal-complete",
    ],
    engine: ["sgdisk", "cryptsetup", "mkfs.ext4", "unsquashfs", "ukify", "bootctl", "efibootmgr"],
    fallback: "Calamares advanced/recovery path kept hidden for support, never the default face",
  };
}

// Recovery menu (hold Esc/Shift): Valley words, big targets, no GRUB text.
export function recoveryMenu(identity, { otherOs = [] } = {}) {
  return [
    { id: "start", label: `Start Valley (${identity})` },
    { id: "recovery", label: "Valley Recovery - fix Wi-Fi, repair, restore" },
    { id: "firmware", label: "Computer firmware settings" },
    ...otherOs.map((os) => ({ id: os.id, label: `Start ${os.title}` })),
  ];
}
