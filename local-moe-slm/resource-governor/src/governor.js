// Valley Forever — Resource Governor (zero-dependency prototype)
// Pure decision logic: telemetry + hardware + model + profile -> llama.cpp plan.
// No OS calls here; platform adapters (see README) enforce the plan.

export const PROFILES = Object.freeze({
  gaming:   { cpuPercent: 25, gpuPercent: 20, ramPercent: 35, vramPercent: 30, ctxCap: 8192,  priority: 'below-normal', reserveCores: 2, dutyCycle: 0.5 },
  balanced: { cpuPercent: 50, gpuPercent: 50, ramPercent: 60, vramPercent: 60, ctxCap: 16384, priority: 'normal',       reserveCores: 1, dutyCycle: 0.85 },
  max:      { cpuPercent: 90, gpuPercent: 95, ramPercent: 85, vramPercent: 90, ctxCap: 32768, priority: 'above-normal', reserveCores: 0, dutyCycle: 1 },
});

const KNOWN_GAMES = [/steamapps[\\/]/i, /\/steam\//i, /epic games/i, /riot games/i, /battle\.net/i,
  /\b(darktide|warhammer|skyrim|elden ?ring|fortnite|valorant|minecraft|roblox|gta ?v|cyberpunk|baldur)/i];
const NEVER_GAME = /valley|llama|ollama|code|chrome|firefox|discord|obs/i;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pct = (v, d) => clamp(Number.isFinite(+v) ? +v : d, 1, 100);

/** Resolve profile; a single maxSystemPercent slider overrides all caps. */
export function resolveProfile(name = 'balanced', overrides = {}) {
  const base = { ...(PROFILES[name] ?? PROFILES.balanced) };
  if (overrides.maxSystemPercent != null) {
    const m = pct(overrides.maxSystemPercent, base.cpuPercent);
    base.cpuPercent = m; base.gpuPercent = m;
    base.ramPercent = clamp(m + 10, 1, 95); base.vramPercent = clamp(m + 5, 1, 95);
    base.dutyCycle = clamp(m / 60, 0.25, 1);
  }
  for (const k of ['cpuPercent','gpuPercent','ramPercent','vramPercent'])
    if (overrides[k] != null) base[k] = pct(overrides[k], base[k]);
  if (overrides.ctxCap) base.ctxCap = clamp(Math.round(overrides.ctxCap), 1024, 131072);
  if (overrides.dutyCycle != null) base.dutyCycle = clamp(+overrides.dutyCycle, 0.1, 1);
  return { name: PROFILES[name] ? name : 'balanced', ...base };
}

/** Game detection: explicit list > known paths/titles > fullscreen+GPU heuristic. */
export function detectGame(t = {}, userGames = []) {
  const fg = String(t.foregroundProcess ?? '');
  if (userGames.some(g => fg.toLowerCase().includes(String(g).toLowerCase())))
    return { gaming: true, confidence: 'user-list', process: fg };
  if (fg && !NEVER_GAME.test(fg) && KNOWN_GAMES.some(r => r.test(fg)))
    return { gaming: true, confidence: 'known-game', process: fg };
  if (t.fullscreen && (t.gpuPercent ?? 0) >= 60 && fg && !NEVER_GAME.test(fg))
    return { gaming: true, confidence: 'fullscreen-gpu', process: fg };
  return { gaming: false, confidence: 'none', process: fg || null };
}

/** Footprint estimate (GB). kvMBper1k: model-specific, ~50-120 for 4-9B Q8 KV. */
export function estimateFootprint(model, ctx, ngl) {
  const layers = model.layers ?? 32;
  const gpuFrac = layers ? clamp(ngl / layers, 0, 1) : 0;
  const weights = model.fileGB ?? (model.paramsB ?? 4) * 0.6; // ~Q4 rule of thumb
  const kvGB = (model.kvMBper1k ?? 64) * (ctx / 1000) / 1024;
  const overhead = 0.35;
  return {
    weightsGB: +weights.toFixed(2), kvGB: +kvGB.toFixed(2),
    vramGB: +(weights * gpuFrac + kvGB * gpuFrac + (gpuFrac ? overhead : 0)).toFixed(2),
    ramGB: +(weights * (1 - gpuFrac) + kvGB * (1 - gpuFrac) + overhead).toFixed(2),
  };
}

/**
 * Core plan. hw:{cpuCores,ramGB,vramGB(0=integrated/none)}
 * model:{fileGB|paramsB,layers,kvMBper1k} telemetry as in detectGame + cpuPercent,ramUsedPercent,batterySaver,thermalThrottle
 */
