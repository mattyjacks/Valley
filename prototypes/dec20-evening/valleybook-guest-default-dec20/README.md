# Guest default startup, sign in as user (2026 AD)
Matt Dec 20 2026: "Guest default startup sign user."

Local batch only: nothing installed. 12/12 tests pass.

## What happens
Power on -> terms -> **Guest session by default, no password**, big
persistent label "PUBLIC - Guest", banner "PUBLIC - Guest session -
wipes on logout", and a big **Sign in** button always visible.
Valley works right away: offline local Valley, capped GPU inference,
web/documents, labeled PUBLIC Wi-Fi editing (session-only profiles),
optional GiveGigs sign-in by QR/email code (never a password saved,
idle 10-minute sign-out). Guest caps hard: no vault, no private
shards, no saved networks/passwords, no installs, no swarm earning,
downloads quarantined, wipe on logout/nightly/idle.

## Sign in
Tap Sign in -> Master / Subadmins / Users (password, opens that
person's private shard; guest overlay offers import of downloads,
then wipes) or GiveGigs QR/email code (stays guest, verified quota,
banner shows signed-in masked). Terms: guest accepts full terms
every session, nothing stored; signed-in users summary-continue when
version unchanged.

## Master controls
Startup mode choice: Guest (default) / Login screen / Last user.
Disable Guest entirely, guest Wi-Fi-edit toggle, guest GPU cap
toggle. Private machines should pick Login; Guest default is for
lending, family, classrooms, shop counters. This supersedes the
earlier login-order-first presentation: order inside Sign in stays
Master, Subadmins, Users, Public.

Gates: Matt batch go; installer/session wiring with keys, terms,
user-shards, public-signin-wifi, one-default-shard packets; pink
ASUS dogfood guest boot, sign-in switch, wipe-leaves-nothing.
No install/deploy.
