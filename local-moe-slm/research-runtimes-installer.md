# Valley Forever — Local LLM Runtimes & One-Paste Installer UX
**Date:** 2026-12-17 · **Scope:** Windows / Linux / macOS · NanoClaw-based companion · GiveGigs API key optional, never required for local
**Method:** Web-verified Dec 17, 2026 (secondary guides citing official docs/releases Oct–Dec 2026; re-pin versions/licenses at build time). No downloads/installs performed.

## TL;DR Recommendation

**Ship two layers, not seven runtimes:**

1. **Default bundled engine: `llama.cpp` (`llama-server` / `llama serve`)** — MIT, single-binary, GGUF, broadest GPU/CPU coverage, OpenAI-compatible, legally bundleable/redistributable in a commercial closed app (keep notices). This is the only runtime Valley Forever should *embed*.
2. **Optional detected engines: Ollama (MIT) + MLX on Apple Silicon** — if already installed, use them; offer one-click install of Ollama as the friendly fallback. Do **not** bundle LM Studio (proprietary, redistribution prohibited), KoboldCpp (AGPL-3.0 copyleft), GPT4All (MIT but stale since Feb 2025), or Jan (Apache-2.0, good app, but a whole competing desktop UI).
3. **Abstraction:** NanoClaw talks only to a local OpenAI-compatible `base_url` + model name. Runtime is swappable; routing (local vs GiveGigs cloud) is policy above it.

Why not Ollama as the embedded default? Ollama is excellent and MIT/bundleable, but it is a daemon+registry+updater with its own model store, port 11434, auto-update behavior, and cloud upsell surface. Embedding it means inheriting its lifecycle, telemetry/cloud prompts, and version drift. llama.cpp gives Valley full control of process, port, model file, checksum, and uninstall — exactly what a one-paste installer needs. Offer Ollama detection because many users (and NanoClaw forks) already have it.

---

## 1. Runtime Comparison (verified)

