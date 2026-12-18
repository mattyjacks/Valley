# Valley Forever — Local Small / MoE Language Models
**Research date:** 17 Dec 2026 · **Scope:** local PC companion, steerable persona, tool/JSON use. No downloads/installs performed.

## Bottom line

**Ship an auto-detecting ladder, not one model.**

| Tier | Default pick | Why |
|---|---|---|
| **Unknown / Samsung spare laptop, 12 CPU + iGPU, RAM unknown** | Probe RAM first. **Qwen3.5-4B Q4** if ≥8 GB free RAM; **Gemma 4 E2B QAT / Ministral 3 3B** if tighter | Fast enough on CPU, Apache-2.0, tool-capable, leaves RAM for app/avatar/TTS. Do **not** default to a 30B MoE here: active params are small, but *all* experts must be resident. |
| **Typical PC, 16 GB RAM, no GPU** | **Qwen3.5-4B Q4 for latency**; offer **Qwen3.5-9B Q4 (6.6 GB Ollama)** as Quality mode | 9B fits RAM, but dense-9B CPU decode + prefill will feel slower in voice chat. Cap context 16–32K regardless of advertised 256K. |
| **32 GB RAM and/or 8 GB VRAM** | **Ministral 3 14B Q4 (9.1 GB)** or **Qwen3.5-9B**; on 8 GB VRAM, 9B/14B partly offloads | Better persona/tool adherence without MoE memory cliff. |
| **32 GB RAM + 16 GB VRAM** | **Gemma 4 26B-A4B QAT (~14.2 GB GGUF; Ollama tag 16–19 GB)** *or* **gpt-oss-20b MXFP4 (~12.8 GiB)** | True MoE speed/quality sweet spot that actually fits. Qwen3-30B-A3B Q4 (~17.3–19 GB) and Qwen3.5-35B-A3B (~22–24 GB Ollama) need offload on 16 GB VRAM. |
| **32 GB RAM, CPU-only, quality > latency** | **Qwen3-30B-A3B-Instruct-2507 Q4** or Gemma 4 26B-A4B, context 16–32K | MoE decode reads ~3–4B active/token, but weights + KV + OS/app must fit RAM with headroom; expect slow prefill on long prompts. |

**Single safest default if forced to name one:** **Qwen3.5-4B (Q4_K_M, Apache-2.0)** for the installer, with one-tap upgrade to 9B / Gemma 4 26B-A4B after hardware detection. It is not MoE — no small, modern, long-context MoE beats a good 4B dense model on an unknown laptop, because MoE saves compute, not memory.

> **Steerability note:** MoE ≠ steerable persona. Expert routing is not a reliable personality dial. Steer Valley with: (1) versioned system/persona prompt, (2) retrieved memory, (3) separate low-temperature tool calls vs. warmer chat calls, (4) JSON-Schema/grammar-constrained decoding + validator + retry, (5) optional LoRA later. Never let the model free-form tool JSON.

## Uncertainty / date warning
Search results dated Nov–Dec 2026 show a generational shift beyond the originally named models: **Qwen3.5 (Feb 2026), Qwen3.6/3.8, Gemma 4 (Apr 2026), Ministral 3 (Dec 2025)**. Several sources are secondary guides checked Nov/Dec 2026, and sizes conflict because Ollama tags may bundle vision projectors while GGUF repos are text-only. Treat exact GB and “newest” claims as **verify-at-pin-time**: pin exact repo + revision + SHA256 in the installer manifest, re-check license file in that repo, and benchmark on the actual Samsung laptop. Do not auto-pull `latest`.

## Comparison table
Q4 = Q4_K_M GGUF/Ollama default unless noted. RAM/VRAM needed ≈ file + KV cache + runtime/OS headroom; long context can exceed weights. Context = advertised/native, not recommended local setting (use 8–32K).

