# Parity matrix

States: pass, partial, blocked, platform-exception.

| Surface | Guest/User/Master | Talk/Text | Mode commands | Aurora | Karaoke | Mercenary | Update | Wake | Server | Wi-Fi | Advanced | Offline | A11y |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Phone shell | partial: local session, no Android lockscreen | pass | pass | pass | pass | pass | partial: verifier only | partial: consent gate | blocked | platform-exception | partial | partial | pass labels |
| Tablet shell | partial | pass | pass | pass | pass | pass | partial | platform-exception | blocked | platform-exception | partial | partial | pass |
| ValleyBook | partial | pass | pass | pass | pass | pass | partial | partial | blocked | partial | partial | partial | pass |
| ROGZ Ubuntu | partial: local shell + status page | pass | pass | pass | pass | pass | partial: desktop updater exists | partial: consent in desktop menu | blocked | blocked: physical | partial | partial | partial |
| Desktop Forever | partial | pass: new Simple shell | pass | pass | pass | pass | partial: existing desktop updater | partial: consent menu | blocked | n/a | partial | partial | pass |
| Chromebook PWA | partial: guest-first shell | pass | pass | pass | pass | pass | platform-exception | platform-exception | blocked | platform-exception | partial | partial | pass |
| GiveGigs web Simple | partial: guest/user web, no device master | pass: Talk/Text added | pass | partial: composition CSS | partial: existing captions | partial: copy in Valley shell | blocked: no APK hosting change | platform-exception | blocked until server scopes | platform-exception | pass existing Advanced | partial | partial |

Honest exceptions:
- PWA/tablet cannot replace Android lockscreen or HOME.
- Web demo is guest-first unless authenticated.
- Wake word remains phone/ROGZ/desktop only.
- Server parity is unproven until server scopes land.
- Hardware proof remains separate.
- Pose pack is waist-up; 48-pose Dec 20 pack is not in the opened trees.