| Runtime | Install ease | OpenAI API | GPU/CPU per OS | Model mgmt | License / commercial / bundle? | Headless/service | Auto-update |
|---|---|---|---|---|---|---|---|
| **Ollama** | ★★★★★ One line: `curl -fsSL https://ollama.com/install.sh \| sh` (Mac/Linux), `irm https://ollama.com/install.ps1 \| iex` (Win); GUI installers; Win no-admin, ~4GB. Win10 22H2+, macOS 14+ | Yes `localhost:11434/v1` (subset) + native `/api/*` + Anthropic-compat `/v1/messages` | Win/Linux: NVIDIA CUDA (CC 5.0+, driver 550+/551.61 Win), AMD ROCm v7 + Vulkan fallback; Mac: Apple Silicon Metal (MLX auto for supported archs since v0.40), Intel Mac CPU-only; CPU fallback everywhere, partial offload | Built-in registry `ollama pull/run/list/rm`, Modelfile, content-addressed blobs in `~/.ollama` (`OLLAMA_MODELS`); imports GGUF via Modelfile (copies) | **MIT** — use/modify/redistribute/embed commercially, keep notice. Models separate licenses. Cloud tier separate terms | Yes — daemon-first, `ollama serve`, Linux systemd via installer, Docker `ollama/ollama` (no GPU in Docker Desktop Mac) | Mac/Win app self-updates; Linux re-run install script |
| **LM Studio** | ★★★★☆ GUI installer lmstudio.ai/download; headless `llmster`: `curl -fsSL https://lmstudio.ai/install.sh \| bash` / `irm https://lmstudio.ai/install.ps1 \| iex`, then `lms daemon up; lms server start`. macOS 14+ Apple Silicon only (no Intel), Win x64 AVX2 or ARM Snapdragon, Linux Ubuntu 20.04+ AppImage/.deb; 16GB RAM rec. | Yes `localhost:1234/v1` (`/models, /chat/completions, /completions, /embeddings, /responses`) + Anthropic `/v1/messages` + own REST; optional auth token | llama.cpp GGUF (CUDA/Vulkan/Metal) + MLX engine on Apple Silicon; CPU fallback | Best-in-class GUI catalog (HF), `~/.lmstudio/models/`, `lms` CLI (MIT), TS/Python SDKs | **Proprietary** (Element Labs). Free personal + internal business since Jul 8, 2025; **no resale/redistribution/embedding** — building into a sold product needs Enterprise deal. `lms`/SDKs/mlx-engine MIT ≠ app | Yes — `llmster` daemon (systemd on Linux), or desktop server-on-login/tray | In-app updater (GUI); llmster via reinstall/script — verify pinning |
| **llama.cpp** | ★★★★☆ (for bundling ★★★★★) One-line `curl -LsSf https://llama.app/install.sh \| sh`, `irm https://llama.app/install.ps1 \| iex`; prebuilt releases, Docker, Homebrew/Winget/conda/Nix, or CMake source. Note naming transition: `llama-server/llama-cli` → unified `llama serve/cli` (v1.0 Nov 2026), default port now 9931 (old guides 8080) | Yes `127.0.0.1:9931/v1` chat/responses/completions/embeddings, Anthropic Messages, rerank, JSON-schema, function calling, web UI; API-key + SSL options | Broadest: CPU (AVX/AVX2/AVX-512/AMX, ARM NEON), Metal, CUDA, HIP/ROCm, Vulkan, SYCL (Intel), OpenCL, WebGPU, etc. Win x64/ARM64, Linux, macOS, Android/WASM | GGUF files you manage; `-hf user/repo` pulls from Hugging Face; quantization 1.5–8bit; no registry lock-in | **MIT** — embed/redistribute/sell closed product, keep notices (bundled deps MIT/public domain). Models separate | Yes — it *is* a headless server binary; wrap in systemd/launchd/Windows Service/task | None built-in — **you** control updates (feature for pinning/checksum; burden for security patches) |
| **Jan** (Menlo Research) | ★★★★☆ Consumer installer: jan.exe (Win10+ x64, no official Win ARM64), jan.dmg universal, jan.deb/AppImage, Microsoft Store, Flathub `ai.jan.Jan`. macOS 13.6+; 8GB/3B, 16GB/7B, 32GB/13B guidance | Yes `127.0.0.1:1337/v1`, optional Bearer key, CORS/Trusted Hosts; also MCP host + cloud providers by key | Bundled llama.cpp: Win/Linux CUDA 13 (GTX10/old drivers → Vulkan), AMD/Intel Vulkan, Mac Metal + MLX on Apple Silicon; **Intel Mac local models unsupported since v0.8.5** | HF downloads in-app, assistants, threads; engine updates with app (no pinned engine) | **Apache-2.0** since May 20, 2025 (was AGPL-3.0; attribution requested). Commercial embed allowed w/ notices. Models separate | Weak — desktop app first, local API server toggle in Settings; not a service/K8s design | In-app (Tauri updater pattern; verify channel) |
| **GPT4All** (Nomic) | ★★★☆☆ GUI installers Win x64 (+ARM CPU-only in some builds), Mac universal 12.6+ (Intel OK), Linux x86-64 only (community Flatpak for ARM64, unverified). Min Win10/Ubuntu 22.04, AVX/AVX2 | Yes, off by default, `localhost:4891/v1`, localhost-only plain HTTP, no auth; LocalDocs RAG can feed API | llama.cpp: CPU-first, Vulkan/CUDA/Metal; no GPU required | In-app catalog, LocalDocs embeddings; Python SDK, Docker API server | **MIT** app/SDK — commercial/redistribute OK. **Stale: latest v3.10.0 Feb 25, 2025**, no release through late 2026 — maintenance-mode risk. Model licenses vary (some NC/GPL) | Partial — Docker server + SDK; desktop must enable API | In-app check; moot if unmaintained |
| **MLX / mlx-lm** (Apple) | ★★★☆☆ Dev install: Apple Silicon + macOS 14+ + native Python 3.11+, `pip install mlx-lm` (or brew/conda). No GUI, no Intel, no Win/Linux engine (pip on Win/Linux installs tools without engine) | Yes `mlx_lm.server` → `127.0.0.1:8080/v1` chat/completions/models; **no auth, docs: not for production** (basic security only) | Apple Silicon unified memory only — often fastest/most memory-efficient on Mac; MLX-format models (not GGUF) | HF `mlx-community/*` repos, `mlx_lm.convert -q` quantize, LoRA fine-tune, cache in HF hub dir | **MIT** (Apple) — commercial/embed OK. Models separate | Process you supervise (launchd); Python venv burden for consumers | pip — you control; Python/venv breakage risk |
| **KoboldCpp** (LostRuins) | ★★★★☆ Single-file zero-install: `koboldcpp.exe` / `-nocuda` / `-oldpc`, `koboldcpp-linux-x64*`, `koboldcpp-mac-arm64` (Intel Mac = source build). ⚠️ Only GitHub releases — koboldcpp.com/.cc are phishing fakes. CUDA build ~637MiB Win, nocuda ~88MiB | Yes `localhost:5001/v1` OpenAI + KoboldAI `/api` + Ollama/Anthropic/A1111/ComfyUI/Whisper/XTTS emulation; KoboldAI Lite web UI | CUDA (`--usecuda`, multi-GPU CUDA only), Vulkan (`--usevulkan` AMD/NVIDIA/Intel), Metal Apple Silicon, ROCm Linux builds, CPU/`--noavx2`/failsafe old-PC modes; auto GPU-layer fit | Manual GGUF file pick; also image/speech/music models; no registry | **AGPL-3.0** (Lite UI too); bundled llama.cpp/GGML MIT. **Bundling into closed commercial Valley = copyleft/source-disclosure problem.** Use as external detected endpoint only, never embed | Yes — CLI flags, `--model/--port`, Docker (expert/cloud-GPU oriented) | Manual re-download |

