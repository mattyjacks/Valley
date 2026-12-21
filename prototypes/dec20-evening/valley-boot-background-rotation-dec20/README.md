# Valley boot background changes every boot (Dec 20, 2026)

Matt: liked the original boot aesthetics where the background changed each
time. Local batch only: nothing installed, no disk touched, nothing deployed.
10/10 tests pass. Batch queue appended.

![Next six boots](contact-sheet.jpg)

## How it works
- **A different animated background every boot**, drawn from the 30 bundled
  Valley animated backgrounds (Aurora Drift, Ocean Waves, Sakura Fall,
  Galaxy Spiral, Paper Lanterns, and 25 more).
- **Shuffle-bag rotation**: every background appears once before any repeats,
  so a full cycle is 30 boots with no repeats, and the same background never
  shows twice in a row, including across cycle boundaries.
- Each device gets its own order (seeded by its identity), so two ValleyBooks
  side by side do not march in lockstep.
- **One scene per boot**: first light, splash, terms, Guest, unlocking, and
  desktop all share that boot's background, so the boot stays one continuous
  scene; the desktop inherits it for the day. Next power-on, a new one.
- First setup still opens on the Valley Forever logo + Casual/Business choice
  (Midnight Solid behind it); rotation starts from the first real boot.
- Casual Valley gets full color; Business Valley gets the same rotation with
  a calmer palette treatment. Valley, version pill, and 10-char identity are
  unchanged on every background; spelling and contrast rules hold.
- User controls: pin a favorite (rotation off), calm-only pool, or pick any
  background manually for today without breaking tomorrow's rotation.
- Boot counter and seed live in the system shard, so Guest wipe never resets
  the sequence and Guest and signed-in boots both advance it exactly once.
- Fully offline, bundled, zero quota. Reduced-motion shows a static frame of
  that boot's background; Tier0/4GB pink ASUS uses the static PNG and the
  10 FPS governor. Boot never waits for the background.

## Files
- `src/rotation.mjs` - 30-background catalog, shuffle-bag engine, policy
- `tests/rotation.test.mjs` - 10/10 pass
- `contact-sheet.jpg` - the next six boots for a sample device

## Gates
Matt batch go; wire into boot-aesthetics stages + animated-backgrounds v2
renderers; pink ASUS real-boot proof across several power cycles (charger in);
contrast check of version pill/identity on all 30 backgrounds.
