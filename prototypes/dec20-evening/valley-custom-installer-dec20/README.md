# Valley Custom Installer 2026 AD (Dec 20, Matt)

Matt: "I would like a custom installer instead of a grub menu and instead of
the Debian menu." Done as design + tested prototype, local batch only:
nothing installed, no disk touched, nothing deployed. 10/10 tests pass.

## What the person sees (no GRUB, no Debian, anywhere)

Power on -> Valley splash (animated Valley, version pill
"Valley Linux 2026 AD v2.1") -> terms -> login (Master / Subadmins / Users /
Public). That is the whole boot. There is no text bootloader menu to get
lost in, and no duplicate "debian" entries like Matt hit on the pink ASUS.

Honest mechanics: a bootloader still exists, it is just invisible.
Firmware -> shim (Secure Boot) -> systemd-boot with `timeout 0` (menu
hidden, cmdline editor off) -> signed UKI (Unified Kernel Image: kernel +
initrd + cmdline in one EFI binary) -> Plymouth Valley splash. GRUB is not
installed at all. Hold Esc/Shift at power-on for the Valley Recovery menu:
Start Valley / Valley Recovery (fix Wi-Fi, repair, restore) / firmware
settings / Start Windows if dual-boot. Big targets, Valley words only.
Other OSes are preserved and honestly labeled, never deleted. Exactly one
Valley EFI entry, `Valley Linux 2026 AD v2.1 (Valley-Pink-7K3Q9AX4M2)`;
installer and every update assert-and-repair that, collapsing bare "debian"
and stale Valley entries (dry-run + Master confirm first). Example configs
in `boot/`.

## The installer (replaces the Debian installer menu)

Boot the Valley Stick -> straight into the Valley Installer, full screen,
animated Valley background, big Valley Forever icon, version pill constant.
Screens, in safety order (`src/installer.mjs` SCREENS):

1. Welcome - language/accessibility first, large text, Valley read-aloud.
2. Terms (vb-terms-2026.2) - accept/decline equal weight; decline exits,
   nothing written. Terms come before any password, always.
3. Name your ValleyBook - friendly name, identity `Valley-<Name>-<10-char
   hash>` shown; rename anytime later, hash never changes; "Debian" refused.
4. Pick disk - plain cards with size/model; the running/system disk and
   unknown disks are refused, never guessed.
5. Plan - plain language: erase or alongside, shards and sizes, dry-run.
6. Erase confirm - type the friendly name (or ERASE). Nothing is written
   to disk before this passes. Back is always available.
7. Master password - only reachable after terms accepted.
8. Recorded-confirm - write it down, pick how, re-enter to prove. No skip.
9. Recovery code - Mac-style, shown once, type back two groups.
10. People - optional subadmins/users, Public on/off; swarm consent is a
    separate explicit choice, default off, never bundled with terms.
11. Wi-Fi - bundled firmware installs first (rtw8821c and the golden-board
    matrix), so Wi-Fi works during install; joining is optional, never a
    blocker, and Public-shard Wi-Fi rules apply after install.
12. Installing - progress bar with Valley dancing to the progress beat,
    every step journaled; power cut resumes or rolls back, never half-done
    silently. Charger warning on broken-battery machines.
13. Verify - image hash-verify, one-boot-entry assert, first-boot self-test
    (Wi-Fi, audio, camera, swarm off) queued.
14. Done - remove stick, restart into Valley; QR help and sealed-card
    reminder; animated background default + big icon already in place.

## Engine: custom face, proven tools

The wizard is Valley's; the disk work is not hand-rolled. The engine drives
sgdisk + cryptsetup LUKS2 (Master/Subadmin/User/Public/Recovery slots per
the keys packet) + mkfs + squashfs image unpack + ukify (signed UKI) +
bootctl + efibootmgr, journaling each step. Layout on 128 GB: 1 GB ESP
`VALLEYBOOT`, system `V-<HASH>-S`, data `V-<HASH>` with Master/User/
Public-ephemeral/Vault shards, 4 GB read-only recovery. Minimum disk
32 GB. Calamares stays as a hidden advanced/recovery path for support,
never the default face. Debian is credited in About/legal only
("based on Debian", ID_LIKE=debian), never as the product name.

## Code

`src/installer.mjs` boot config, dedupe, screen state machine, write gate,
install plan, recovery menu. `tests/installer.test.mjs` 10/10: no GRUB,
hidden menu, one entry, two-debian dedupe keeps Windows, terms before
password, no writes before typed erase confirm, recorded/recovery no-skip,
128 GB layout labels fit, tiny disk refused.

Gates: Matt batch go; build installer image (live squashfs + cage wizard +
engine) and UKI/shim signing custody; pink ASUS dogfood install from stick
with photo proof of splash/no-menu/one entry (Matt formats/installs or
explicitly approves; charger in, broken battery); golden-board matrix
(MAGOLOR/BOTEN/T480/MBA2017) boot + firmware; dual-boot Windows preservation
test; power-cut resume test; counsel terms final text.
