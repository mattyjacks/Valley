# Valley Dec 21 local patch batch — bounded execution plan

Status: ignited after inspect. No deploy, push, publish, spend, production keys, or secrets.

## Inspected trees

| Tree | Path | Git | Notes |
| --- | --- | --- | --- |
| Valley | `C:\GitHub5\Valley` | `main` = `origin/main` at `04ff27c` | Desktop Electron, pet, PWA prototype, 8 pass poses, actual hex logo at `desktop/icon.png` |
| GiveGigs | `C:\GitHub5\GiveGigs` | `main` behind `origin/main` by 3 | Local Simple Mode web. Origin has Valley agent 1.2.0 / ROG desktop manifest. Not pulled. |
| Dec 21 packets | named packets | missing | Searched Valley, GiveGigs, C:\AI, Downloads, Desktop, Documents, agent stores. Proceed from mission text. |
| Android APK source | none in allowlisted repos | blocked | No Gradle/Kotlin/APK tree. Shared update verifier still built. |
| C:\AI | not allowlisted | read-only reference | Wake-word and waist poses exist there. Not modified. |

## Canonical map

- Shared core lives in `Valley/shared-core` and is copied hash-identical to `GiveGigs/v7/public/valley-core`.
- Desktop Forever: `Valley/desktop`.
- Web Simple: `GiveGigs/v7/src/components/simple-mode`.
- PWA prototype: `Valley/index.html`, `Valley/sw.js`, `Valley/optimized`.
- Phone/tablet/ValleyBook/ROGZ shells: new local HTML shells over the shared core. Native Android lockscreen/HOME remains a platform exception.
- Pose pack: repo has 8 pass poses, waist-up. Dec 20 24+24 pack is not in the opened trees.

## Merge conflicts

None in working trees. GiveGigs local `main` is 3 commits behind origin (`a8257115`, `75ad5395`, `2a4bda40`). Default: do not pull; record lag.

## Recorded safest defaults

1. Retail/demo posture for this batch: PIN unlock forced; no-passcode owner mode off; private modes off.
2. Guest idle relock: 5 minutes. Background relock: 60 seconds.
3. Music default off. Beat features require explicit Music on or supplied audio.
4. Camera never requested.
5. Wake word off until explicit consent.
6. Update signing fail-closed when release public key is absent.
7. Mercenary credits are not cash; no escrow; no real enlistment.
8. GiveGigs origin lag left unmerged.
9. Missing 48-pose pack: use available waist-up pass poses and label the gap.
10. Missing Android source: implement shared signed-manifest verifier + deny tests; mark APK install path blocked.

## Graph

A inspect → B map → C conflicts → D freeze core → E roles → F guest → G user → H master → I mode commands → J body language → K beat → L aurora → M karaoke → N 120 animations → O Mercenary → P APK update logic → Q pet drag → R Hey Valley → S parity → T gates → U local artifacts → V evidence → W stop before deploy.
