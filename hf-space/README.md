---
title: EXELYN Coder
emoji: 🧩
colorFrom: indigo
colorTo: gray
sdk: gradio
sdk_version: 5.49.1
app_file: app.py
pinned: false
license: mit
short_description: EXELYN canvas backend - Qwen coder plus agent server
---

# EXELYN Coder

One small Qwen2.5-Coder GGUF behind `/v1/chat/completions` on port 7860.
The model is chosen at boot from the RAM the container actually has, so the
same app runs on a 2 GB and a 16 GB Space without OOM.