### Per-OS GPU/CPU summary for installer detection
- **Windows:** NVIDIA CUDA best; AMD/Intel via Vulkan (ROCm v7 only on newer AMD stacks); Snapdragon ARM64 = CPU/weak GPU path (LM Studio/Ollama support it, Jan doesn't officially); AVX2 check gates LM Studio/old CPUs → llama.cpp/KoboldCpp oldpc-style fallback.
- **Linux:** NVIDIA CUDA + Container Toolkit if Docker; AMD ROCm (driver-sensitive) with Vulkan as pragmatic fallback; Intel SYCL/Vulkan; systemd service is natural. AppImage (LM Studio/Jan) needs FUSE; .deb/Flatpak alternatives.
- **macOS:** Apple Silicon = unified memory, Metal (llama.cpp/Ollama/Jan/KoboldCpp) or MLX (fastest, separate model format); Intel Mac = CPU-only Ollama/GPT4All/llama.cpp source, **excluded** by LM Studio/MLX/Jan-local. Docker on Mac = no GPU — never route Mac users there.

### Licensing / redistribution — the decisive filter
- **Safe to bundle in closed commercial Valley Forever:** llama.cpp (MIT), Ollama (MIT), MLX/mlx-lm (MIT), GPT4All code (MIT), Jan code (Apache-2.0) — all with copyright/license/NOTICE preservation. Apache-2.0 also has patent grant + NOTICE duties.
- **Detect-and-connect only, never bundle:** LM Studio (proprietary, redistribution prohibited, Enterprise for product embedding), KoboldCpp (AGPL-3.0 — network-use copyleft; embedding risks forcing Valley source disclosure).
- **Model weights are a second license layer** in every runtime: e.g. Llama Community License (attribution "Built with Llama", 700M MAU clause), Gemma terms, Qwen/Phi/Mistral variants (often Apache/MIT), some GPT4All catalog models NC/GPL. Installer must show model license + name before download and record acceptance. Prefer Apache-2.0/MIT weights for default tiers to keep Valley clean.
- Trademarks separate from code licenses: don't brand bundled llama.cpp/Ollama as Valley's own engine; "Powered by llama.cpp" attribution page.

---

## 2. NanoClaw Context & Token-Efficient Routing

NanoClaw (MIT, TypeScript/Node 20+, ~500-line core / ~5.5k lines total): single orchestrator process → SQLite → polling loop → container-isolated agent (Docker on Linux/Windows-WSL2, Apple Container on macOS) with per-group filesystem/memory (`CLAUDE.md`), filesystem IPC, skills-over-features, code-as-configuration. Upstream reasoning is Claude Agent SDK / Anthropic-compatible endpoint (`ANTHROPIC_BASE_URL`); community forks run fully local via Ollama + proxy. Implications for Valley Forever:

- **Container vs local runtime:** LLM server should run **on host** (GPU access), NanoClaw agent container reaches it via `host.docker.internal` / host-gateway (Linux: `--add-host=host.docker.internal:host-gateway`), bound to loopback + a per-install bearer token so other local apps/browsers can't free-ride (local APIs historically have no auth + CORS/DNS-rebinding risk — llama.cpp hardened this in v1.0; still add token + Origin check in Valley's proxy).
- **Protocol shim:** NanoClaw/Agent SDK speaks Anthropic Messages; llama.cpp/Ollama/LM Studio now expose Anthropic-compatible endpoints too — verify tool-use/streaming parity per runtime, else put a tiny OpenAI↔Anthropic shim in Valley host process. Don't fork NanoClaw core for this; skill/adapter.
- **Windows reality:** NanoClaw needs WSL2/Docker — heaviest install step on Windows. Installer must detect WSL2/Docker Desktop, offer guided enable (admin + reboot possible), and provide a **no-container degraded mode** (host process, workspace-scoped tools) so first chat works before Docker does. Never block local chat on container setup.

