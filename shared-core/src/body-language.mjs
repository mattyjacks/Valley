const MIN_HOLD_MS = 420;
const REFRACTORY_MS = 280;

export const SPEECH_STATES = Object.freeze(["idle", "listening", "thinking", "speaking"]);

export function createBodyLanguage(options = {}) {
  const reducedMotion = options.reducedMotion === true;
  let state = "idle";
  let pose = "idle-casual";
  let lastSwitch = -Infinity;
  let envelope = 0;

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function smooth(next) {
    envelope = envelope * 0.72 + next * 0.28;
    return envelope;
  }

  function poseFor(nextState, mode, cue) {
    if (reducedMotion) return mode === "business" ? "business-static" : "casual-static";
    if (nextState === "listening") return mode === "business" ? "business-listen" : "casual-listen";
    if (nextState === "thinking") return mode === "business" ? "business-think" : "casual-think";
    if (nextState === "speaking") {
      if (cue === "exclaim") return mode === "business" ? "business-point" : "casual-joy";
      if (cue === "number") return mode === "business" ? "business-count" : "casual-count";
      if (cue === "emphasis") return mode === "business" ? "business-point" : "casual-talk";
      return mode === "business" ? "business-talk" : "casual-talk";
    }
    return mode === "business" ? "business-idle" : "casual-idle";
  }

  function setState(nextState, context = {}) {
    const now = context.now || Date.now();
    if (!SPEECH_STATES.includes(nextState)) return snapshot();
    if (now - lastSwitch < REFRACTORY_MS && nextState !== state) return snapshot();
    if (now - lastSwitch < MIN_HOLD_MS && nextState === "idle" && state === "speaking") return snapshot();
    state = nextState;
    pose = poseFor(nextState, context.mode || "casual", context.cue);
    lastSwitch = now;
    return snapshot();
  }

  function transform(amplitude = 0) {
    if (reducedMotion) {
      return { x: 0, y: 0, scale: 1, rotate: 0, energy: 0 };
    }
    const energy = clamp(smooth(amplitude), 0, 1);
    return {
      x: clamp(energy * 2, -4, 4),
      y: clamp(energy * -6, -8, 0),
      scale: clamp(1 + energy * 0.02, 1, 1.03),
      rotate: clamp(energy * 0.6, -1.2, 1.2),
      energy,
    };
  }

  function snapshot() {
    return { state, pose, envelope, reducedMotion, minHoldMs: MIN_HOLD_MS, refractoryMs: REFRACTORY_MS };
  }

  return { setState, transform, snapshot };
}

export function cueFromText(text) {
  const t = String(text || "");
  if (/!/.test(t)) return "exclaim";
  if (/\b\d+\b/.test(t)) return "number";
  if (/\b(now|never|always|must)\b/i.test(t)) return "emphasis";
  return "plain";
}
