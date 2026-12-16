# Bounded local inference pilot

Use this one-shot adapter for summaries or simple text transformations in local workflows. It reuses the Ollama model used by the existing local n8n examples. It never auto-pulls a model, falls back to the cloud, routes to another model, signs a payment, or installs a listener. Only the fixed local Ollama port receives prompts. Keep Ollama bound to loopback. This adapter is for trusted callers on the machine, not an HTTP proxy or a public service.

Requires Node 20+ and an already running Ollama with qwen2.5:3b installed. From this directory:

```sh
node --test local-infer.test.mjs
printf '%s' 'Summarize: the release was delayed until Tuesday.' | node local-infer.mjs 64
```

The optional argument caps generated tokens, 1–256 (default 128). The prompt is capped at 8 KiB, context requested at 8192 tokens, request at 30 seconds and response at 64 KiB. The caller must cap job frequency and concurrency; this is not an Ollama admission controller. Local inference can still truncate prompts at context limits, and an incomplete or unavailable response fails rather than reporting success. Use short prompts. Response is generated text, not verified evidence. On failure the CLI returns exit status 1. If your n8n is in Docker, run the CLI on the Ollama host; a container’s own loopback is not the host.

**Price comparison:** [BlockRun](https://blockrun.ai/docs) lists upstream token pricing plus a $0.001 transaction fee on x402 paid chat and [some free rate-limited hosted models](https://blockrun.ai/docs/api-reference/models). This script has no provider fee; the operator supplies hardware, model and power. It is not equivalent to hosted frontier inference and does not beat BlockRun’s free tier. No public price or paid launch is proposed until actual throughput, quality, and unit economics are measured. Tests use a simulated local response; a real model run is a separate release gate. No remote MCP endpoint or registry entry exists for this pilot; discovery.json describes the local CLI only.
