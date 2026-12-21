# One default private shard, created at setup (2026 AD)
Matt Dec 20 2026: "One default shard private create."

Local batch only: nothing installed, no disk touched. 10/10 tests pass.

## Rule
Setup creates **exactly one private shard by default: Master -
Private** (`Valley-<Name>-<10-char hash>-Master`, LUKS2, Master
password + recovery code slots, vault as a locked area inside it,
Master password only). Nobody invents subadmins/users on day one.
Guest/Public is an ephemeral overlay, not a private shard, and is
the startup default (see guest-default packet): the private shard
stays locked while Guest runs, Sign in opens it.

## Sizes (128GB pink ASUS example)
System 24GB, Master private 80GB, Guest overlay cap 5GB, free pool
19GB reserved so people can be added later with no reformat.
64GB floor: system 16, private 33, guest 5, pool 10. Master can
resize guest cap/pool in Settings; Master shard never shrinks
silently.

## Adding people later
Settings > People > Add person (Master approves): carves a new
private shard from the free pool, own password + recorded-confirm +
recovery code, slots own+Master+recovery (Subadmin slot absent, per
user-shards packet). Oversize request refused with plain reason,
never squeezes Master shard. Removing a person: export offer, then
kill slots / crypto-erase.

## Setup order
Choose casual/business Valley -> terms (decline = nothing written)
-> name ValleyBook (10-char hash) -> disk + typed erase confirm ->
Master password -> recorded-confirm with 10-second timer -> Mac-style
recovery code recorded-confirm -> **create the one private shard**
-> Guest default startup on/off -> done. Swarm separate consent,
default off, never bundled.

Gates: Matt batch go; installer wiring with keys/user-shards/terms/
recovery/guest-default packets; pink ASUS dogfood create-one-shard,
guest boot locked-private proof, add-person-later drill.
No install/deploy.
