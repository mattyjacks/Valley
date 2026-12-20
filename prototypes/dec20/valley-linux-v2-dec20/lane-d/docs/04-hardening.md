# Hardening baseline (see config/ templates)

- Kernel: lockdown, `init_on_alloc=1 init_on_free=1 page_alloc.shuffle=1 randomize_kstack_offset=on vsyscall=none debugfs=off` (balance perf on low-end hardware - measure), signed modules only.
- sysctl: `config/99-valley-hardening.conf` (kptr/dmesg restrict, ptrace scope, unprivileged BPF off, ASLR, rp_filter, no redirects/source-route, fs.protected_*).
- MAC: AppArmor enforcing for Valley/browser/media apps (SELinux if Fedora base); never ship complain-mode silently.
- Firewall: nftables default-drop inbound, allow established + mDNS optional; SSH off by default, opt-in key-only + fail2ban-equivalent; no listening services by default - audit with `ss -tulpn` in health gate.
- Users: single human user, sudo with passphrase, root locked, auto-lock screen, USBGuard optional (allow HID/storage classes, prompt on new device).
- Updates: OS A/B signed (doc 02) + flatpak/app updates signed; firmware via fwupd; vulnerability halt channel.
- Privacy: no telemetry by default; crash reports opt-in, scrubbed; DNS-over-TLS optional; MAC randomization on Wi-Fi scan.
- Audit: auditd/journald persistent on encrypted data, log rotation, `valley-health` reports hardening drift (sysctl diff vs baseline - `hardening.py` in this lane) without phoning home.
