export function chunkCaption(text, mode = "casual") {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const size = mode === "business" ? 8 : 4;
  const chunks = [];
  for (let i = 0; i < words.length; i += size) chunks.push(words.slice(i, i + size));
  return chunks;
}

export function wordTimings(text, source = {}) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (Array.isArray(source.ttsTimestamps) && source.ttsTimestamps.length === words.length) {
    return {
      method: "tts-timestamps",
      flaggedFallback: false,
      words: words.map((word, i) => ({ word, startMs: source.ttsTimestamps[i].startMs, endMs: source.ttsTimestamps[i].endMs })),
    };
  }
  if (Array.isArray(source.wordBoundaries) && source.wordBoundaries.length === words.length) {
    return {
      method: "word-boundaries",
      flaggedFallback: false,
      words: words.map((word, i) => ({ word, startMs: source.wordBoundaries[i].startMs, endMs: source.wordBoundaries[i].endMs })),
    };
  }
  const wpm = source.wpm || 150;
  const msPerWord = 60000 / wpm;
  return {
    method: "wpm-fallback",
    flaggedFallback: true,
    words: words.map((word, i) => ({
      word,
      startMs: Math.round(i * msPerWord),
      endMs: Math.round((i + 1) * msPerWord),
    })),
  };
}

export function activeWordIndex(timings, nowMs) {
  const words = timings.words || [];
  for (let i = 0; i < words.length; i++) {
    if (nowMs >= words[i].startMs && nowMs < words[i].endMs) return i;
  }
  if (words.length && nowMs >= words[words.length - 1].endMs) return words.length - 1;
  return 0;
}

export function cursorStyle({ reducedMotion, beatPulse = 0 }) {
  if (reducedMotion) return { animated: false, bounce: 0, glow: 0 };
  return { animated: true, bounce: Math.min(3, beatPulse * 3), glow: 0.35 + beatPulse * 0.25 };
}

export function photosensitivityOk({ flashHz, contrastRatio }) {
  return flashHz <= 3 && contrastRatio >= 4.5;
}
