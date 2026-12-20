# Valley Forever v1.4.3.4

Ubuntu in-place upgrade: never uninstall to upgrade (Matt, Dec 20 2026).

- One command installs fresh OR upgrades over any existing Valley Forever
  (deb or AppImage), auto-detected:
  `curl -fLO https://github.com/mattyjacks/Valley/releases/latest/download/ValleyForever-Ubuntu-Install.sh && sh ValleyForever-Ubuntu-Install.sh`
- Settings, API key credential, and pet data are backed up before upgrade
  and preserved in place; credential verified byte-for-byte after.
- Previous version is cached/downloaded first; any failure automatically
  rolls back to it. Downgrades refused unless `--allow-downgrade`.
  Rerunning when already current is a safe no-op.
- Shipped installer carries this release's pinned .deb SHA-256.
- In-app self-updater on Ubuntu now uses this same in-place path
  (one password prompt via pkexec, sudo never bypassed).
- CI now simulates the full path: fresh install, downgrade to v1.4.3.3,
  in-place upgrade to v1.4.3.4 with seeded settings/credential asserted
  preserved, idempotent rerun, downgrade refusal, and bad-package
  automatic rollback.

Windows installer/portable + Ubuntu deb/AppImage + valley CLI.
First run: log in on GiveGigs.com or paste a GiveGigs API key.
CLI: valley help | valley status | valley auth login | valley doctor
Free relationships. Paid computation. DIE TRYING!!!