| Model | Total / active | Type | License / commercial | Q4 size | Context | Tool / JSON | Ollama / LM Studio |
|---|---|---|---|---|---|---|---|
| **Qwen3.5-4B** | ~4–4.7B / all | Dense hybrid (Gated DeltaNet+attn), vision | Apache-2.0 ✅ | 3.3 GB Ollama; ~2.6 GB text GGUF reported | 256K | Good; native tools. Smaller = more wrong-value errors | `qwen3.5:4b`; GGUF in LM Studio |
| **Qwen3.5-9B** | ~9–9.7B / all | Dense hybrid, vision | Apache-2.0 ✅ | 6.6 GB Ollama; ~5.3 GB text GGUF reported | 256K | Good, better reasoning than 4B | `qwen3.5:9b` (default tag); LM Studio GGUF |
| **Qwen3.5-35B-A3B** (also Qwen3.6-35B-A3B reported) | 35–36B / ~3B | **MoE**, 256 experts, 8/token | Apache-2.0 ✅ | ~21 GB GGUF; 22–24 GB Ollama | 256K | Reported reliable; agentic post-training | `qwen3.5:35b`; LM Studio GGUF |
| **Qwen3-4B-Instruct-2507** | 4B / all | Dense | Apache-2.0 ✅ | 2.5 GB | 256K (2507) | Measured ~85.9% overall in one BFCL-v3 subset test, ≈14B; real-world requests 67–74% | `qwen3:4b`; LM Studio |
| **Qwen3-8B / 14B** | 8.2B / 14.8B, all | Dense | Apache-2.0 ✅ | 5.2 / 9.3 GB | 40K Ollama label (32K native, YaRN to 128K orig.) | Tools+thinking badges; 8B measured worse than 4B/14B in above test | `qwen3:8b`, `qwen3:14b`; LM Studio |
| **Qwen3-30B-A3B / Instruct-2507** | 30.5B / 3.3B | **MoE**, 128 experts, 8/token | Apache-2.0 ✅ | 17.3 GiB Q4_K_M; 19 GB Ollama | Orig. 32K native/128K YaRN; 2507 256K | Strong; thinking/non-thinking split in 2507 — pick Instruct for companion latency | `qwen3:30b`; LM Studio |
| **Gemma 4 E2B / E4B** | 2.3B eff. (5.1B w/embed) / 4.5B eff. (8B w/embed) | Dense, per-layer embeddings, text+image+audio | **Apache-2.0 ✅** (Gemma 4 dropped custom terms) | QAT GGUF 2.62 / 4.22 GB; Ollama 4.6 / 6.6 GB | 128K | Agentic/function-calling claimed; verify in own eval — embedding tables inflate file vs “effective” params | `gemma4:e2b`, `gemma4:e4b`; LM Studio lists all sizes |
| **Gemma 4 26B-A4B** | 25.2B / 3.8B | **MoE**, 128 experts, 8+1 shared, vision | Apache-2.0 ✅ | QAT ~14.2 GB; Ollama 16–19 GB | 256K | Designed for agents/coding per guides; needs own tool eval | `gemma4:26b`; LM Studio |
| **Gemma 3 4B/12B/27B** | 4/12/27B, all | Dense, vision | **Gemma Terms, NOT Apache** — commercial allowed with conditions ⚠️ | ~3 / ~8 / ~17 GB approx. | 128K (1B: 32K) | Base tool-calling weak enough that community tool fine-tunes exist; prefer Gemma 4 | `gemma3:4b/12b/27b`; LM Studio |
| **Llama 3.2 3B / 3.1 8B** | 3.21B / 8.03B, all | Dense | **Llama Community License** — commercial ✅ under 700M MAU, attribution/conditions ⚠️ | ~2.0 / ~4.9 GB | 128K | BFCL v2 ~67 both (Meta cards via secondary); huge ecosystem, dated knowledge (Dec 2023 cutoff) | `llama3.2`, `llama3.1`; LM Studio |
| **DeepSeek-R1 distills 7B/8B/14B** | 7/8/14B, all | Dense reasoning distills (Qwen/Llama bases), **not MoE** | MIT for DeepSeek part; Qwen bases Apache-2.0, Llama bases Llama license ⚠️ check tag | 4.7 / 5.2 / 9.0 GB | 128K | Reasoning-first, verbose `<think>`; poor default companion/tool model — latency + format risk | `deepseek-r1:7b/8b/14b`; LM Studio GGUF |
| **Phi-4-mini 3.8B / Phi-4 14B** | 3.8B / 14.4B, all | Dense | MIT ✅ | 2.5 / 9.1 GB | 128K / **16K only** | Mini: tools badge ✅. 14B: **no native tool calling** in Ollama ❌ | `phi4-mini`, `phi4`; LM Studio GGUF |
| **Ministral 3 3B/8B/14B** | 3.4+0.4V / 8.4+0.4V / 13.5+0.4V B, all | Dense, vision | Apache-2.0 ✅ (unlike old Ministral 8B MRL) | Ollama 3.0 / 6.0 / 9.1 GB; official GGUF Q4 8B 5.2, 14B 8.2 GB +0.86 mmproj | 256K | Native function calling + JSON output, strong system-prompt adherence claimed — **best steerability candidate to A/B vs Qwen** | `ministral-3:3b/8b/14b`; official GGUF for LM Studio |
| **Mistral Small 3.1/3.2 24B** | 24B / all | Dense, vision | Apache-2.0 ✅ | 13.3 GiB Q4_K_M; 14.4 GiB Ollama | 128K | Function calling improved in 3.2; heavy KV at long context | `mistral-small3.1:24b` etc.; LM Studio |
| **Mixtral 8x7B** | 46.7B / 12.9B | **MoE**, 8 experts | Apache-2.0 ✅ | ~26–30.5 GB reported | 32K | Dated (Dec 2023); active params too high for CPU companion. Skip. | `mixtral`; LM Studio |
| **OLMoE-1B-7B** | 6.92B / 1–1.3B | **MoE**, 64 experts, 8/token | Apache-2.0 ✅, fully open | Q4_K_M ~3.9–4.21 GB; ~5.1 GB with context/overhead | **4K only ❌** | No strong native tool story found; context kills companion memory/persona. Research curiosity only. | Via HF GGUF in Ollama/LM Studio, no simple library tag found |
| **gpt-oss-20b** (bonus, fits brief) | 20.9B / 3.6B | **MoE**, 32 experts, 4/token, native MXFP4 | Apache-2.0 ✅ | 12.8 GiB native; Q4_K_M GGUF 10.8 GiB reported | 128K | Native function calling + structured outputs, adjustable reasoning effort; **harmony format required** — template bugs = broken output | `gpt-oss:20b`; LM Studio `lms get openai/gpt-oss-20b` |