### Routing policy (local-first, cloud by exception)
```
Request → classify (privacy, difficulty, latency, tool need, context size)
  ├─ Private / offline / simple / high-volume (summarize, classify, draft, memory embed, routing itself)
  │    → LOCAL small model (tier model) — $0 marginal, no tokens leave device
  ├─ Medium reasoning, local model confident, context fits
  │    → LOCAL, escalate on low-confidence / tool-failure / user "think harder"
  └─ Hard reasoning / long context / frontier quality / user explicitly asks
       → GiveGigs cloud API (only if key present + consent + budget cap)
            └─ no key / offline / budget hit → local best-effort + plain explanation
```
- **Token efficiency:** local embeddings for memory retrieval (only retrieved snippets ever go cloud); prompt-cache stable system/persona prefix; summarize-then-escalate (send distilled brief, not raw history); cap cloud `max_tokens`, stream, stop sequences; per-day cloud budget + visible meter; cache identical requests; batch background jobs locally overnight.
- **GiveGigs key = enhancement, never gate:** local chat, memory, avatar, voice must fully work with zero key, zero account, offline after model download. Key unlocks frontier models, sync, marketplace/agents. State this on the paste screen verbatim.
- **Privacy labels in UI:** every message shows Local / GiveGigs cloud badge; a global "Local only" toggle that hard-blocks egress (and proves it in health check).

---

## 3. One-Paste Installer UX Design

### Entry points (one paste, three shells — same signed payload)
```powershell
# Windows PowerShell
irm https://valleyforever.example/install.ps1 | iex
```
```bash
# macOS / Linux
curl -fsSL https://valleyforever.example/install.sh | sh
```
Plus: signed GUI installers (`.exe`/`.msi`, `.dmg` notarized, `.deb`/AppImage/Flatpak) for users who won't paste — same engine underneath. Paste script is a **thin bootstrapper** (<50KB): verify signature/checksum of stage-2, then hand off to GUI wizard. Show the script URL + hash on the download page; support `VALLEY_CHANNEL=stable|beta`, `--dry-run` (detect-only report), `--uninstall`, `--repair`.

> Trust note: `curl | sh` is exactly what Ollama/LM Studio/llama.cpp train users to do — match the pattern, but beat it: signed stage-2, pinned hashes, no admin by default (per-user install), plain-English "what this will do" before any download.

