export const AURORA_LIMITS = Object.freeze({
  maxFps: 30,
  maxDpr: 1.5,
  maxParticles: 48,
  maxFlashHz: 3,
});

export function createAuroraState() {
  return {
    speechEnergy: 0,
    outsideEnergy: 0,
    mood: "calm",
    moodLabel: "Calm",
    hidden: false,
    reducedMotion: false,
    batterySaver: false,
    lastFrame: 0,
  };
}

export function decay(value, dt, halfLife = 0.35) {
  if (value <= 0) return 0;
  return value * Math.pow(0.5, dt / halfLife);
}

export function stepAurora(state, input = {}) {
  const dt = Math.max(0.001, input.dt || 1 / 30);
  const next = { ...state };
  if (input.hidden) {
    next.hidden = true;
    next.speechEnergy = 0;
    next.outsideEnergy = 0;
    return next;
  }
  next.hidden = false;
  next.reducedMotion = !!input.reducedMotion;
  next.batterySaver = !!input.batterySaver;
  const speech = Math.max(0, Math.min(1, input.speechEnergy || 0));
  const outside = Math.max(0, Math.min(1, input.outsideEnergy || 0));
  next.speechEnergy = speech > 0.02 ? speech : decay(next.speechEnergy, dt);
  next.outsideEnergy = outside > 0.02 ? Math.min(outside, 0.35) : decay(next.outsideEnergy, dt);
  if (speech <= 0.02 && next.speechEnergy < 0.02) next.speechEnergy = 0;
  if (outside <= 0.02 && next.outsideEnergy < 0.02) next.outsideEnergy = 0;
  if (input.mood) {
    next.mood = input.mood;
    next.moodLabel = input.moodLabel || input.mood;
  }
  return next;
}

export function frameBudget(state) {
  if (state.hidden) return { fps: 0, particles: 0, dpr: 1, paused: true };
  if (state.reducedMotion) return { fps: 0, particles: 0, dpr: 1, paused: true, static: true };
  const fps = state.batterySaver ? 15 : AURORA_LIMITS.maxFps;
  const particles = state.batterySaver ? 12 : AURORA_LIMITS.maxParticles;
  return { fps, particles, dpr: AURORA_LIMITS.maxDpr, paused: false, maxFlashHz: AURORA_LIMITS.maxFlashHz };
}

export function moodPalette(mood) {
  const palettes = {
    calm: { a: "#1b4d6e", b: "#3d2a6e", label: "Calm", icon: "moon" },
    joy: { a: "#c45c26", b: "#e8b84a", label: "Joy", icon: "sun" },
    focus: { a: "#1f6f6a", b: "#2457a0", label: "Focus", icon: "target" },
    care: { a: "#6e2a4d", b: "#a04d6e", label: "Care", icon: "heart" },
  };
  return palettes[mood] || palettes.calm;
}

export function fakeEnergyForbidden(claimed, measured) {
  if (measured <= 0.02 && claimed > 0.02) return false;
  return true;
}