## Hardware tiers in detail

### A. Samsung spare laptop — 12 CPUs, integrated graphics, RAM unknown
- First action in installer/support flow: detect total/free RAM, CPU model/AVX2/AVX-512, iGPU shared-memory behavior. “12 CPUs” may mean threads; do not assume performance.
- **8 GB RAM:** Gemma 4 E2B QAT (2.62 GB) or Ministral 3 3B (3.0 GB) or Qwen3.5-4B, context 8K, Q4. Expect companion + OS + browser/avatar to contend.
- **16 GB RAM:** Qwen3.5-4B default, 9B optional; context 16K. iGPU offload via Vulkan may help or hurt — benchmark, don't assume.
- **32 GB RAM:** Gemma 4 26B-A4B QAT / Qwen3-30B-A3B become viable CPU MoE hosts, context 16–32K, but prefill latency on long memory prompts is the risk. Keep persona+memory prompt short; summarize aggressively.
- Always-on host consideration: heat/fan, sleep settings, and memory headroom matter more than peak tok/s. Leave ≥25% RAM free.

### B. Typical PC — 16 GB RAM, no GPU
Default Qwen3.5-4B Q4, 16K context. Quality toggle Qwen3.5-9B or Ministral 3 8B (6.0 GB). A 30B-A3B Q4 file alone (~17–19 GB) exceeds RAM — **not viable** without swap thrash. OLMoE fits but 4K context disqualifies it.

### C. 32 GB RAM / 8–16 GB VRAM
- **8 GB VRAM:** Qwen3.5-9B Q4 (6.6 GB, short context) or Ministral 3 8B; 14B models partially offload to RAM — acceptable with 32 GB system RAM.
- **16 GB VRAM:** Gemma 4 26B-A4B QAT (~14.2 GB, modest context) or gpt-oss-20b (12.8 GiB, comfortable). Qwen3-30B-A3B (17.3–19 GB) and Qwen3.5-35B-A3B (22–24 GB) spill to RAM; MoE expert offload (`--n-cpu-moe` in llama.cpp) can work but must be benchmarked.
- Set context explicitly: Ollama defaults to ~4K under 24 GiB VRAM per multiple guides — a companion that silently forgets at 4K will look broken. Ship `num_ctx` in the app config, not user settings.

