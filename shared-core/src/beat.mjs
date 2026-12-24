export function detectBeat(samples, sampleRate = 44100) {
  if (!samples || samples.length < 32) {
    return { onset: false, bpm: 0, phase: 0, confidence: 0 };
  }
  let energy = 0;
  let prev = 0;
  let onsets = 0;
  const hop = 512;
  const energies = [];
  for (let i = 0; i < samples.length; i += hop) {
    let e = 0;
    const end = Math.min(samples.length, i + hop);
    for (let j = i; j < end; j++) e += samples[j] * samples[j];
    e /= end - i;
    energies.push(e);
    if (e > prev * 1.45 && e > 0.0008) onsets += 1;
    prev = e;
    energy += e;
  }
  const durationSec = samples.length / sampleRate;
  const bpm = durationSec > 0 ? Math.round((onsets / durationSec) * 60) : 0;
  const clamped = bpm >= 60 && bpm <= 180 ? bpm : 0;
  return {
    onset: onsets > 0,
    bpm: clamped,
    phase: energies.length ? energies[energies.length - 1] : 0,
    confidence: clamped ? Math.min(1, onsets / 8) : 0,
    meanEnergy: energy / Math.max(1, energies.length),
  };
}

export function quantizeToBeat(nowMs, bpm, phaseMs = 0) {
  if (!bpm) return { at: nowMs, deferred: false, beatMs: 0 };
  const beatMs = 60000 / bpm;
  const elapsed = nowMs - phaseMs;
  const next = phaseMs + Math.ceil(elapsed / beatMs) * beatMs;
  return { at: next, deferred: next > nowMs + 8, beatMs };
}

export function nextBar(nowMs, bpm, phaseMs = 0) {
  const beat = quantizeToBeat(nowMs, bpm, phaseMs);
  if (!beat.beatMs) return beat;
  const barMs = beat.beatMs * 4;
  const elapsed = nowMs - phaseMs;
  const next = phaseMs + Math.ceil(elapsed / barMs) * barMs;
  return { at: next, deferred: next > nowMs + 8, beatMs: beat.beatMs, barMs };
}

export function schedulePoseChange({ nowMs, bpm, phaseMs, speechActive, reducedMotion }) {
  if (reducedMotion) return { at: nowMs, reason: "reduced-motion-static" };
  if (speechActive) {
    const bar = nextBar(nowMs, bpm, phaseMs);
    return { at: bar.at, reason: "speech-wins-defer-bar", deferred: bar.deferred };
  }
  const beat = quantizeToBeat(nowMs, bpm, phaseMs);
  return { at: beat.at, reason: bpm ? "quantize-beat" : "no-beat-immediate", deferred: beat.deferred };
}

export function auroraPulse(phase, beatPhase) {
  const dist = Math.abs((phase % 1) - (beatPhase % 1));
  return Math.max(0, 1 - dist * 4);
}
