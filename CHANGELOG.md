# Changelog

All notable changes to ForgeAgent are documented here.
Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] — Unreleased

### Added
- **Dual backends** — chat with Devin CLI over ACP (`devin acp`, full agent: tools, permissions, plans) or any OpenAI-compatible endpoint (Runpod serverless, local, etc.) with a built-in agent loop.
- **MCP tools for endpoints** — stdio and HTTP MCP servers shared with Devin's own config (`~/.config/devin/mcp_config.json`), per-server enable/disable, add and remove from Settings.
- **Chat / Agent modes** — Agent exposes working-directory picker (MCP stdio servers spawn inside it) and a 4-level approval mode (Smart / Auto / Plan / Ask); Chat keeps conversation + web search.
- **Devin session modes** — native ACP modes in the header (Code, Smart, Ask, Plan, Bypass Permissions) plus `thought_level` picker (Medium / High / Max).
- **Attachments** — images, video, audio, documents and text files; rendered inline in message bubbles; PDF text extraction (`pdf-parse`); large pastes (>2000 chars) auto-saved to a file and sent as an attachment.
- **Web tools** — `web__search` (Brave API, Wikipedia, or hidden-window Google/Bing/DDG) and `web__fetch` page reader.
- **Artifacts pane** — HTML/JSX/TSX/React/SVG live preview, mermaid diagrams, rendered markdown documents.
- **Code blocks** — syntax highlighting (Prism), language header, copy, and one-click Run for python/node/bash (unsandboxed, 15s timeout).
- **Prompt library** — custom `/` slash prompts with `{{variables}}` (input/select types), prompt menu button in the composer.
- **Bilingual UI** — Italian and English, auto-follows system language with a manual override in Settings.
- **Update check** — GitHub releases check on launch, download banner for mac dmg / win exe / linux AppImage/deb.
