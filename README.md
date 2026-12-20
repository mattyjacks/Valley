# Valley Forever

Customizable AI companion by MattyJacks / GiveGigs. NanoClaw-based, GiveGigs
API key only setup, local + cloud, casual/business modes, super
token-efficient, local SLM with resource governor.
See VALLEY-FOREVER-PROTOCOL.md, NANOCLAW-BASE.md, local-cloud-hybrid.md.

## Current release: v1.4.3.4

Download: https://givegigs.com/valley or
https://github.com/mattyjacks/Valley/releases/latest

Four-part display version 1.4.3.4 (internal semver 1.4.3-4), climbing patch
by patch toward the 1.4.20 North Star permanent self-updating release.

### Ubuntu upgrade: never uninstall

Already have Valley Forever on Ubuntu, any version, deb or AppImage?
Upgrade in place with the same one command. It detects your existing
install, backs up settings/API key/pet data, installs over the old
package (no uninstall, ever), verifies sandbox + AppArmor + settings,
and automatically rolls back to the previous version if anything fails.
Rerunning it when already current is a safe no-op.

```sh
curl -fLO https://github.com/mattyjacks/Valley/releases/latest/download/ValleyForever-Ubuntu-Install.sh && sh ValleyForever-Ubuntu-Install.sh
```

The in-app self-updater uses this same in-place path on Ubuntu.

### Fresh Ubuntu, one download

Completely fresh Ubuntu, no `apt update` yet, stale or empty package lists:
download `ValleyForever-Ubuntu-Install.sh` from the release and run it:

```sh
sh ValleyForever-Ubuntu-Install.sh
```

It runs `apt-get update` itself, downloads the .deb, and installs it through
apt so every dependency resolves automatically. Prefer the .deb on Ubuntu
24.04+/26.04: it installs a root-owned setuid Chromium sandbox helper plus a
targeted AppArmor userns profile for the exact binary, which prevents the
SIGTRAP crash from Ubuntu's unprivileged-userns restriction. The AppImage
cannot install that profile and is sandbox-limited on those releases.

Windows: Setup installer or Portable from the same release. First run on
every platform: GiveGigs OAuth, email + password, or paste a GiveGigs API
key (password is sent once over HTTPS and never stored). No Edge, no
Microsoft/Google sign-in, ever.

### Uninstall (Ubuntu)

In-app: Valley Forever menu > Uninstall Valley Forever (Ubuntu), or
`valley uninstall` (keep settings) / `valley uninstall --purge` (delete
settings and saved credential too), or download
`ValleyForever-Ubuntu-Uninstall.sh` from the release and run it. It stops
Valley, removes the package, autostart, CLI links, and AppArmor profile.

### GiveGigs Hub: Agent Mail + every feature

Menu > GiveGigs Hub (Ctrl+G), tray, pet right-click, or `valley givegigs`:
Agent Mail and every catalogued GiveGigs feature inside Valley Forever -
305 operations across 37 groups (jobs, workers, gigs/tasks, dashboard data,
Micro Money, chat, social, blog, CRM, invoices, projects, wiki, orgs,
tools, agent accounts, compute), plus in-app Games, Shop, and Dashboard.
One GiveGigs credential (OAuth, email + password, or API key) reaches
283/305 operations; 22 session-only operations (key management, account
details, favorites, delegation) open the web sign-in until GiveGigs OAuth
tokens are accepted there. Reads run instantly, writes ask first, and
sending/publishing/deleting/spending Micro Money always asks explicitly.

### Video calls + Micro Money

Menu > Video call with Valley: real-time camera/mic call (permission only
after you press Start, nothing recorded, audio-only fallback, low-CPU pose
video). Talk to Valley spends Micro Money: 1,000,000 mM = $1, $5/hour =
5,000,000 mM/hour metered per second, $100 max pack, $250 balance cap.
Stripe sells Micro Money only; everything Shopify-allowed stays on Shopify.

### What is in it

- Seamless self-update: background download from GitHub Releases, SHA-256
  verified (Ed25519 signed manifest when the signing key is configured),
  install only on a safe restart boundary, rollback copy kept, settings and
  API key in userData are never touched.
- Approval-gated self-improvement: proposals need Matt approval, signed
  apply, audit chain, rollback. Green auto-apply is off.
- Desktop pet: transparent always-on-top Valley with original poses (never
  Muse-like orb or laptop poses), drag, click-to-talk, wander/sit/sleep,
  microphone live mode with privacy indicator, image upload/drag-drop/paste
  preview, well formatted controls. Ubuntu and Windows.
- Persistent voice mute: main window, pet, tray, and Ctrl+Shift+M. Stops
  speech immediately and survives restarts.
- Always visible: taskbar/tray entry named Valley Forever with logo and an
  obvious shut-off. Never purely background.
- CLI: `valley help | valley version | valley status | valley auth login |
  valley doctor`, Claude Code / OpenCode feel, original branding, streaming
  TUI and plain REPL, slash palette, @file, approvals, plan/ask/auto modes.
- QuickTalk: square short talking videos from a premade library of
  transparent WebP Valley poses, exactly 512x512 WebP only, different poses
  sequenced 5 to 10 per 20 seconds over fantasy, sci-fi, and nature
  backgrounds, Kokoro voice, big captions, 1 MB per minute budget, canonical
  black-and-gold GiveGigs end card (givegigs.com, ai@givegigs.com). Valley
  identity: adult 21, long dry blonde hair, glowing red eyes, no freckles,
  black gaming headset, white choker, white tank under black fishnet.

Free relationships. Paid computation. DIE TRYING!!!
