// Valley on-device GPU inference router (2026 AD). Policy only: real
// runtimes (llama.cpp Vulkan/SYCL/CUDA/Metal, ONNX Runtime, OpenVINO,
// WebGPU) plug in behind this decision layer. Never hand-roll kernels.
export const PROFILES = {
  'pink-asus':   { label:'ASUS E410MA pink, Celeron N4020, UHD 600', ramGB:4,  gpu:'intel-gen9',  eu:12, shared:true,  fanless:true,  tier:'floor' },
  'spin-511':    { label:'Acer Spin 511 MAGOLOR, N5100, UHD',       ramGB:8,  gpu:'intel-gen11', eu:16, shared:true,  fanless:true,  tier:'golden-cheap' },
  'thinkpad-t480':{label:'ThinkPad T480, i5-8250U, UHD 620',        ramGB:16, gpu:'intel-gen9',  eu:24, shared:true,  fanless:false, tier:'golden-standard' },
  'mba-2017':    { label:'MacBook Air 2017, HD 6000',               ramGB:8,  gpu:'intel-gen8',  eu:24, shared:true,  fanless:false, tier:'golden-mac' },
  'framework':   { label:'Framework, Iris Xe / AMD RDNA',           ramGB:16, gpu:'modern-igpu', eu:96, shared:true,  fanless:false, tier:'deluxe' },
  'matt-pc':     { label:'matt-pc, RTX 3060 (build farm, not ValleyBook)', ramGB:32, gpu:'nvidia-cuda', eu:0, shared:false, fanless:false, tier:'house' },
};
export const TASKS = {
  llmChat:    { kind:'llm',        latency:'interactive', gpuAffinity:0.5 },
  llmPrompt:  { kind:'llm',        latency:'interactive', gpuAffinity:0.9 }, // prefill is parallel: GPU shines
  stt:        { kind:'stt',        latency:'realtime',    gpuAffinity:0.6 },
  tts:        { kind:'tts',        latency:'realtime',    gpuAffinity:0.4 },
  embeddings: { kind:'embeddings', latency:'batch',       gpuAffinity:1.0 },
  vision:     { kind:'vision',     latency:'interactive', gpuAffinity:1.0 },
  upscale:    { kind:'vision',     latency:'batch',       gpuAffinity:1.0 },
  swarmJob:   { kind:'batch',      latency:'batch',       gpuAffinity:1.0 },
};
export const PRIORITY = { voice:0, render:1, llmChat:2, vision:3, embeddings:4, swarmJob:5 };
const BACKEND = { 'intel-gen8':'vulkan-or-rusticl-probe', 'intel-gen9':'vulkan-or-openvino-probe',
  'intel-gen11':'vulkan', 'modern-igpu':'vulkan', 'nvidia-cuda':'cuda' };

// Memory budget: iGPU shares system RAM, there is no separate VRAM.
// Reserve OS + Valley render + browser; the model gets what is left.
export function modelBudgetGB(profile) {
  const reserve = profile.ramGB <= 4 ? 2.2 : profile.ramGB <= 8 ? 3.0 : 4.0;
  return Math.max(0, +(profile.ramGB - reserve).toFixed(1));
}
export function fitsModel(profile, modelGB, kvGB = 0.3) {
  return modelGB + kvGB <= modelBudgetGB(profile);
}
// Benchmark decides, never marketing. GPU must win by >=15% on the real
// device+driver+model, else CPU (simpler, cooler, no driver-crash risk).
export function chooseEngine({ cpuTokS, gpuTokS, thermalHeadroom = true }) {
  if (!gpuTokS || !thermalHeadroom) return 'cpu';
  return gpuTokS >= cpuTokS * 1.15 ? 'gpu' : 'cpu';
}
export function route({ profile, task, plugged = true, batteryPct = 100,
                        thermal = 'ok', benchmark = null, session = 'user' }) {
  const p = PROFILES[profile]; if (!p) throw new Error('unknown profile');
  const t = TASKS[task]; if (!t) throw new Error('unknown task');
  const backend = BACKEND[p.gpu];
  const base = { profile, task, backend, budgetGB: modelBudgetGB(p), session };
  // Guest/Public: capped local inference, never vault, lowest priority.
  if (session === 'guest' && task === 'swarmJob')
    return { ...base, engine:'none', reason:'guest never runs or earns swarm jobs' };
  if (thermal === 'hot')
    return { ...base, engine:'cpu', offload:0, reason:'thermal limit: GPU rests, Valley keeps talking on CPU' };
  if (!plugged && batteryPct < 25 && t.latency === 'batch')
    return { ...base, engine:'defer', reason:'low battery: batch GPU work waits for charger' };
  if (benchmark) {
    const e = chooseEngine(benchmark);
    return { ...base, engine:e, offload: e === 'gpu' ? 1 : 0,
             reason:`measured on this device: cpu ${benchmark.cpuTokS} vs gpu ${benchmark.gpuTokS} tok/s` };
  }
  // No benchmark yet: conservative defaults per tier, probe at first boot.
  if (p.tier === 'floor')
    return t.gpuAffinity >= 0.9
      ? { ...base, engine:'gpu-probe', offload:0.5, reason:'floor iGPU: GPU only for parallel work (prefill/embeddings/vision), benchmark first' }
      : { ...base, engine:'cpu', offload:0, reason:'floor iGPU shares 4GB: CPU wins small-model decode until benchmark proves otherwise' };
  if (p.gpu === 'nvidia-cuda')
    return { ...base, engine:'gpu', offload:1, reason:'discrete GPU, dedicated VRAM' };
  return { ...base, engine: t.gpuAffinity >= 0.5 ? 'gpu' : 'cpu',
           offload: t.gpuAffinity >= 0.5 ? 1 : 0,
           reason:'golden/deluxe iGPU default, first-boot benchmark can override' };
}
// Arbitration: voice and Valley rendering always win the GPU.
export function canRunConcurrent(running, next) {
  if (PRIORITY[next] <= 1) return true;               // voice/render preempt
  if (running.includes('voice') && next === 'swarmJob') return false;
  return !running.includes(next);
}
export function crashPolicy(crashes) {
  return crashes >= 2
    ? { engine:'cpu', blacklistGpu:true, reason:'GPU driver crashed twice: CPU-only until driver update, Valley never dies with the driver' }
    : { engine:'gpu-retry-once', blacklistGpu:false, reason:'restart runtime once, watchdog' };
}