export function planResources({ profile = 'balanced', overrides = {}, hw, model, telemetry = {}, userGames = [], autoGaming = true } = {}) {
  const game = detectGame(telemetry, userGames);
  const effective = autoGaming && game.gaming && profile !== 'max' ? 'gaming' : profile;
  const p = resolveProfile(effective, overrides);
  const reasons = [];
  if (effective !== profile) reasons.push(`game detected (${game.confidence}: ${game.process}) -> gaming profile`);

  const cores = Math.max(1, hw.cpuCores | 0);
  const usableCores = Math.max(1, cores - p.reserveCores);
  const threads = clamp(Math.floor(usableCores * p.cpuPercent / 100) || 1, 1, usableCores);
  if (threads < usableCores) reasons.push(`cpu cap ${p.cpuPercent}% -> ${threads}/${cores} threads, ${p.reserveCores} core(s) reserved`);

  // Context: profile cap, halved under memory pressure / battery saver.
  let ctx = p.ctxCap;
  if ((telemetry.ramUsedPercent ?? 0) >= 85) { ctx = Math.max(2048, ctx / 2); reasons.push('RAM pressure >=85% -> context halved'); }
  if (telemetry.batterySaver) { ctx = Math.min(ctx, 4096); reasons.push('battery saver -> ctx<=4096'); }

  // GPU layers: fit VRAM cap; integrated GPU (vramGB=0) shares RAM -> CPU-only default in gaming.
  const layers = model.layers ?? 32;
  let ngl = 0;
  if (hw.vramGB > 0) {
    const vramBudget = hw.vramGB * p.vramPercent / 100;
    ngl = layers;
    while (ngl > 0 && estimateFootprint(model, ctx, ngl).vramGB > vramBudget) ngl--;
    // GPU compute cap has no portable hard limiter: scale layers + duty cycle.
    const gpuLayerCap = Math.ceil(layers * p.gpuPercent / 100);
    if (ngl > gpuLayerCap && effective === 'gaming') { ngl = gpuLayerCap; reasons.push(`gpu cap ${p.gpuPercent}% -> ngl ${ngl}/${layers} + duty-cycle throttle`); }
    reasons.push(`vram budget ${vramBudget.toFixed(1)}GB of ${hw.vramGB}GB`);
  } else reasons.push('integrated/no VRAM -> CPU inference, RAM cap governs');

  // RAM fit: shrink ctx until footprint fits RAM cap (floor 2048, then warn).
  const ramBudget = hw.ramGB * p.ramPercent / 100;
  while (ctx > 2048 && estimateFootprint(model, ctx, ngl).ramGB > ramBudget) ctx = Math.max(2048, ctx / 2);
  const foot = estimateFootprint(model, ctx, ngl);
  const fits = foot.ramGB <= ramBudget && (hw.vramGB === 0 || foot.vramGB <= hw.vramGB * p.vramPercent / 100 + 0.01);
  if (!fits) reasons.push(`WARNING footprint RAM ${foot.ramGB}GB > budget ${ramBudget.toFixed(1)}GB: pick smaller quant/model`);

  let dutyCycle = p.dutyCycle;
  if (telemetry.thermalThrottle) { dutyCycle = Math.min(dutyCycle, 0.4); reasons.push('thermal throttle -> duty cycle 0.4'); }
  if (telemetry.batterySaver) dutyCycle = Math.min(dutyCycle, 0.5);

  return {
    profile: effective, requestedProfile: profile, game, caps: p, fits, reasons,
    llama: {
      threads, threadsBatch: Math.min(usableCores, threads * 2),
      ngl, ctxSize: ctx, batchSize: effective === 'gaming' ? 256 : 512,
      ubatchSize: effective === 'gaming' ? 128 : 256,
      mlock: false, // never pin RAM while gaming; mmap lets OS reclaim
      flashAttn: ngl > 0,
      args: ['-t', String(threads), '-tb', String(Math.min(usableCores, threads * 2)),
             '-ngl', String(ngl), '-c', String(ctx),
             '-b', String(effective === 'gaming' ? 256 : 512), '-ub', String(effective === 'gaming' ? 128 : 256)],
    },
    process: { priority: p.priority, reserveCores: p.reserveCores, dutyCycle,
               pauseWhen: game.gaming && effective === 'gaming' ? 'heavy-generation-only' : 'never' },
    footprint: foot,
    budgetsGB: { ram: +ramBudget.toFixed(2), vram: hw.vramGB ? +(hw.vramGB * p.vramPercent / 100).toFixed(2) : 0 },
  };
}

/** Hysteresis: only switch profiles after N consecutive agreeing samples; cooldown between restarts. */
export class Governor {
  constructor({ confirmSamples = 3, cooldownMs = 30000 } = {}) {
    this.confirmSamples = confirmSamples; this.cooldownMs = cooldownMs;
    this.current = null; this.pending = null; this.pendingCount = 0; this.lastSwitch = -Infinity;
  }
  /** Returns {plan, action:'keep'|'apply-live'|'restart'} — threads/priority/duty apply live; ngl/ctx need restart. */
  update(input, now = Date.now()) {
    const plan = planResources(input);
    const key = `${plan.profile}:${plan.llama.ngl}:${plan.llama.ctxSize}`;
    if (!this.current) { this.current = { key, plan }; this.lastSwitch = now; return { plan, action: 'restart' }; }
    if (key === this.current.key) { this.pending = null; this.pendingCount = 0; return { plan, action: 'keep' }; }
    if (this.pending === key) this.pendingCount++; else { this.pending = key; this.pendingCount = 1; }
    const liveOnly = plan.profile === this.current.plan.profile;
    if (this.pendingCount >= this.confirmSamples && now - this.lastSwitch >= this.cooldownMs) {
      this.current = { key, plan }; this.pending = null; this.pendingCount = 0; this.lastSwitch = now;
      return { plan, action: liveOnly ? 'apply-live' : 'restart' };
    }
    return { plan: this.current.plan, action: 'keep', pendingProfile: plan.profile };
  }
}
