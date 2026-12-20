# Valley Forever v1.4.3.1

Ubuntu 26.04.1 SIGTRAP fix: root-owned setuid chrome-sandbox plus a targeted
AppArmor userns profile for the exact binary, modern Ubuntu 26.04 dependency
names, Electron/builder upgrade, integrated-GPU fallback, and CI GUI launch
tests for deb and AppImage under Xvfb.

Fresh Ubuntu, one download: ValleyForever-Ubuntu-Install.sh runs apt-get
update itself (stale or empty package lists are fine), downloads the deb,
and installs it through apt so all dependencies resolve automatically.
Prefer the .deb on Ubuntu 24.04+/26.04; the AppImage cannot install the
AppArmor profile and is sandbox-limited there.

Four-part display version 1.4.3.1 (internal semver 1.4.3-1), climbing patch
by patch toward the 1.4.20 North Star. Self-update, approval-gated
self-improvement, desktop pet, mic/image, and persistent mute preserved.
Settings and API key are never touched by updates.

Free relationships. Paid computation. DIE TRYING!!!
