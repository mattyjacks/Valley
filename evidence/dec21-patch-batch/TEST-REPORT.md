# Test report

## Commands

```
cd C:\GitHub5\Valley
node --test shared-core/tests/*.test.mjs
node desktop/pet/test_pet.js
node C:\GitHub5\GiveGigs\v7\scripts\tests\valley-core-parity.test.cjs
```

## Counts

- Shared core: 27 tests, 27 pass, 0 fail
- Pet unit: PET TESTS PASS
- GiveGigs hash parity + Talk/Text: passed
- GiveGigs `simple-mode-front-door.test.cjs`: not run; `typescript` / Next are not installed in `GiveGigs/v7/node_modules`

## Pixel checks

- Phone casual 390x844: valleyBottom 844, gap 0, pass
- Phone business 390x844: centerY 410.8 vs 422, bottom 551 < 844, pass
- Tablet casual 768x1024: valleyBottom 1024, gap 0, pass
- ValleyBook 1280x800: valleyBottom 800, gap 0, pass
- Desktop 1440x900: valleyBottom 900, gap 0, pass

## Not run

- Physical ROGZ Wayland drag
- Physical Hey Valley false-accept on device
- Android PackageInstaller consent path
- A03 thermal/battery
