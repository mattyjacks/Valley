# Valley GPU inference on the device (2026 AD)
Matt Dec 20 2026, after offline local Valley: "I would also like to do GPU inference on the device."

Local batch only: nothing installed, no model downloaded, nothing deployed. 16/16 tests pass.

## Honest headline
Yes, and Valley uses the GPU where it actually wins, measured on that
exact machine, never assumed. Every ValleyBook GPU is an integrated GPU
sharing system RAM: there is no separate VRAM, and on the 4GB pink ASUS
the UHD 600 is weak enough that CPU often wins small-model chat decode.
GPU wins parallel work: prompt prefill, embeddings, vision, upscale,
batch. So the router benchmarks first boot and per model, then routes
per task. GPU must beat CPU by 15%+ or CPU runs it: cooler, simpler,
no driver-crash risk.

## Per hardware
- Pink ASUS E410MA (N4020, UHD 600 12EU, 4GB, fanless): CPU default for
  chat decode/STT/TTS; GPU-probe for embeddings/vision/prefill. Model
  budget 1.8GB after OS+Valley reserve. Small quantized model only.
- Acer Spin 511 MAGOLOR (N5100, 8GB): GPU default affinity tasks,
  benchmark can override. Mid model.
- ThinkPad T480 (UHD 620, 16GB): GPU, 7B-class quantized fits.
- MacBook Air 2017 (HD 6000): probe Vulkan/rusticl, CPU fallback honest.
- Framework (Iris Xe / AMD RDNA): GPU strong, bigger local model, 3D +
  inference arbitration matters most here.
- matt-pc RTX 3060: CUDA, house build farm/swarm, not a ValleyBook.

## Runtimes (proven, never hand-rolled kernels)
- LLM: llama.cpp GGUF, Vulkan backend cross-vendor default, SYCL/
  OpenVINO on Intel where it benchmarks faster, CUDA NVIDIA, Metal
  Apple later. Partial layer offload (-ngl auto) so a model bigger
  than the GPU budget still runs split CPU+GPU instead of failing.
- STT/TTS/embeddings/vision: ONNX Runtime (OpenVINO / WebGPU /
  CoreML / DirectML providers), Moonshine + Kokoro already the picks.
- Browser/Commander: WebGPU (Transformers.js class) where available,
  WebGL/CPU fallback, same router policy.
- Model packs signed + hash-pinned on installer/Stick, swap via Stick,
  license checked per model. One copy in unified memory where the
  runtime allows; never load CPU and GPU copies of the same weights
  on 4GB.

## Arbitration, thermal, battery, crashes
Priority: voice > Valley rendering (2D morphs/dance/3D FPS floor) >
chat LLM > vision > embeddings > swarm batch. Voice/render preempt;
swarm yields. Hot = GPU rests, CPU keeps Valley talking. Low battery
unplugged = batch GPU defers to charger; plugged = full speed.
Electricity time-of-use rules from the swarm packet apply to batch.
GPU driver crash: watchdog restarts runtime once; twice = GPU
blacklisted CPU-only until driver update. Valley never dies with the
driver, never OOM-crashes: model-fit check refuses oversize with a
smaller-quant offer instead.

## Guest + privacy + swarm
Guest/Public session: capped small-model local inference offline, no
vault, no swarm earning, lowest GPU priority; signing in as a user
lifts the cap to that shard's setting. Inference is local: nothing
leaves the machine offline, same LUKS shard rules. Swarm GPU jobs are
opt-in consent only, signed sandboxed jobs, caps + credits, never
user-shard/vault data, electricity-aware.

## Benchmark harness (the proof)
First boot + each model install + driver update: 60-second measured
run (prompt tok/s, decode tok/s, STT latency, embedding throughput,
thermal slope), cached per hardware+driver+model hash, shown in
Settings in plain language: "Valley brain: GPU, 14 tok/s" or "CPU,
faster on this machine". Re-test button. No benchmark, no GPU claim
in marketing copy for that board.

Gates: Matt batch go; runtime bake-in installer/Stick (size vs 8GB);
pink ASUS + Spin 511 + T480 real benchmarks tok/s + thermals +
driver stability; model license/quality per tier; WebGPU browser QC;
swarm GPU consent/credits counsel. No install/deploy.
