// Valley setup: Connect to the internet step (Dec 20, 2026)
// Order in wizard: logo + Casual/Business choice -> terms -> name ->
// Master password -> CONNECT (this) -> installing. Optional, never blocks:
// Skip is equal weight and Valley works fully offline (Tier0 local).

export const STEP = {
  id: 'connect-internet',
  after: 'master-password',
  before: 'installing',
  optional: true,
  skipLabel: 'Skip - offline',
  confirmTimerSeconds: 2, // every setup page; Master recorded-confirm is 10
};

// General internet / Ethernet protocols, in the order Valley tries them.
// Proven stack only (NetworkManager + kernel drivers), nothing hand-rolled.
export const TRANSPORTS = [
  { id: 'ethernet', label: 'Ethernet cable', auto: true,
    detail: 'Plug in and it connects by itself. DHCPv4 + SLAAC/DHCPv6, ' +
            'link-local fallback, 10/100/1000/2500 auto-negotiation, ' +
            'USB-C/USB-A Ethernet adapters included.' },
  { id: 'wifi', label: 'Wi-Fi', auto: false,
    detail: 'WPA2/WPA3-Personal, WPA2-Enterprise (802.1X) for school/work, ' +
            'open networks with captive-portal sign-in page. Firmware is ' +
            'bundled offline (incl. Realtek rtw8821c for the pink ASUS), ' +
            'so first setup never needs the network it is joining.' },
  { id: 'tether', label: 'Phone tether', auto: true,
    detail: 'USB tethering (RNDIS/CDC-NCM) and Bluetooth PAN from a phone. ' +
            'Metered by default: updates and swarm pause on tether.' },
  { id: 'offline', label: 'Offline', auto: false,
    detail: 'Skip. Local Valley: voice, brain, files, dance, outbox queue. ' +
            'Nothing is broken, nothing nags; connect later from Public ' +
            'or Settings.' },
];

// IP layer rules once any transport is up.
export const IP_RULES = {
  addressing: 'DHCPv4 and IPv6 SLAAC/DHCPv6 both on; link-local ' +
              '(169.254/16, fe80::/10) only for direct machine-to-machine.',
  dns: 'Router DNS first, DNS-over-TLS/HTTPS upgrade when available, ' +
       'never silently rewritten in Public/Guest.',
  captivePortal: 'Detected and opened in a sandboxed sign-in window; ' +
                 'setup continues after, or Skip stays available.',
  metered: 'Tether and marked networks: no updates, no swarm, small sync only.',
  publicGuest: 'PUBLIC Wi-Fi is session-only, labeled, wiped on logout; ' +
               'saved Master networks join with the password hidden and ' +
               'cannot be viewed, edited, or forgotten from Public.',
  passwordStorage: 'Wi-Fi passwords live only in the Master/private shard ' +
                   '(LUKS), never in Guest, never logged, never read aloud.',
};

// Inter-machine transfer: ValleyBook <-> ValleyBook / Valley Stick / phone.
// (Matt, Dec 20, 2026: "inter machine transistor" - read as transfer
// between machines; flag if he meant something else.)
export const TRANSFER = {
  discovery: 'mDNS/DNS-SD on the LAN (_valley._tcp), QR pairing code on ' +
             'screen, or a direct Ethernet cable between two machines ' +
             '(link-local addressing, no router needed).',
  pairing: 'Both screens show the same short code; Master confirms on ' +
           'both. Signed Valley identity (10-char hash) shown, never ' +
           'trust a name alone.',
  encryption: 'Hybrid post-quantum transport (X25519 + ML-KEM-768) per ' +
              'the Dec 20 PQ design; AES-256-GCM payload.',
  resume: 'Chunked, hash-verified, resumable. Pull the cable or stick ' +
          'anytime: confirmed chunks stay, the rest resumes, nothing ' +
          'corrupts (same journal rule as pull-safe USB).',
  scope: 'Files, settings, outfit/background choice, outbox. Never ' +
         'Master password, recovery code, vault keys, or Wi-Fi ' +
         'passwords; those are re-entered on the new machine.',
  stick: 'Valley Stick is the sneakernet path: same manifest + hash ' +
         'verify, works with zero network at all.',
};

export function nextAction(state) {
  // state: {ethernet, wifiAdapter, networks, chosen, passwordOk, skipped}
  if (state.skipped) return { go: 'installing', online: false, why: 'offline-skip' };
  if (state.ethernet) return { go: 'installing', online: true, via: 'ethernet' };
  if (!state.wifiAdapter) return { go: 'installing', online: false, why: 'no-adapter-offline' };
  if (!state.chosen) return { go: 'stay', why: 'pick-network-or-skip' };
  if (state.chosen.locked && !state.passwordOk) return { go: 'stay', why: 'password' };
  return { go: 'installing', online: true, via: 'wifi' };
}
