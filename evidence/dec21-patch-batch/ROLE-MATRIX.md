# Role matrix — deny-by-default

Retail default for this batch: PIN unlock forced, no-passcode owner mode off, private modes off.

| Action | Guest | User | Master (authenticated) |
| --- | --- | --- | --- |
| Talk / Text | allow | allow | allow |
| Session casual/business | allow | allow | allow |
| Browse Mercenary Unit | allow | allow | allow |
| Log in | allow | allow | allow |
| Update check / notice | allow | allow | allow |
| Own quota / data / settings | deny | allow | allow |
| Advanced | deny | allow | allow |
| Enlist after exact terms | deny | allow, server still required | allow, server still required |
| Mode persist | deny | allow | allow |
| Update download / request | deny | allow | allow |
| Owner identity / owner data / Advanced owner data | deny | deny | allow |
| Wi-Fi / Android Settings / Home chooser | deny | deny | allow |
| Server mode / wake settings / admin | deny | deny | allow |
| PIN and unlock changes | deny | deny | allow |
| Private modes | deny | deny | deny on retail |
| Update install / rollback / device management | deny | deny | allow |
| Payment | deny | deny | deny |
| Camera auto-on | deny | deny | deny |
| Mic auto-on | deny | deny | deny |

Evidence: `node --test shared-core/tests/roles.test.mjs` passed, including denied actions.
