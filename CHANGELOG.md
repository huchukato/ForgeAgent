# Changelog

All notable changes to ForgeAgent are documented here.
Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## [0.1.3]

### Fixed
- macOS builds are now ad-hoc signed (`codesign -` in afterPack): first launch shows the normal "downloaded from the internet" warning instead of "damaged, move to trash", and the auto-updater's signature validation can pass.
- Update banner shows the updater error message and no longer hides "Restart to update" after a completed download.

## [0.1.2]

### Added
- **In-app auto-update** — the update banner now downloads and installs the new version in place ("Update" → progress → "Restart to update") via electron-updater. macOS uses the new zip artifact, Windows uses the NSIS installer, Linux AppImage updates itself; deb installs and dev builds keep the manual download link. Falls back to manual download if the update channel is unavailable.

### Changed
- **New app icon** — rounded Big Sur squircle across platforms (icns, ico, png).

## [0.1.1]

### Added
- **Onboarding wizard** — first-run setup (language, Devin CLI check, web search engine, optional endpoint) shown once, skipped afterwards.
- **Devin CLI status** — sidebar warning icon + in-chat banner with install/auth commands when the CLI is missing or not logged in.
- **MCP reconnect** — per-server refresh button; remote servers retry through `mcp-remote` (OAuth via browser); GitHub auto-uses `gh auth token`; `HEADER_*` env vars become request headers.
- **Shell tool in Agent mode** — endpoints can run shell commands, read-only commands auto-approved in Smart mode.

### Fixed
- Packaged app resolves the login-shell environment (`devin`, `npx`, MCP servers no longer fail with ENOENT when launched from Finder).
- Endpoint model fetch tolerates cold starts (180s timeout) and reports them clearly.
- `{0}` interpolation in translated strings left a trailing brace (visible in the update banner).
- MCP panel layout: server rows no longer overflow; installed servers can't be duplicated from the catalog.

## [0.1.0]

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
