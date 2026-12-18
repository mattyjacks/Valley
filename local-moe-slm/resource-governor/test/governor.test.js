import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveProfile, detectGame, estimateFootprint, planResources, Governor } from '../src/governor.js';

const hw = { cpuCores: 12, ramGB: 16, vramGB: 8 };
const model = { fileGB: 3.3, layers: 36, kvMBper1k: 64 }; // Qwen3.5-4B-ish

test('maxSystemPercent slider sets all caps', () => {
  const p = resolveProfile('balanced', { maxSystemPercent: 25 });
  assert.equal(p.cpuPercent, 25); assert.equal(p.gpuPercent, 25);
  assert.ok(p.ramPercent > 25 && p.dutyCycle < 1);
});
test('caps clamp to sane ranges', () => {
  const p = resolveProfile('max', { cpuPercent: 500, ctxCap: 10 });
  assert.equal(p.cpuPercent, 100); assert.equal(p.ctxCap, 1024);
});
test('game detection: known, user list, heuristic, false positives', () => {
  assert.equal(detectGame({ foregroundProcess: 'Darktide.exe' }).gaming, true);
  assert.equal(detectGame({ foregroundProcess: 'MyIndieGame' }, ['myindie']).confidence, 'user-list');
  assert.equal(detectGame({ foregroundProcess: 'game.bin', fullscreen: true, gpuPercent: 80 }).gaming, true);
  assert.equal(detectGame({ foregroundProcess: 'chrome.exe', fullscreen: true, gpuPercent: 90 }).gaming, false);
  assert.equal(detectGame({ foregroundProcess: 'Code.exe' }).gaming, false);
});
test('gaming auto-profile caps threads and reserves cores', () => {
  const plan = planResources({ hw, model, telemetry: { foregroundProcess: 'Darktide.exe' } });
  assert.equal(plan.profile, 'gaming');
  assert.ok(plan.llama.threads <= 3, `threads ${plan.llama.threads}`);
  assert.equal(plan.process.reserveCores, 2);
  assert.equal(plan.process.priority, 'below-normal');
  assert.ok(plan.llama.ngl <= Math.ceil(36 * 0.2));
});
test('max profile is not overridden by game detection', () => {
  const plan = planResources({ profile: 'max', hw, model, telemetry: { foregroundProcess: 'Darktide.exe' } });
  assert.equal(plan.profile, 'max'); assert.ok(plan.llama.threads >= 10);
});
test('VRAM cap limits gpu layers for big model', () => {
  const big = { fileGB: 14.2, layers: 48, kvMBper1k: 96 };
  const plan = planResources({ profile: 'balanced', hw, model: big });
  assert.ok(plan.footprint.vramGB <= plan.budgetsGB.vram + 0.01);
  assert.ok(plan.llama.ngl < 48);
});
test('integrated GPU: CPU-only, RAM budget checked', () => {
  const plan = planResources({ hw: { cpuCores: 12, ramGB: 16, vramGB: 0 }, model });
  assert.equal(plan.llama.ngl, 0); assert.equal(plan.fits, true);
});
test('RAM pressure and battery saver shrink context + duty cycle', () => {
  const plan = planResources({ profile: 'max', hw, model, telemetry: { ramUsedPercent: 92, batterySaver: true, thermalThrottle: true } });
  assert.ok(plan.llama.ctxSize <= 4096); assert.ok(plan.process.dutyCycle <= 0.4);
});
test('footprint grows with context and gpu fraction', () => {
  assert.ok(estimateFootprint(model, 16384, 0).ramGB > estimateFootprint(model, 4096, 0).ramGB);
  assert.ok(estimateFootprint(model, 8192, 36).vramGB > estimateFootprint(model, 8192, 0).vramGB);
});
test('llama args mirror plan fields', () => {
  const plan = planResources({ hw, model });
  assert.ok(plan.llama.args.includes('-ngl')); assert.ok(plan.llama.args.includes(String(plan.llama.ctxSize)));
});
test('governor hysteresis: no flap, switches after confirm+cooldown', () => {
  const g = new Governor({ confirmSamples: 3, cooldownMs: 1000 });
  const idle = { hw, model, telemetry: {} };
  const game = { hw, model, telemetry: { foregroundProcess: 'Darktide.exe' } };
  assert.equal(g.update(idle, 0).action, 'restart');
  assert.equal(g.update(game, 100).action, 'keep');       // 1 sample, cooldown
  assert.equal(g.update(game, 2000).action, 'keep');      // 2 samples
  const sw = g.update(game, 3000);                        // 3rd + cooldown passed
  assert.equal(sw.action, 'restart'); assert.equal(sw.plan.profile, 'gaming');
  assert.equal(g.update(game, 4000).action, 'keep');
});
test('oversized model warns instead of pretending to fit', () => {
  const plan = planResources({ profile: 'gaming', hw: { cpuCores: 4, ramGB: 8, vramGB: 0 },
    model: { fileGB: 19, layers: 48, kvMBper1k: 128 } });
  assert.equal(plan.fits, false);
  assert.ok(plan.reasons.some(r => r.includes('WARNING')));
});
