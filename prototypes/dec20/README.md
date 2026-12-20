# Valley Dec 20, 2026 prototype packets

Matt approved publishing these Dec 20, 2026 prototype packets to the Valley repo on Dec 20, 2026.

Included:
- `valley-linux-v2-dec20/` - Valley Linux v2 boot, kiosk, hardware, persistence/security lanes.
- `valleybook-swarm-dec20/` - ValleyBook/Chromebook swarm opt-in compute, including Ubuntu agent.
- `valleybook-swarm-scheduler-dec20/` - swarm offload scheduler and fallback routing.
- `windows-swarm-dec20/` - Windows swarm agent prototype.
- `valley-swarm-mac-dec20/` - Mac swarm agent prototype.
- `valley-chromebook-dec20/` - refurbished Chromebook / ValleyBook research and pricing gates.
- `givegigs-biggest-adds-dec20/` - verified reviews, instant matching, Horde/referral/earn glue, backgrounds/ArtCraft/build-farm wiring notes, scam shield.

Status: prototypes and research packets. Not a production release. Each packet README lists its own gates, including legal/counsel, hardware dogfood, signing, sandbox review, and batch deploy approval where applicable. Escrow is not enabled; Matt directed no escrow now, maybe only when much bigger.

Excluded from this snapshot: generated binary initrd artifacts and Python bytecode caches. Source scripts to rebuild them are included where provided. A local absolute path in one benchmark log was replaced with a relative path.

Secret scan before push: no private keys, GitHub/OpenAI/AWS tokens, bearer tokens, or password/API-key assignments found. Test fixture emails only.
