export function compositionFor(mode) {
  if (mode === "business") {
    return {
      mode: "business",
      anchor: "center-float",
      touchBottom: false,
      floatPx: 18,
      safeTop: 72,
      safeBottom: 112,
    };
  }
  return {
    mode: "casual",
    anchor: "bottom-edge",
    touchBottom: true,
    floatPx: 0,
    safeTop: 72,
    safeBottom: 112,
  };
}

export function pixelCheck({ mode, valleyBottom, viewportHeight, valleyCenterY, viewportCenterY, gapPx = 0 }) {
  if (mode === "casual") {
    const contact = Math.abs(viewportHeight - valleyBottom) <= 1 && gapPx === 0;
    return { ok: contact, mode, metric: "casual-bottom-edge", valleyBottom, viewportHeight, gapPx };
  }
  const centered = Math.abs(valleyCenterY - viewportCenterY) <= 24;
  const floating = valleyBottom < viewportHeight - 8;
  return {
    ok: centered && floating,
    mode,
    metric: "business-center-float",
    valleyCenterY,
    viewportCenterY,
    valleyBottom,
    viewportHeight,
  };
}

export function layoutSafeZones(viewport) {
  return {
    captionsTop: 12,
    valleyField: { top: 72, bottom: viewport.height - 112 },
    talkTextBottom: viewport.height - 96,
    width: viewport.width,
    height: viewport.height,
  };
}
