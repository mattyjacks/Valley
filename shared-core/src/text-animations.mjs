const FAMILIES = [
  "fade", "rise", "slide", "pop", "glow", "wave", "type", "blur", "tilt", "pulse",
  "drift", "stamp", "cascade", "shine", "fold",
];
const TONES = ["soft", "bold", "calm", "bright", "deep", "warm", "cool", "crisp"];

function buildRegistry() {
  const list = [];
  let n = 0;
  for (const family of FAMILIES) {
    for (const tone of TONES) {
      n += 1;
      const id = `ta-${String(n).padStart(3, "0")}-${family}-${tone}`;
      list.push({
        id,
        name: `${family} ${tone}`,
        family,
        tone,
        modes: tone === "calm" || tone === "deep" ? ["business", "casual"] : ["casual", "business"],
        moods: tone === "warm" || tone === "bright" ? ["joy", "care"] : ["calm", "focus"],
        emphasis: tone === "bold" || family === "pop" || family === "stamp",
        beat: family === "pulse" || family === "wave",
        reducedMotionSafe: family === "fade" || family === "glow" || tone === "calm",
        photosensitivitySafe: family !== "pulse" || tone === "soft" || tone === "calm",
        cssClass: `valley-ta-${family}-${tone}`,
      });
    }
  }
  return list;
}

export const TEXT_ANIMATIONS = Object.freeze(buildRegistry());

export function animationCount() {
  return TEXT_ANIMATIONS.length;
}

export function createShuffleBag(seed = 21) {
  let bag = [];
  let i = seed;
  function rand() {
    i = (i * 1664525 + 1013904223) >>> 0;
    return i / 0x100000000;
  }
  function refill(filter) {
    bag = TEXT_ANIMATIONS.filter(filter).map((a) => a.id);
    for (let k = bag.length - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [bag[k], bag[j]] = [bag[j], bag[k]];
    }
  }
  return {
    next(context = {}) {
      const reduced = context.reducedMotion === true;
      const filter = (a) => {
        if (reduced && !a.reducedMotionSafe) return false;
        if (context.mode && !a.modes.includes(context.mode) && context.mode === "business" && a.emphasis && a.family === "pop") {
          return a.tone === "calm" || a.tone === "deep";
        }
        if (context.accessibilityStrict && !a.photosensitivitySafe) return false;
        return true;
      };
      if (!bag.length) refill(filter);
      const id = bag.shift();
      return TEXT_ANIMATIONS.find((a) => a.id === id) || TEXT_ANIMATIONS[0];
    },
  };
}

export function selectAnimation(context = {}) {
  const bag = createShuffleBag(context.seed || 7);
  return bag.next(context);
}

export function cssForRegistry() {
  return TEXT_ANIMATIONS.map((a, idx) => {
    const dur = a.tone === "calm" || a.tone === "deep" ? "680ms" : "420ms";
    const y = a.family === "rise" ? "10px" : a.family === "slide" ? "14px" : "0px";
    const scale = a.family === "pop" || a.family === "stamp" ? "1.06" : "1";
    return `@keyframes ${a.cssClass}{0%{opacity:.15;transform:translateY(${y}) scale(.98)}100%{opacity:1;transform:translateY(0) scale(${scale})}}
.${a.cssClass}{animation:${a.cssClass} ${dur} ease-out both;animation-delay:${(idx % 5) * 12}ms}
@media (prefers-reduced-motion:reduce){.${a.cssClass}{animation:none;opacity:1;transform:none}}`;
  }).join("\n");
}