### Wizard flow (target: paste → first local reply, one decision)
1. **Detect (no questions yet, <10s):** OS/arch/version; RAM total/free; disk free; CPU AVX2/NEON; GPU vendor/model/VRAM (NVIDIA driver + CUDA, AMD ROCm/Vulkan, Intel, Apple Silicon chip + unified RAM); existing runtimes (probe 11434 Ollama, 1234 LM Studio, 1337 Jan, 4891 GPT4All, 5001 KoboldCpp, 8080 mlx) + Docker/WSL2; network speed sample. Show a friendly "We found…" card.
2. **Pick model tier (auto-selected, one tap to change):**
   | Tier | Machine | Model class (Q4/Q5 GGUF, MLX equiv. on Mac) | Download |
   |---|---|---|---|
   | Feather | 8GB RAM / CPU-only / Intel Mac | 1–3B instruct | ~1–2GB |
   | **Companion (default)** | 16GB RAM or 6–8GB VRAM | 7–9B instruct | ~4–6GB |
   | Pro | 32GB RAM / 12–16GB VRAM / M-Pro/Max | 14–32B (MoE preferred: fast active params) | ~9–20GB |
   | Max | 64GB+ / 24GB+ VRAM | 32B+ dense or large MoE | 20GB+ |
   Show: size, est. download time, expected speed class (tokens/s range, honest), license name. "Smaller/faster" and "Smarter/slower" alternatives. MoE note: total params = RAM, active params = speed — installer checks RAM against total.
3. **Download with resume/checksum:** chunked parallel download to `*.part`, HTTP Range resume across restarts/reboots, SHA-256 verify per file (runtime binary + model + NanoClaw bundle), mirror fallback (HF / GiveGigs CDN), pause/cancel, disk-space preflight (need 1.5× model size), progress with MB/s + ETA, background-continue option. Corrupt chunk → re-fetch chunk, not whole file. Never execute unverified bytes.
4. **Optional GiveGigs key paste (skippable, after local works):** "Paste GiveGigs API key (optional — Valley works fully offline without it). [Paste] [Skip for now]". Validate format locally, test with one cheap call only on submit, store in OS keychain (DPAPI/Keychain/libsecret), never plaintext config, never log. Also offer "Get a key" link + QR. Skipping is visually equal weight — no dark pattern.
5. **Health check (self-test, shown as checklist):** runtime starts on loopback ephemeral port → `/v1/models` → 1-token completion → streaming token → tool-call smoke test → embedding smoke test → NanoClaw container/host-agent ping → avatar/voice asset load → cloud key test (if provided) → egress check in Local-only mode. Each failure = plain cause + one-tap fix (e.g. "GPU driver old → use Vulkan", "port busy → picked another", "Docker missing → degraded mode, fix later"). Save diagnostic bundle locally; upload only on explicit consent.
6. **First chat:** preloaded persona, one suggested prompt, Local badge visible. Background: optional larger-model download, Docker setup, auto-start toggle (default ON for companion? default OFF until user opts in — recommend ask once).
7. **Uninstall (first-class):** `valley-forever --uninstall` + OS uninstaller + in-app Settings → Remove. Choices: keep/remove models (show GB reclaimed), keep/remove memory/persona, remove runtime service/autostart, revoke stored key from keychain. Remove per-user dir, service, shortcuts; leave detected third-party runtimes (Ollama etc.) untouched. Confirm with exact paths/sizes.

