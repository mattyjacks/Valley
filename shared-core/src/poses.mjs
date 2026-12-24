export const POSE_PACK = Object.freeze({
  id: "dec20-production-claimed",
  claimedCasual: 24,
  claimedBusiness: 24,
  availableInRepo: 8,
  framing: "waist-up",
  fullBody: false,
  honesty:
    "Opened Valley tree contains 8 pass poses, waist-up. The Dec 20 24 casual + 24 business pack is not present. Full-body assets were not supplied.",
  casual: [
    "valley-pose-001-open-mouth-talking-one-hand-joyful.webp",
    "valley-pose-006-pointing-right-captions-joyful.webp",
    "valley-pose-008-counting-three-fingers-calm.webp",
    "valley-pose-009-thumbs-up-grin-joyful.webp",
    "valley-pose-010-thumbs-down-playful-smirk.webp",
    "valley-pose-011-wave-hello-warm.webp",
    "valley-pose-012-wave-goodbye-wink-playful.webp",
  ],
  business: ["valley-pose-061-pointing-viewer-business.webp"],
});

export function posesFor(mode) {
  return mode === "business" ? POSE_PACK.business.slice() : POSE_PACK.casual.slice();
}

export function preloadPlan(deviceClass = "weak") {
  if (deviceClass === "weak") return { current: true, next: true, preloadAll48: false };
  return { current: true, next: true, preloadAll48: false };
}
