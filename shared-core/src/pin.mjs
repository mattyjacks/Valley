const ITERATIONS = 120000;
const KEYLEN = 32;

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPin(pin, saltHex) {
  const enc = new TextEncoder();
  const salt = saltHex
    ? Uint8Array.from(saltHex.match(/.{2}/g).map((h) => parseInt(h, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    key,
    KEYLEN * 8,
  );
  return { algo: "PBKDF2-SHA-256", iterations: ITERATIONS, salt: toHex(salt), hash: toHex(bits) };
}

export async function verifyPin(pin, record) {
  if (!record || record.algo !== "PBKDF2-SHA-256") return false;
  const next = await hashPin(pin, record.salt);
  if (next.hash.length !== record.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < next.hash.length; i++) diff |= next.hash.charCodeAt(i) ^ record.hash.charCodeAt(i);
  return diff === 0;
}

export function createLockout(maxFails = 5, lockMs = 15 * 60 * 1000) {
  let fails = 0;
  let lockedUntil = 0;
  return {
    attempt(ok, now = Date.now()) {
      if (now < lockedUntil) return { ok: false, locked: true, lockedUntil };
      if (ok) {
        fails = 0;
        return { ok: true, locked: false };
      }
      fails += 1;
      if (fails >= maxFails) lockedUntil = now + lockMs;
      return { ok: false, locked: now < lockedUntil, fails, lockedUntil };
    },
    snapshot() {
      return { fails, lockedUntil };
    },
  };
}