## Tool-calling / JSON reliability — engineering rules
1. **Constrained decoding is the reliability layer, not the prompt.** Ollama `format` accepts JSON Schema; llama.cpp/LM Studio support grammar/JSON-Schema sampling. This guarantees syntax, not correct values.
2. Evidence that size ≠ tool reliability: in one Oct 2026 BFCL-v3 subset test, Qwen3-4B-Instruct-2507 Q4 scored 85.9% overall vs 14B 85.1% and 8B 83.0%; real-world requests dropped to ~67–74%; schema failures were <2/1000 — **wrong values in valid JSON are the danger**. Validate semantics, confirm destructive actions, cap tool count per turn.
3. Keep tool schemas small (≤8 tools/turn), flat arguments, enums over free text, temperature 0–0.2 for tool turns.
4. Reasoning models (DeepSeek-R1 distills, thinking modes) burn context/latency before acting — use non-thinking/Instruct variants for companion chat; reserve thinking for explicit “think hard” mode.
5. Build a 100-case Valley eval (persona adherence, memory recall, tool choice, no-call cases, JSON validity, latency on Samsung laptop) and gate model upgrades on it. Vendor/guide claims above are not a substitute.

## Licensing shortlist for a commercial companion
- **Cleanest:** Apache-2.0 (Qwen3/3.5, Gemma 4, Ministral 3, Mistral Small, Mixtral, OLMoE, gpt-oss) and MIT (Phi-4, DeepSeek's own contribution).
- **Usable with counsel/attribution check:** Llama Community License, Gemma 3 Terms, Llama-based DeepSeek distills, old Ministral 8B (MRL — avoid).
- Ship license/NOTICE files with weights; record exact model revision per install.

## Recommended A/B test (before committing)
On the actual Samsung laptop + one 16 GB PC + one 16 GB-VRAM PC, test at Q4, 16K context:
1. Qwen3.5-4B · 2. Ministral 3 8B · 3. Gemma 4 E4B QAT · 4. (VRAM tier) Gemma 4 26B-A4B QAT vs gpt-oss-20b.
Measure: time-to-first-token, decode tok/s, RAM peak, persona adherence after 30 turns, tool/JSON eval, thermal throttling over 30 min.

## Sources (accessed 17 Dec 2026; secondary guides noted in text)
- Qwen3-30B-A3B specs/Q4/VRAM: https://studiotvai.com/vram-requirements/qwen3-30b-a3b · https://aihubhq.com/local-llms/qwen3-30b-a3b/
- Qwen family sizes/licenses/Ollama: https://webdiga.com/run-qwen-locally/ · https://bestllmfor.com/guide/qwen3-ollama-benchmark-local/ · https://localaimaster.com/blog/qwen3-5-local-setup · https://www.aidevops.us/qwen/
- Gemma 4: https://freakyjolly.com/run-gemma-4-locally/ · https://refusalrate.com/gemma-4-local · https://aliteq.com/run-gemma-4-locally · https://huggingface.co/Xylolabs/gemma-4-26B-A4B-it-GGUF
- Gemma 3 license/context: https://www.hivebook.wiki/wiki/gemma-3-google-s-open-multimodal-model-family-1b-27b · https://localaimaster.com/blog/gemma-local-setup-guide
- Llama: https://rankllms.com/compare/llama-3-1-8b-vs-llama-3-2-3b/ · https://www.aidevops.us/llama/
- DeepSeek distills: https://ollama.com/library/deepseek-r1:8b-0528-qwen3-q4_K_M · https://docs.tokios.com/models/deepseek-r1
- Phi-4: https://refusalrate.com/phi-4-ollama · https://forgepc.co.uk/how-to/how-to-run-phi-4-locally
- Mistral/Ministral/Mixtral: https://ollama.com/library/ministral-3 · https://forgepc.co.uk/how-to/how-to-run-ministral-3-locally · https://studiotvai.com/vram-requirements/mistral-small-3-1-24b · https://research.strata2signal.com/a-short-history-of-mistral/index.html
- OLMoE: https://selfhost.directory/models/allenai/olmoe-1b-7b-0125 · https://openmodeldrops.com/models/allenai/OLMoE-1B-7B-0924/
- gpt-oss-20b: https://github.com/openai/gpt-oss · https://studiotvai.com/vram-requirements/gpt-oss-20b
- Tool reliability / constrained JSON: https://sbeconis.com/lab/tool-calling/ · https://www.promptquorum.com/prompt-bites/best-structured-json-output-local-llm · https://intelligibberish.com/articles/local-llm-structured-output-and-tool-use/
