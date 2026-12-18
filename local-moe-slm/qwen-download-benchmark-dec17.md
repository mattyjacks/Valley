# Qwen3.5-4B download + benchmark — matt-pc, Dec 17 2026

Approved by Matthew. No commit/deploy/spend/video. Samsung not accessed (no SSH path); matt-pc tested.

## Exact model
- Ollama library `qwen3.5:4b`, size 3,324,173,934 bytes (3.3 GB)
- Digest `d8b0f5e9760cd1682034f292d7ef72ec46f432149be0df7574bf2d6e92e38c04`
- Layers pulled: model `a9d0a3e1d8c9` 2.6 GB + projector `e56a899b1540` 675 MB; Ollama verified sha256 digest, success
- Architecture qwen35, 4.2B, Q4_K_M, context 262144, vision/tools/thinking, projector 333.51M
- License Apache License 2.0 (shown by `ollama show`)
- Ollama 0.40.22 existing; no standalone llama-cli found. Runner llamacpp.

## matt-pc
16 GB RAM (17,019,060,224 B), Intel i5-12400F 6C/12T, NVIDIA RTX 3060 12,288 MiB, C: free 17.9 GB before pull.

## Benchmark (128 tokens, ctx 8192, think off)
- Cold first run: 85.0 tok/s decode (128 / 1.505s), load 48.5s, 100% GPU, 3.4 GB, VRAM used 6,135 MiB total system
- Warm full GPU: **85.3 tok/s**
- Gaming caps (num_thread=2, num_gpu=8, ctx 8192): **7.8 tok/s**, 68%/32% CPU/GPU, 4.0 GB model footprint, VRAM used 3,462 MiB, GPU util 39% snapshot
- Model stopped after test to free resources (`ollama stop`, ps empty)

## Notes
Gaming cap is usable for background companion text, ~11x slower than full GPU. FPS impact not measured — needs in-game A/B. Pin digest above in installer manifest; Ollama tags can move.