### Install layout & service mode
- Per-user, no admin: Win `%LOCALAPPDATA%\ValleyForever\`, macOS `~/Library/Application Support/ValleyForever/`, Linux `~/.local/share/valley-forever/` (+ XDG config/cache split). Models subdir user-relocatable (external drive).
- Host supervisor process owns llama.cpp child (restart on crash, idle-unload model to free RAM/VRAM, wake on demand); autostart via Task Scheduler / LaunchAgent / systemd `--user` — only on opt-in.
- Loopback-only bind, random port, per-install bearer token, CORS deny-by-default. LAN sharing = explicit opt-in with token + warning (never `0.0.0.0` silently).
- **Auto-update:** Valley + bundled llama.cpp update together, signed, staged, rollback to previous version, never mid-conversation, model files untouched; channel stable/beta; update check can be disabled (offline promise). Detected external runtimes update themselves — Valley only re-probes compatibility.
- **Repair:** `--repair` re-verifies hashes, re-downloads missing/corrupt pieces, resets port/token, preserves memory/models.

### Failure/edge cases to design for
No GPU / ancient GPU / AVX2 missing → Feather CPU tier + honest speed warning · 8GB RAM shared with browser → smaller quant + context cap · metered/slow connection → resume + "download overnight" + USB/sideload model import (GGUF drag-drop) · corporate proxy/firewall → proxy env support, offline bundle · Apple Silicon → MLX model variant if using MLX path, GGUF+Metal otherwise (don't download both) · Windows SmartScreen/antivirus → signed binaries, reputation, no unsigned PyInstaller-style blobs (KoboldCpp lesson) · Linux distro variance → static-ish binary + AppImage fallback, glibc floor documented.

---

## 4. Decision Matrix for Build

| Choice | Verdict |
|---|---|
| Embed llama.cpp, pin version, own supervisor | ✅ Default engine, all OS |
| Detect + use existing Ollama / LM Studio / Jan / KoboldCpp / GPT4All / mlx server | ✅ Probe ports, user picks; zero bundling liability |
| Offer Ollama install as alternative | ✅ Friendly, MIT, NanoClaw-fork precedent |
| MLX path on Apple Silicon | ✅ Phase 2 optimization (Python venv cost) — or via Ollama/LM Studio MLX engines; GGUF+Metal is fine v1 |
| Bundle LM Studio / KoboldCpp | ❌ Proprietary redistribution ban / AGPL copyleft |
| Depend on GPT4All | ❌ Stale since Feb 2025 |
| Require GiveGigs key / account / Docker for first chat | ❌ Violates local-first promise; degraded mode instead |

**Open verifications before build:** pin llama.cpp release + per-OS binary hashes & GPU backend matrix (CUDA/Vulkan/Metal builds); Anthropic-compat tool-use parity for NanoClaw Agent SDK vs shim need; default model weights license (prefer Apache-2.0/MIT) per tier incl. MoE options; code-signing/notarization pipeline; GiveGigs key validation endpoint + budget/meter API.

## Sources (accessed 2026-12-17)
- Ollama: https://futurecraft.pro/blog/ollama-guide/ · https://aihubhq.com/guides/lm-studio-vs-ollama/ · https://groundy.com/articles/ollama-vs-lm-studio-picking-a-local-llm-runtime-in-2026/ · https://braek.ai/resources/local-llm/lm-studio-vs-ollama
- LM Studio: https://codersera.com/blog/lm-studio-complete-guide-2026/ · https://mustafa.net/lm-studio/ · https://sysart.consulting/insights/lm-studio-enterprise/
- llama.cpp: https://agentscamp.com/tools/llama-cpp · https://aitechspark.com/ai-tools/llama-cpp/ · https://www.ithub.directory/local-llm-inference/llama-cpp
- Jan: https://aihubhq.com/software/jan/ · https://agentscamp.com/tools/jan · https://opensaurus.org/project/jan/
- GPT4All: https://techno-witch.com/gpt4all/ · https://www.exploreai.directory/open-source-alternatives/gpt4all
- MLX: https://quidproquo.cc/posts/ai/2026-11-22-mlx-apple-silicon-array-framework-en/ · https://www.bestfreewebresources.com/mlx-lm-mac-guide · https://lanebench.com/guides/mlx-lm-on-mac
- KoboldCpp: https://github.com/lostruins/koboldcpp · https://techno-witch.com/koboldcpp/ · https://koboldcpp.net/docs/faq/
- Licensing: https://builderai.tools/blog/open-source-ai-licenses-explained-commercial-use
- NanoClaw: https://virtuslab.com/blog/ai/nano-claw-your-personal-ai-butler · https://blog.pebblous.ai/report/nanoclaw-architecture-deep-dive/en/
