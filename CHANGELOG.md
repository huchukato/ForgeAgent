# Changelog

All notable changes to ForgeAgent are documented here.
Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## [0.2.8]

### Changed
- **Toolchain refresh** — Vite 8 (Rolldown) + @vitejs/plugin-react 6, Electron 44.13.3, MCP SDK 1.32.3, lucide-react 1.95, @babel/standalone 7.29.21; clears the open Vite 5 advisories.

## [0.2.7]

### Fixed
- **Tool-call rows no longer duplicate** — `tool_call_update` events update the existing row in place (matched by `toolCallId`) instead of appending a second row. A call now renders as a single line that flips running → completed, instead of a stale "in corso" row followed by a separate "completato".

## [0.2.6]

### Added
- **Artifacts for every code block** — the side panel no longer only renders HTML/React/SVG/Mermaid/Markdown: any fenced block (`python`, `bash`, `json`, `diff`…) gets a "Click to open" card and opens syntax-highlighted (Prism, theme-aware) in the right panel, with a copy button. Renderable languages keep the Preview/Code tabs; other languages show the language label. Card titles also recognize `#` comments.

### Changed
- Release workflow: `macos-15` runner → `macos-latest` (same as ForgeHub).

## [0.2.5]

### Fixed
- **Blank window on the first reply** — the `itemEls` `useMemo` (0.2.3) ran before the `const` declarations it reads (`openArtifact`, `resolve`, `regenerate`…); the first assistant or permission message threw `Cannot access before initialization` and unmounted the whole UI. The memo now sits after the declarations.

## [0.2.4]

### Added
- **GPT OSS 120B preset** in Settings → Public Endpoint presets (OpenAI-compatible Runpod endpoint, 131k context, reasoning levels)

### Fixed
- **Browser opens on every launch** — the Devin backend unconditionally called ACP `authenticate()` on connect, which pops the login browser even when the CLI session is valid; `devin auth status` is now checked first and authenticate is skipped when already logged in
- **Stale install hint** — banner/onboarding now point to the official `cli.devin.ai` install script instead of the removed brew cask

## [0.2.3]

### Fixed
- **Composer freeze on session replay/stream** — chat components (Message, ThinkBlock, ToolCard, PermissionCard) are now memoized and the message list is computed once per items change instead of per keystroke; long sessions no longer stall the input for minutes
- **Horizontal scrollbar** in the chat area (overflow-x guard + break-word on bubbles and markdown)

### Changed
- `content-visibility: auto` on chat items — the browser skips layout/paint for off-screen messages, cutting render cost on huge conversations

## [0.2.2]

### Fixed
- **Composer freeze during Devin agent runs** — ACP events (one per token plus tool-call updates) each triggered a full chat re-render and a smooth-scroll restart; events are now batched per animation frame with text-chunk coalescing, and scrolling is instant. Typing stays responsive while the agent works.

## [0.2.1]

### Fixed
- **Empty endpoint entries** — opening Settings via "add endpoint" appended a blank card that was saved as an empty OpenAI-compatible endpoint; fully-empty endpoint cards are now dropped on save.

## [0.2.0]

### Added
- **Provider management** — Settings → Providers now lists provider types in a middle column: **CLI** (Devin — on/off switch, install/auth status, re-check), **RunPod**, **OpenAI Compatible**, **OpenRouter**. RunPod gets an add-by-endpoint-ID field (just the ID, the base URL is built for you) plus Public Endpoint presets (Kimi, GLM, Qwen3-32B); OpenRouter has its own prefilled add. Endpoints are auto-sorted into the right provider by URL.
- **MCP picker in composer** — in Agent mode a plug button toggles all MCP tools on/off (default off); the chevron opens a per-server picker. Only selected servers' tools reach the model, so small-context endpoints fit.
- **Per-endpoint model dropdown** — endpoints with multiple model variants (fetched or preset) get a Devin-style selector in the chat header; the pick persists.
- **Auto-detected capabilities** — the Fetch button now fills `models`, `reasoningLevels` (kimi/qwen3/deepseek/gpt-oss/glm/o1/o3 patterns), `vision`, and `contextLen` (from HF `config.json` `max_position_embeddings`); context length is editable in Additional settings.
- **Reasoning defaults** — the brain selector auto-activates at `medium` (or the endpoint's saved choice) on reasoning-capable models; your pick persists on the endpoint.
- **Context counter** — a progress ring + % chip next to the send button; hover shows `used / total context used`; turns red past 85%. Token and per-token cost counters for priced models.
- **Web image search** — new `web__image_search` tool (Brave Images, requires Brave engine + key); the model can embed images inline in answers.
- **Terminal-styled shell tool** — commands and output render in a themed terminal card with `$` prompt, per theme.
- **Sidebar toggles** — every backend entry has an on/off switch (dimmed when off); the `+` button opens Settings → Providers with a blank endpoint.
- **Streaming thinking** — the Thinking block auto-scrolls while writing and collapses itself when the answer starts.
- **Citation pills** — sources render as link-icon chips instead of bracketed numbers.
- **Cost & spend** — optional $/Mtok in-out prices per endpoint enable a `~$X` session-cost chip in the header; RunPod endpoints also show `oggi $X` — today's *billed* worker spend read from the RunPod billing API with the endpoint's own key.
- **Vision auto-detect** — Fetch now reads the HF `config.json` and enables the vision checkbox for multimodal models (e.g. Qwen3.8-27B).

### Changed
- **Chat mode no longer sends MCP tool schemas** — chat requests carry only web tools; Agent mode sends MCP + install + shell. Fixes context-overflow 400s on small endpoints and shrinks every prompt.
- Web search adds a system hint so small models actually call `web__search` for fresh info.
- Web search and MCP tools now default to **off** (toggle per request).

### Fixed
- Fetch results (`models`/`reasoningLevels`/`contextLen`) were clobbered by a stale-state write from the async model-info call.
- Reasoning selector silently reset to off on every message send, and did not pick its default when levels arrived via Fetch after the endpoint was already selected.
- Generic endpoints never rendered under the OpenAI Compatible provider.
- Web-search default toggle label didn't explain it controls the composer's default state.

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
