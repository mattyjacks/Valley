# Valley boot - maximum aesthetics (Dec 20, 2026)

Local batch only: nothing installed, no disk touched, nothing deployed. 15/15 tests pass.
Frames: `frames/` (7 at 1366x768 pink ASUS native) - contact sheet `contact-sheet.jpg` - animated sequence `boot-animated.html` - spec `src/boot.mjs`.

## The boot, as a film in one continuous scene
One background, one Valley, zero flicker cuts, zero text menus. Power button to desktop feels like one shot:

0. **Valley Forever logo, first setup choice** - actual pink/blue neon hexagon Valley Forever logo, VALLEY FOREVER wordmark (no 'signed Valley from GiveGigs' tagline on the initial start screen, Matt Dec 20 2026), version pill, then Casual Valley (friendly, dances) vs Business Valley (professional, hovers) cards. First setup only; later boots go straight to first light with the chosen outfit.
1. **First light** (0.6s) - near-black Midnight Commander scene, Valley's red-eye glow blooms center screen, VALLEY wordmark, version pill. Firmware/shim/systemd-boot invisible underneath; GRUB not installed, no Debian menu, exactly one boot entry.
2. **Splash** - Valley waves in (morph crossfade, 2s beat bob, red under-glow), "Good to see you.", identity `Valley-Pink-7K3Q9AX4M2`, hairline red progress mapped to real milestones, never fake percent.
3. **Terms** - glass card rises, Valley calm-read still, Accept/Dismiss equal weight, decline instant and changes nothing.
4. **Guest default** - PUBLIC - Guest pill, "You are in Guest mode / wipes on logout / private shard stays locked", big red Sign in (Master/Subadmins/Users). No password to start.
5. **Unlocking** - Valley celebrates/dances to the beat while the private shard opens, beat dots, green "Safe to pull" pill.
6. **Desktop** - same scene settles into the animated desktop background, Valley already there waist-up behind the container, big Valley Forever icon, top bar with version + PUBLIC - Guest + Wi-Fi + clock, "Offline - Valley local" pill when no Wi-Fi.

## Aesthetic system
- Palette: midnight blue `#040915/#0c1936`, pure white text, Valley red `#c8102e`, gold accents business outfit. Glass cards, 28px radius, hairline borders.
- Motion: 450ms crossfades `cubic-bezier(.22,1,.36,1)`, different animation + different approved pose every stage, outfit choice (casual dances / business legless hover) from screen one and preserved through boot.
- Typography: one family, huge greeting, small honest status lines, version pill every stage, identity hash shown.
- **Boot never waits for animation**: choreography overlays real progress; when the system is ready it cuts gracefully to desktop. Pure animation budget under 5s.
- Safety/accessibility: reduced-motion = static frame, flash cap 3/s, contrast 4.5:1+, large text, screen-reader stage announcements.
- Performance: FPS governor pink ASUS 4GB = 10 FPS, golden 8GB = 30, plugged/high = 60; static PNG is the Tier0 floor. Presentation only, zero quota, works fully offline.

## Gates
Matt batch go; Plymouth/systemd-boot/UKI wiring in installer image; pink ASUS photo/video proof of real boot (charger in, broken battery); golden-board matrix; outfit both-ways FPS check.
