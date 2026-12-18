# Valley Forever — Resource Governor

Dec 17, 2026. Matthew's ask: *"the SLM when it's running on my computer to
automatically keep max system resources at a certain percentage, so I can play
video games while it's running in the background."*

**Prototype: zero-dep Node, 12/12 tests pass** (`npm test`), demo `npm run demo`.
No installs/downloads. Pure decision logic in `src/governor.js`; thin per-OS
adapters (below) enforce the plan. Companion: `../steerability-routing.md`.

## 1. The one slider + three profiles

User-facing: **"Max system resources: [25]%"** (`maxSystemPercent`) plus
Gaming / Balanced / Max presets. The slider sets CPU% and GPU% directly,
RAM% = slider+10, VRAM% = slider+5, duty cycle scales with it. Advanced users
can override each cap individually.

| Profile | CPU | GPU | RAM | VRAM | Context cap | Priority | Reserved cores | Duty cycle |
|---|---:|---:|---:|---:|---:|---|---:|---:|
| **Gaming** | 25% | 20% | 35% | 30% | 8K | below-normal | 2 | 0.50 |
| **Balanced** | 50% | 50% | 60% | 60% | 16K | normal | 1 | 0.85 |
| **Max** | 90% | 95% | 85% | 90% | 32K | above-normal | 0 | 1.00 |

Example (12 cores / 16 GB / 8 GB VRAM, Qwen3.5-4B Q4 3.3 GB, demo-verified):
Gaming → 2 threads, ngl 8/36, ctx 8192, RAM 3.31/5.6 GB, VRAM 1.2/2.4 GB.
Balanced → 5 threads, ngl 36/36, ctx 16384. Slider 15% → 1 thread, ngl 10.

## 2. How each cap is actually enforced (honest limits)

There is **no portable hard GPU-% limiter** and macOS has no hard CPU cap.
The governor therefore layers soft controls that compose to the target:

- **CPU%** → llama.cpp `-t` threads = usableCores × cap% (reserved cores stay
  free for the game/OS), `-tb` batch threads ≤ 2×. Plus OS enforcement:
  Windows Job Object `CpuRateControl` (hard %), Linux cgroup v2 `cpu.max`
  (hard), macOS `taskpolicy`/QoS background class (soft). Priority class:
  Windows `BELOW_NORMAL_PRIORITY_CLASS`, Linux `nice 10` (gaming) /
  `SCHED_IDLE` for background jobs, macOS `PRIO_DARWIN_BG`.
- **GPU%** → `-ngl` layer cap (gaming: layers × GPU%) + smaller `-b/-ub`
  batch (256/128) + **duty-cycle throttle**: the supervisor inserts sleeps
  between token batches so average GPU load ≈ dutyCycle. This is the only
  cross-vendor lever; NVIDIA `nvidia-smi -pl` power cap is an optional extra.
- **RAM%** → footprint estimate (weights off-GPU fraction + KV cache +
  0.35 GB overhead) must fit RAM×cap%; context auto-halves until it fits
  (floor 2K, then a loud WARNING to pick a smaller quant — never silent OOM).
  `mlock` OFF always: mmap lets the OS reclaim pages for the game.
  Hard backstop: Windows Job Object memory limit, Linux cgroup `memory.max`,
  macOS jetsam is not controllable — estimation + ctx shrink is the control.
- **VRAM%** → ngl decremented until estimated VRAM (GPU weights + GPU KV +
  overhead) fits VRAM×cap%. Integrated GPU (Samsung spare): ngl 0, RAM cap
  governs, CPU inference.
- **Context** → profile cap; halved at ≥85% system RAM used; ≤4K on battery
  saver. KV estimate uses per-model `kvMBper1k` (measure at install, pin in
  model manifest).
- **Thermal/battery** → duty cycle ≤0.4 on thermal throttle, ≤0.5 battery saver.

## 3. Game detection (auto-switch to Gaming)

Priority order, all local, no process-content inspection:
1. **User game list** (settings, substring match on foreground process).
2. **Known games/launchers** (Steam/Epic/Riot/Battle.net paths, title list).
3. **Heuristic**: fullscreen foreground + GPU ≥60%.
False-positive guard: browsers/editors/Discord/OBS/Valley itself never count.
Explicit **Max profile is never overridden** — Matthew's word beats detection.
Gaming profile pauses *heavy generation only*; chat stays responsive at the
capped rate, background jobs (summaries, embeddings) defer until game exit.

Telemetry sources per OS (adapter, ~2 s poll): Windows PDH counters +
`GetForegroundWindow`; Linux `/proc`, `nvidia-smi`/amdgpu sysfs, X11/Wayland
active-window (Wayland may need portal — fall back to GPU heuristic);
macOS `NSWorkspace.frontmostApplication`, `powermetrics` (needs sudo — use
IOKit GPU counters instead), `ProcessInfo.thermalState`.

## 4. Anti-flapping state machine

`Governor` class: profile switch requires **3 consecutive agreeing samples**
(~6 s) + **30 s cooldown** between restarts. Threads/priority/duty-cycle
apply **live** (no restart); `ngl`/context changes need a llama.cpp restart,
done between turns, never mid-generation — the conversation/KV summary is
preserved by the companion layer, only the engine reloads (~1–3 s, model
page-cached). Every decision returns human-readable `reasons[]` shown in UI
("game detected → gaming profile, 2/12 threads") — no silent throttling.

## 5. Config (`companion.json` excerpt)

```jsonc
"resources": {
  "profile": "balanced",          // gaming | balanced | max
  "maxSystemPercent": null,       // e.g. 25 = the one slider; null = profile caps
  "autoGaming": true,
  "userGames": ["Darktide"],
  "overrides": { "cpuPercent": null, "gpuPercent": null,
                 "ramPercent": null, "vramPercent": null, "ctxCap": null }
}
```
In-chat steering (zero-token): "gaming mode", "use at most 20 percent",
"max power" → profile/slider patch, echoed with undo, `--save` to persist.

## 6. Build order / approval gates

1. **G1** adapters: Windows Job Objects + PDH (matt-pc first), Linux cgroups.
2. **G2** macOS QoS adapter + telemetry; measure real `kvMBper1k` per model.
3. **G3** UI slider + reasons chip + game-list editor; A/B FPS impact test
   (game benchmark with/without companion at Gaming 25% — target <2% FPS loss,
   verify, don't claim until measured).
No model download/install/commit/deploy in this prototype.
