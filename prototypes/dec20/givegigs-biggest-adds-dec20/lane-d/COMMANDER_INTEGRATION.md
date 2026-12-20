# Valley Commander / Valley Forever integration

Adapter: `scam_shield/commander.py` (`check_inbound`, `check_outbound`), pure
local function today; swap body for `POST /api/v1/scam-shield/scan` when deployed.
Same contract in Commander (web), Valley Forever (local, offline-capable - the
regex pack ships with the app, updates via signed rules bundle), and Simple Mode.

## Inbound (gig/message/payment note arrives)
- allow: show normally.
- warn: smart chip "Check this first" + tip; Valley voice line only if user
  opens the chip (do not nag).
- flag: banner + chip "Possible scam - review queued"; Valley says the top tip
  once in voice chat; content still readable (no false-positive lockout).
- quarantine: held, placeholder "Held for safety review" + appeal button;
  Valley explains plainly what pattern matched and what to do instead.

## Outbound (user is about to send)
- Protects the user being coached by a scammer: warn = confirm dialog with tip;
  flag/quarantine = send blocked with explanation + "report the person who asked
  for this" action. Example: user pasting a gift-card code or OTP gets stopped
  before it leaves.
- Valley phrasing: warm, specific, never shaming ("Hold on - real employers
  never ask for gift-card codes. Want me to report this thread?").

## Surfaces checklist for the batch build
1. Gig create/edit (scan title+description+payment note before publish).
2. Message send + receive (both directions, above).
3. Application/cover letter (malware links, off-platform funnels).
4. Profile text (contact funnels, too-good claims).
5. Commander smart chips + voice; Forever local pack + rules-bundle update.
6. Admin review queue + appeal + feedback loop (see API_SPEC.md).

## Non-goals
No escrow, no holding funds, no auto-ban, no reading private content beyond the
surface being sent/posted, no external data sharing.
