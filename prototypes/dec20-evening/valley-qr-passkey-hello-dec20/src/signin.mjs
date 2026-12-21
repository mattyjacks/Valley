// Valley sign-in: QR phone, passkeys, Valley Hello (Dec 20, 2026)
// Master password + recovery code remain the root of trust. Everything
// here is convenience layered on top, never a replacement, never Guest.

export const QR_PHONE = {
  step: 'Optional setup step after Connect to the internet; also on the ' +
        'Sign in screen and in Public (session-only there).',
  flow: [
    'ValleyBook shows a QR code + short pairing code, expires in 2 minutes, single use.',
    'Scan with phone camera; phone opens GiveGigs sign-in (already signed in there = one tap Approve).',
    'Phone shows the ValleyBook identity (Valley-<Name>-<10-char hash>) and what is being approved.',
    'Approve on phone (passkey/biometric there) and the ValleyBook signs in. No password typed or saved on the ValleyBook.',
  ],
  fallbacks: 'Type the short code at givegigs.com/valley/signin, or email code. Offline: skip, local Valley works, sign in later.',
  security: 'QR carries a one-time signed challenge only, never credentials. ' +
            'Real QR is generated at runtime on-device; artwork must never ' +
            'invent a QR pattern. Expired/reused codes are refused, ' +
            'approval shows device identity to stop quishing/relay tricks.',
  publicGuest: 'In Public the token lives only in the ephemeral overlay, ' +
               'banner shows PUBLIC signed-in, idle 10-minute sign-out, wipe on logout.',
};

export const PASSKEY = {
  standard: 'FIDO2 / WebAuthn passkeys, discoverable credentials, user verification required.',
  where: 'GiveGigs account sign-in on ValleyBook, Valley Forever, web, and phone; ' +
         'phone passkey approves QR sign-in; security key (USB/NFC) supported.',
  storage: 'Private key never leaves the authenticator (phone secure enclave, ' +
           'security key, or TPM). Valley stores only the public key + credential id.',
  recovery: 'Passkey loss never locks the machine: Master password + recovery ' +
            'code still open the shard; add a new passkey after Master sign-in. ' +
            'Two passkeys encouraged (phone + security key).',
  phishing: 'Origin-bound by WebAuthn; a fake site cannot replay it. This is ' +
            'the anti-scam default Valley offers first.',
};

export const VALLEY_HELLO = {
  name: 'Valley Hello - the Windows Hello equivalent',
  methods: [
    { id: 'fingerprint', label: 'Fingerprint', when: 'reader present (some ThinkPads/Framework); fprintd + PAM, template stays on device' },
    { id: 'face', label: 'Face', when: 'IR camera present; Howdy-style local match, never cloud, off by default, explicit consent' },
    { id: 'pin', label: 'PIN', when: 'always; short device PIN, TPM-backed rate limiting where TPM exists, growing lockout' },
    { id: 'phone', label: 'Phone approve', when: 'QR/passkey approval from paired phone, works on every ValleyBook incl. pink ASUS' },
    { id: 'key', label: 'Security key tap', when: 'FIDO2 USB/NFC key present' },
  ],
  rules: [
    'Hello unlocks a session, it does not replace the Master password: first sign-in after boot, after Master changes, and for vault/key management, Master password is required.',
    'Guest/Public never gets Hello; private shard stays locked in Guest.',
    'Biometrics are opt-in per person, per shard; templates never leave the device, never sync, deleted when the person is removed.',
    'Pink ASUS floor (no fingerprint/IR/TPM guarantee): PIN + phone approve + passkey are the Hello path; never fake a biometric claim.',
    'Failed attempts fall back to password with growing delay; Hello can be disabled by Master anytime.',
  ],
};

export function signinPlan({ online, hasPhone, hasFingerprint, hasIR, hasTPM, guest }) {
  if (guest) return { methods: online && hasPhone ? ['qr-phone-session'] : [], hello: false };
  const m = ['master-password', 'pin'];
  if (online && hasPhone) m.unshift('qr-phone');
  m.push('passkey');
  if (hasFingerprint) m.push('fingerprint');
  if (hasIR) m.push('face');
  return { methods: m, hello: true, tpmRateLimit: !!hasTPM };
}

export const CHROME_PASSKEYS = {
  valleyInChrome: 'givegigs.com sign-in offers passkey first in Chrome/Chromium ' +
    '(Simple Mode Commander included): WebAuthn conditional mediation ' +
    '(autofill passkey prompt), platform authenticator on the device, ' +
    'or phone via hybrid transport (QR + Bluetooth proximity proof).',
  googlePasswordManager: 'Passkeys saved to Google Password Manager sync ' +
    'across the person\'s Android/Chrome devices; Valley never sees or ' +
    'stores the private key. Offered, never forced; security key and ' +
    'phone-only passkeys stay equal options.',
  valleyBookChromium: 'Valley Linux Chromium kiosk uses the same WebAuthn ' +
    'stack; Valley Hello PIN/fingerprint can act as user verification ' +
    'where the platform authenticator supports it, phone QR otherwise.',
  rules: 'No password fallback nagging, no dark patterns; account recovery ' +
    'stays Master password/recovery code on the machine and email-code ' +
    'for the GiveGigs account. Passkey creation prompted after first ' +
    'successful sign-in, dismissible forever.',
};
