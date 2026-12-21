import assert from 'node:assert';
import { PROFILES, route, fitsModel, modelBudgetGB, chooseEngine, canRunConcurrent, crashPolicy } from '../src/gpu.mjs';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// floor honesty
ok(route({profile:'pink-asus',task:'llmChat'}).engine === 'cpu', 'pink decode CPU default');
ok(route({profile:'pink-asus',task:'embeddings'}).engine === 'gpu-probe', 'pink embeddings GPU probe');
ok(modelBudgetGB(PROFILES['pink-asus']) === 1.8, '4GB budget 1.8GB');
ok(fitsModel(PROFILES['pink-asus'], 1.2), 'small quant fits pink');
ok(!fitsModel(PROFILES['pink-asus'], 4.5), 'big model refused pink, no OOM crash');
ok(fitsModel(PROFILES['thinkpad-t480'], 7), '7B-class fits T480');
// benchmark decides
ok(chooseEngine({cpuTokS:10,gpuTokS:11}) === 'cpu', 'GPU must win 15%');
ok(chooseEngine({cpuTokS:10,gpuTokS:14}) === 'gpu', 'clear GPU win used');
ok(route({profile:'spin-511',task:'llmChat',benchmark:{cpuTokS:12,gpuTokS:9}}).engine === 'cpu', 'benchmark overrides default');
// thermal / battery / guest
ok(route({profile:'framework',task:'llmChat',thermal:'hot'}).engine === 'cpu', 'hot = CPU, keep talking');
ok(route({profile:'spin-511',task:'embeddings',plugged:false,batteryPct:10}).engine === 'defer', 'batch waits for charger');
ok(route({profile:'spin-511',task:'swarmJob',session:'guest'}).engine === 'none', 'guest no swarm');
ok(route({profile:'matt-pc',task:'llmChat'}).backend === 'cuda', 'house CUDA');
// arbitration + crash
ok(canRunConcurrent(['swarmJob'],'voice'), 'voice preempts');
ok(!canRunConcurrent(['voice'],'swarmJob'), 'swarm yields to voice');
ok(crashPolicy(2).blacklistGpu, 'driver crash x2 = CPU-only');
console.log(`${n}/${n} pass`);
