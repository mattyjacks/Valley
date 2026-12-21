# Valley USB swap / pull-anytime-safe 2026 AD (Dec 20, Matt)

Pull the stick whenever. Swap sticks whenever. Nothing confirmed is lost,
the stick never corrupts, no eject ritual. Local batch only, nothing
installed or formatted. 9/9 tests pass. Builds on the stick-quality and
empty-approved-stick auto-update packets.

## Why pulling is safe at any moment

- **System is read-only** squashfs (A/B slots). Pulling mid-read cannot
  corrupt a read-only filesystem. Updates write the idle slot, verify hash,
  then flip one pointer; a pull mid-update leaves the old slot booting.
- **Session writes go to RAM** (tmpfs overlay). No swap file, no browser
  cache, no logs or thumbnails on the stick, ever. That is also the
  one-year-plus stick-life write budget.
- **The only stick writes are batched commits** to persistence, mounted
  sync with drive write-cache off, using an atomic protocol: write temp,
  fsync file, rename (atomic), fsync directory, append checksummed journal
  record, fsync journal. Pull before the rename: old version intact. Pull
  after: new version complete. A torn journal tail fails its checksum and
  is ignored on next insert; everything before it is truth.
- **Portable files** (exFAT, mounts on iPhone/Android) use the same
  temp-then-rename rule, so a pull never leaves a half-written file under
  its real name.

Honest bound, stated on screen: pulling during the brief commit window can
lose that one unconfirmed change, and unsaved work living only in RAM is
lost if the stick was its only home. Confirmed/saved work is never lost,
and corruption is not on the table.

## The signal, not a ritual

Valley shows a green **"Safe to pull"** pill essentially always. Only
during the short batched commit (idle/shutdown, or every 60s green health,
5 min yellow, 15 min red, read-only critical per the health governor) does
it turn amber: "Saving - one second" - and even then pulling is safe, it
just drops that change. No menus, no eject ceremony.

## Swap: pull one, plug another

- Booted from a stick, Valley keeps running after you pull it: the system
  is already in RAM. Reinserting any current Valley stick reattaches
  persistence by its identity (`Valley-<Name>-<10-char hash>`), not by
  port or drive letter, and pending commits resume.
- On insert, Valley classifies before touching anything: current Valley
  stick mounts with zero writes; outdated offers an update (Master
  approves); empty approved stick offers provisioning; unknown stick with
  files is plain storage, files preserved untouched, never auto-formatted;
  system disks refused; fake-capacity/Grade C sticks refused for boot,
  portable files only.
- Two sticks at once is fine: identities keep them unmistakable, commits go
  to the stick that owns the session.

## Code

`src/pullsafe.mjs` layout, commit protocol, torn-journal recovery,
pull verdict/signal, insert classification, session reattach, health
commit windows. `tests/pullsafe.test.mjs` 9/9.

Gates: Matt batch go; bake into installer image + stick payload; pink ASUS
dogfood pull-during-commit, pull-after-boot, swap Blue/Dagger, torn-journal
drill with photo/screen proof; exFAT temp-rename check on iPhone/Android;
health-governor windows tuned on real sticks. Matt formats sticks himself;
Valley never formats without his explicit act.

## Especially the Valley Stick (Matt, Dec 20, 2026 about 8:00 p.m. ET)

Pull-anytime safety is a headline Valley Stick feature, both editions:

- **Portable** (single exFAT, Windows/macOS/Linux + iPhone Files/Android
  OTG, one double-click START-VALLEY, no autorun promised anywhere):
  pulling the stick **locks the vault immediately** - the stick is the
  physical key, so pull equals lock. Installed Valley keeps running;
  sensitive vault material stays locked until the stick returns. On
  iPhone/Android the same: vault locks, app/PWA keeps working.
- **Boot** (Valley Linux via Esc/UEFI menu): read-only system, session in
  RAM, pull keeps Valley running, reinsert reattaches by identity hash.
- **Provision/update** writes temp files, fsyncs, renames into place,
  hash-verifies, writes the manifest **last**. A pull mid-provision leaves
  either the old complete stick or a detectably incomplete one that
  re-provisions with user files preserved - never a silently broken stick.
- Matt's actual sticks: Valley Blue 1 (installer, payload copy pending,
  Matt formats himself), Dagger (Grade B pending boot test, api-keys folder
  preserved untouched), Silver Dual (Grade C portable-only, never daily
  boot, never the only copy).

`src/valleystick.mjs` + `tests/valleystick.test.mjs` 5/5 (packet total 14/14).
