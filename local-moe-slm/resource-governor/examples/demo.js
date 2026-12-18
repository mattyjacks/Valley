import { planResources } from '../src/governor.js';
const hw = { cpuCores: 12, ramGB: 16, vramGB: 8 };
const model = { fileGB: 3.3, layers: 36, kvMBper1k: 64 };
for (const [label, input] of [
  ['Balanced idle', { hw, model }],
  ['Gaming (Darktide foreground)', { hw, model, telemetry: { foregroundProcess: 'Darktide.exe', fullscreen: true, gpuPercent: 85 } }],
  ['Custom slider 15%', { hw, model, overrides: { maxSystemPercent: 15 } }],
  ['Max, Samsung integrated', { profile: 'max', hw: { cpuCores: 12, ramGB: 16, vramGB: 0 }, model }],
]) {
  const p = planResources(input);
  console.log(`\n${label}: profile=${p.profile} threads=${p.llama.threads} ngl=${p.llama.ngl}/${model.layers} ctx=${p.llama.ctxSize} duty=${p.process.dutyCycle} priority=${p.process.priority}`);
  console.log(`  footprint RAM ${p.footprint.ramGB}GB/${p.budgetsGB.ram}GB  VRAM ${p.footprint.vramGB}GB/${p.budgetsGB.vram}GB  fits=${p.fits}`);
  p.reasons.forEach(r => console.log('  -', r));
}
