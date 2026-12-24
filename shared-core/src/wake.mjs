export function createWakeController(options = {}) {
  let consent = options.consent === true;
  let enabled = false;
  let listening = false;
  let lastHeard = null;

  function visibleState() {
    if (!consent) return { mic: "off", label: "Wake word off. Consent required.", fake: false };
    if (!enabled) return { mic: "off", label: "Hey Valley is off.", fake: false };
    if (listening) return { mic: "live", label: "Microphone live. Listening for Hey Valley.", fake: false };
    return { mic: "armed", label: "Hey Valley is on. Mic armed.", fake: false };
  }

  function grantConsent() {
    consent = true;
    return visibleState();
  }

  function revokeConsent() {
    consent = false;
    enabled = false;
    listening = false;
    return visibleState();
  }

  function turnOn() {
    if (!consent) return { ok: false, reason: "consent-required", ...visibleState() };
    enabled = true;
    listening = true;
    return { ok: true, ...visibleState() };
  }

  function turnOff() {
    enabled = false;
    listening = false;
    return { ok: true, ...visibleState() };
  }

  function hear(transcript, score = 0) {
    if (!enabled || !listening) {
      return { accept: false, reason: "not-listening", fake: false };
    }
    const text = String(transcript || "").toLowerCase();
    const phrase = /\b(hey valley|valley)\b/.test(text);
    if (phrase && score >= 0.72) {
      lastHeard = text;
      return { accept: true, reason: "wake", fake: false };
    }
    return { accept: false, reason: phrase ? "low-confidence" : "false-reject-guard", fake: false };
  }

  function negativeClip(transcript) {
    const result = hear(transcript, 0.9);
    if (result.accept && !/\b(hey valley|valley)\b/.test(String(transcript || "").toLowerCase())) {
      return { accept: false, reason: "false-accept" };
    }
    return result;
  }

  return { grantConsent, revokeConsent, turnOn, turnOff, hear, negativeClip, visibleState, snapshot: () => ({ consent, enabled, listening, lastHeard }) };
}
