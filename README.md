# ForgeAgent

![ForgeAgent](img/banner.png)

[![Release](https://img.shields.io/github/v/release/huchukato/ForgeAgent)](https://github.com/huchukato/ForgeAgent/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/huchukato/ForgeAgent/total)](https://github.com/huchukato/ForgeAgent/releases)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)](#-download)
[![Devin](https://img.shields.io/badge/Devin-ACP%20client-7c5cff)](https://devin.ai)
[![Stack](https://img.shields.io/badge/stack-React%20%2B%20Electron%20%2B%20MCP-009688)](#-development)

**One client. Every agent.**

A desktop chat client with two brains: **Devin CLI over ACP** — the real agent, with tools, permissions, plans and session modes — or **your own OpenAI-compatible endpoints** (Runpod serverless, vLLM, Ollama…) wrapped in a built-in agent loop with MCP tools, web search and file context. Bilingual UI (🇮🇹/🇬🇧), follows your system language.

## 🧠 Two backends, one UI

| | **Devin (ACP)** | **Endpoints** |
| --- | --- | --- |
| Engine | `devin acp` subprocess | Any `POST /v1/chat/completions` server |
| Agent | Full native agent — tools, plans, permission prompts | Built-in loop: tool calling, MCP servers, file context |
| Modes | Code · Smart · Ask · Plan · Bypass Permissions | Smart · Auto · Plan · Ask (4-level approval) |
| Thinking | `thought_level`: Medium / High / Max | `reasoning_effort` per model (GLM low→high, Qwen xhigh…) |
| Working dir | Per-session folder picker | MCP stdio servers spawn inside it |
| Streaming | Thoughts + tool calls live | Tokens + thinking blocks |

## ✨ Features

- 🔌 **MCP tools** — stdio + HTTP servers, config shared with Devin (`~/.config/devin/mcp_config.json`): enable/disable per server, add by command/URL/pasted JSON, remove. In Agent mode a composer picker filters which servers' tools are sent (one click for all, chevron for the fine pick) so even small-context models fit.
- 🧩 **Provider management** — Settings → Providers groups backends by type: Devin CLI, RunPod (add by endpoint ID + Public Endpoint presets), OpenRouter, generic OpenAI-compatible. Fetch auto-detects models, reasoning levels, vision and context length.
- 📊 **Context & cost** — ring + percentage chip shows live context usage against the model's limit; token counts and per-token cost estimates for priced endpoints.
- 🔀 **Chat / Agent switch** — Chat = conversation, web search, media analysis. Agent = working folder + approval gates.
- 📎 **Attachments** — images, video, audio, PDFs (text extraction) and text files rendered inline in bubbles; pastes over 2k chars auto-saved to a file and attached.
- 🖼️ **Artifacts pane** — `html`/`jsx`/`tsx`/`react`/`svg`/`mermaid`/`markdown` blocks become live previews: React apps, diagrams, rendered documents.
- ▶️ **Runnable code blocks** — Prism highlighting, language header, copy, one-click Run for python/node/bash (unsandboxed, 15s timeout — your machine, your call).
- 📝 **Prompt library** — save prompts, trigger with `/` or the composer button, `{{variables}}` open a fill-in form.
- 🌐 **Web tools** — `web__search` (Brave API, Wikipedia, or hidden-window Google/Bing/DuckDuckGo), `web__fetch` page reader, and `web__image_search` (Brave Images) so answers can embed pictures inline.
- 🔐 **Secrets in the Keychain** — API keys stored via Electron `safeStorage` (macOS Keychain / Windows DPAPI / Linux kwallet), never plaintext on disk.
- 🔄 **In-app updates** — GitHub releases check on launch; on macOS/Windows/Linux(AppImage) the banner downloads and installs the new version in place (Restart to update), deb/dev builds keep the manual link.
- 🎨 **Theming** — dark/light/system, consistent tokens across chat, artifacts, terminal cards and code blocks.
- 🤔 **Reasoning-aware** — per-model reasoning effort selector auto-activates on reasoning models; thinking blocks stream, then collapse.

## 📥 Download

Grab the latest build from [Releases](https://github.com/huchukato/ForgeAgent/releases/latest):

| Platform | File |
| --- | --- |
| 🍎 macOS | `ForgeAgent-*.dmg` |
| 🪟 Windows | `ForgeAgent-Setup-*.exe` |
| 🐧 Linux | `*.AppImage` / `*.deb` |

> macOS build is unsigned: on first launch right-click → Open, or `xattr -dr com.apple.quarantine /Applications/ForgeAgent.app`.

## ⚡ Requirements

- **Devin backend**: the [Devin CLI](https://devin.ai) installed and signed in **on the machine running ForgeAgent**:

  ```bash
  brew install --cask devin-cli   # macOS
  devin auth login                # sign in with your own Devin account
  ```

  ForgeAgent just spawns `devin acp` — it uses whatever account the local CLI is signed into. Nothing is bundled: each user brings their own Devin auth (or skips Devin entirely and only uses endpoints).
- **Endpoints**: any server exposing OpenAI-compatible `chat/completions` (+ `/v1/models` for the fetch button) — e.g. a [Runpod serverless](https://runpod.io) endpoint or a local vLLM/Ollama.
- **Web search** (optional): a [Brave Search API](https://brave.com/search/api/) key, or pick Wikipedia / hidden-window engines in Settings.

## 🛠️ Development

```bash
npm install
npm run dev            # vite dev server (UI only)
npm run build          # typecheck + vite build + electron main compile
npm run electron:dev   # run the app against the dev build
npm run electron:build # build + package with electron-builder (release/)
```

Settings live in `~/Library/Application Support/Electron/settings.json` (macOS); chat history in `chats.json`, encrypted keys in `secrets.json`.

## ⚠️ Honest limitations

- The **Run** button executes code on your real filesystem — no sandbox. Review before running.
- PDF parsing extracts embedded text only — scanned PDFs come out empty (no OCR).
- React artifacts load React+Babel from a CDN — previews need internet.
- Video/audio attachments render in the bubble but reach the model as a text note.

## 📄 License

MIT
