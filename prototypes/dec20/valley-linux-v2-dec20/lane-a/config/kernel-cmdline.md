# Kernel cmdline rationale (fast entry)
Kept / added vs prototype build script (`quiet splash` + timeout=3):
- DROP `splash`/Plymouth: splash daemon + DRM handoff delays cage and hides
  errors; Valley's own first frame is the splash. Biggest perceived-boot win.
- `quiet loglevel=3`: printk to console is synchronous and slow (serial/VGA);
  measured in bench matrix. Errors still show.
- `nowatchdog nmi_watchdog=0 audit=0`: fewer timers/audit backlog on kiosk.
- `random.trust_cpu=on`: avoids crng-init stalls on headless/old hardware
  (still mixes other entropy; documented tradeoff, drop if policy says no).
- `systemd.show_status=false rd.udev.log_level=3`: less console churn.
- `apparmor=0`: ONLY if no AppArmor profiles ship; if profiles ship, keep on
  and precompile cache in squashfs instead. Flagged, not silent.
- `init_on_alloc=0 init_on_free=0 slab_nomerge=0`: explicit defaults; some
  hardened configs flip these on at real boot cost.
NOT in default (opt-in perf profile only, security tradeoff stated to user):
- `mitigations=off`: real win on old Intel, wrong default for a browser kiosk
  handed to strangers. Offer as "Valley Linux (fast, old hardware)" entry.
- `tsc=reliable`: can hang/misbehave on some boards; safe entry covers it.
Live-boot: no `toram` (copying 700-900MB squashfs delays first frame; page
cache warms naturally), no `findiso` scan, persistence only via known label.
