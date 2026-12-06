import OpenAI from "openai";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Attachment, ChatEvent, Endpoint } from "../src/shared/types.js";
import { textWithFiles } from "../src/shared/attachments.js";
import { formatResults, webFetch, webSearch } from "./webSearch.js";
import { PDFParse } from "pdf-parse";

const WEB_TOOL_NAME = "web__search";
const WEB_TOOL: OpenAI.Chat.Completions.ChatCompletionTool = { type: "function", function: { name: WEB_TOOL_NAME, description: "Search the web. Returns numbered results with title, URL and snippet. Cite sources as [n] with their URL.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } };
const WEB_FETCH_NAME = "web__fetch";
const WEB_FETCH: OpenAI.Chat.Completions.ChatCompletionTool = { type: "function", function: { name: WEB_FETCH_NAME, description: "Fetch a web page and return its readable text content. Use when the user shares a URL or you need to read a specific page.", parameters: { type: "object", properties: { url: { type: "string", description: "Full URL to fetch" } }, required: ["url"] } } };
const INSTALL_TOOL_NAME = "forge_install_mcp";
const INSTALL_TOOL: OpenAI.Chat.Completions.ChatCompletionTool = { type: "function", function: { name: INSTALL_TOOL_NAME, description: "Install a new MCP server. Takes name, and either command+args (+optional env) for stdio servers, or url for remote HTTP servers. The server is enabled and connected immediately.", parameters: { type: "object", properties: { name: { type: "string" }, command: { type: "string" }, args: { type: "array", items: { type: "string" } }, env: { type: "object" }, url: { type: "string" } }, required: ["name"] } } };

type McpEntry = { name: string; command?: string; args?: string[]; env?: Record<string, string>; url?: string };
export type McpInstallSpec = { name?: string; command?: string; args?: string[]; env?: Record<string, string>; url?: string };
type SendOpts = { maxIterations: number; gateDestructive: boolean; webSearch: boolean; braveKey: string | null; searchEngine: string; attachments: Attachment[]; reasoning?: string; mode?: "auto" | "smart" | "plan" | "ask"; cwd?: string };

export class OpenAIBackend {
  private clients = new Map<string, Client>();
  private tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [];
  private toolOwner = new Map<string, Client>();
  private history: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
  private pending = new Map<string, (ok: boolean) => void>();
  private braveKey: string | null = null;
  private engine = "google";
  private activeChatId: string | null = null;
  private abort: AbortController | null = null;
  private clientCwd = new Map<string, string | undefined>();
  onInstallMcp: ((spec: McpInstallSpec) => Promise<{ ok: boolean; name?: string; toolCount?: number; error?: string }>) | null = null;

  constructor(private emit: (e: ChatEvent) => void) {}

  async reconcile(servers: McpEntry[], cwd?: string) {
    const wanted = new Set(servers.map((s) => s.name));
    for (const [name, client] of this.clients) {
      if (wanted.has(name) && this.clientCwd.get(name) === cwd) continue;
      this.clients.delete(name);
      this.clientCwd.delete(name);
      await client.close().catch(() => {});
      for (const [k, c] of this.toolOwner) if (c === client) this.toolOwner.delete(k);
      this.tools = this.tools.filter((t) => t.type !== "function" || this.toolOwner.has(t.function.name));
    }
    const failed: Record<string, string> = {};
    for (const s of servers) {
      if (this.clients.has(s.name)) continue;
      try {
        const client = new Client({ name: "forgeagent", version: "0.1.0" });
        const transport = s.url
          ? new StreamableHTTPClientTransport(new URL(s.url))
          : new StdioClientTransport({ command: s.command!, args: s.args, env: { ...process.env, ...s.env } as Record<string, string>, cwd });
        await client.connect(transport);
        const { tools } = await client.listTools();
        this.clients.set(s.name, client);
        this.clientCwd.set(s.name, cwd);
        for (const t of tools) {
          const key = `${s.name}__${t.name}`;
          this.toolOwner.set(key, client);
          this.tools.push({
            type: "function",
            function: { name: key, description: t.description ?? "", parameters: t.inputSchema as Record<string, unknown> },
          });
        }
      } catch (e) {
        failed[s.name] = (e as Error).message;
        console.warn(`mcp ${s.name}: ${failed[s.name]}`);
      }
    }
    return { failed };
  }

  toolsOf(name: string) {
    let n = 0;
    for (const k of this.toolOwner.keys()) if (k.startsWith(`${name}__`)) n++;
    return n;
  }

  resolvePermission(id: string, ok: boolean) {
    this.pending.get(id)?.(ok);
    this.pending.delete(id);
  }

  private needsGate(name: string, gate: boolean, mode?: string) {
    if (mode === "ask") return true;
    if (mode === "auto") return false;
    return gate && !/(^|__)(get|list|read|search|describe|show|info|status|find)/i.test(name);
  }

  cancel() {
    this.abort?.abort();
    for (const r of this.pending.values()) r(false);
    this.pending.clear();
  }

  private async pushUser(text: string, attachments: Attachment[]) {
    let docText = "";
    for (const d of attachments.filter((a) => a.kind === "doc")) {
      try {
        const parser = new PDFParse({ data: Buffer.from(d.data, "base64") });
        const r = await parser.getText();
        await parser.destroy();
        docText += `\n\n<file name="${d.name}">\n${r.text}\n</file>`;
      } catch {
        docText += `\n\n[Allegato documento: ${d.name} — estrazione testo fallita]`;
      }
    }
    const imgs = attachments.filter((a) => a.kind === "image");
    const full = textWithFiles(text, attachments) + docText;
    const parts: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
      { type: "text", text: full },
      ...imgs.map((a): OpenAI.Chat.Completions.ChatCompletionContentPart => ({ type: "image_url", image_url: { url: `data:${a.mime};base64,${a.data}` } })),
    ];
    this.history.push({ role: "user", content: imgs.length ? parts : full });
  }

  truncateAtUserTurn(k: number) {
    let seen = 0;
    for (let i = 0; i < this.history.length; i++) {
      if (this.history[i].role === "user" && seen++ === k) { this.history.splice(i); return true; }
    }
    return false;
  }

  truncateAfterLastUser() {
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (this.history[i].role === "user") { this.history.splice(i + 1); return true; }
    }
    return false;
  }

  async sendEdited(turnIndex: number, text: string, ep: Endpoint, opts: SendOpts) {
    this.truncateAtUserTurn(turnIndex);
    await this.pushUser(text, []);
    await this.run(ep, opts);
  }

  async regenerate(ep: Endpoint, opts: SendOpts) {
    this.truncateAfterLastUser();
    await this.run(ep, opts);
  }

  async send(text: string, ep: Endpoint, opts: SendOpts) {
    await this.pushUser(text, opts.attachments);
    await this.run(ep, opts);
  }

  private async run(ep: Endpoint, opts: SendOpts) {
    this.braveKey = opts.braveKey;
    this.engine = opts.searchEngine;
    this.abort = new AbortController();
    const openai = new OpenAI({ baseURL: ep.baseURL, apiKey: ep.apiKey });
    for (let i = 0; i < opts.maxIterations; i++) {
      if (this.abort.signal.aborted) break;
      const tools = opts.mode === "plan" ? [] : [...this.tools, INSTALL_TOOL, ...(opts.webSearch ? [WEB_TOOL, WEB_FETCH] : [])];
      const sys: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
      const sysText = [ep.systemPrompt, opts.cwd ? `Working directory: ${opts.cwd}` : ""].filter(Boolean).join("\n\n");
      if (sysText) sys.push({ role: "system", content: sysText });
      if (opts.mode === "plan") sys.push({ role: "system", content: "You are in plan mode. The user wants a plan, not execution. Describe the steps you would take; do not perform actions." });
      const params = {
        model: ep.model,
        messages: [...sys, ...this.history],
        tools: tools.length ? tools : undefined,
        stream: true as const,
        max_tokens: ep.maxTokens ?? 4096,
      } as OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming & { temperature?: number; top_p?: number; reasoning_effort?: string };
      if (ep.temperature !== undefined) params.temperature = ep.temperature;
      if (ep.topP !== undefined) params.top_p = ep.topP;
      const re = opts.reasoning ?? ep.reasoningEffort;
      if (re) params.reasoning_effort = re as typeof params.reasoning_effort;
      const stream = await openai.chat.completions.create(params, { signal: this.abort.signal });
      let content = "";
      let tail = "", inThink = false;
      const feed = (s: string) => {
        tail += s;
        while (tail) {
          if (inThink) {
            const end = tail.indexOf("</think>");
            if (end === -1) {
              const cut = Math.max(0, tail.length - 8);
              if (cut) { this.emit({ type: "think", text: tail.slice(0, cut) }); tail = tail.slice(cut); }
              break;
            }
            this.emit({ type: "think", text: tail.slice(0, end) });
            tail = tail.slice(end + 8);
            inThink = false;
          } else {
            const start = tail.indexOf("<think>");
            if (start === -1) {
              const cut = Math.max(0, tail.length - 7);
              if (cut) { content += tail.slice(0, cut); this.emit({ type: "text", text: tail.slice(0, cut) }); tail = tail.slice(cut); }
              break;
            }
            const txt = tail.slice(0, start);
            if (txt) { content += txt; this.emit({ type: "text", text: txt }); }
            tail = tail.slice(start + 7);
            inThink = true;
          }
        }
      };
      const calls: Record<number, { id: string; name: string; args: string }> = {};
      try {
      for await (const chunk of stream) {
        const d = chunk.choices[0]?.delta;
        if (!d) continue;
        const rc = (d as { reasoning_content?: string }).reasoning_content;
        if (rc) this.emit({ type: "think", text: rc });
        if (d.content) feed(d.content);
        for (const tc of d.tool_calls ?? []) {
          const slot = (calls[tc.index] ??= { id: "", name: "", args: "" });
          if (tc.id) slot.id = tc.id;
          if (tc.function?.name) slot.name += tc.function.name;
          if (tc.function?.arguments) slot.args += tc.function.arguments;
        }
      }
      } catch (e) {
        if (!this.abort.signal.aborted) throw e;
      }
      if (tail) {
        if (inThink) this.emit({ type: "think", text: tail });
        else { content += tail; this.emit({ type: "text", text: tail }); }
      }
      const list = Object.values(calls);
      this.history.push({
        role: "assistant",
        content: content.replace(/<think>[\s\S]*?<\/think>/g, "").trim() || null,
        tool_calls: list.length
          ? list.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: c.args || "{}" } }))
          : undefined,
      });
      if (!list.length) break;
      for (const c of list) {
        if (this.abort.signal.aborted) { this.emit({ type: "tool", id: c.id, name: c.name, status: "failed", result: "cancelled" }); continue; }
        const client = this.toolOwner.get(c.name);
        let result: string;
        if (c.name === WEB_TOOL_NAME) {
          this.emit({ type: "tool", id: c.id, name: c.name, status: "running", args: safeJson(c.args) });
          result = await webSearch(String((safeJson(c.args) as { query?: string }).query ?? ""), { engine: this.engine, braveKey: this.braveKey }).then(formatResults, (e: Error) => `error: ${e.message}`);
        }
        else if (c.name === WEB_FETCH_NAME) {
          this.emit({ type: "tool", id: c.id, name: c.name, status: "running", args: safeJson(c.args) });
          result = await webFetch(String((safeJson(c.args) as { url?: string }).url ?? "")).then((t) => t, (e: Error) => `error: ${e.message}`);
        }
        else if (c.name === INSTALL_TOOL_NAME) {
          if (this.needsGate(c.name, opts.gateDestructive, opts.mode) && !(await this.askPermission(c))) result = "denied by user";
          else {
            this.emit({ type: "tool", id: c.id, name: c.name, status: "running", args: safeJson(c.args) });
            if (!this.onInstallMcp) result = "error: install unavailable";
            else {
              const r: { ok: boolean; name?: string; toolCount?: number; error?: string } = await this.onInstallMcp(safeJson(c.args) as McpInstallSpec).catch((e: Error) => ({ ok: false, error: e.message }));
              result = r.ok ? `installed "${r.name}" (${r.toolCount ?? 0} tools connected)` : `error: ${r.error}`;
            }
          }
        }
        else if (!client) result = `unknown tool ${c.name}`;
        else if (this.needsGate(c.name, opts.gateDestructive, opts.mode) && !(await this.askPermission(c))) result = "denied by user";
        else {
          this.emit({ type: "tool", id: c.id, name: c.name, status: "running", args: safeJson(c.args) });
          try {
            const r = await client.callTool({ name: c.name.split("__").slice(1).join("__"), arguments: safeJson(c.args) as Record<string, unknown> });
            result = JSON.stringify(r.content ?? r).slice(0, 20000);
          } catch (e) {
            result = `error: ${(e as Error).message}`;
          }
        }
        this.emit({ type: "tool", id: c.id, name: c.name, status: result.startsWith("error") || result === "denied by user" ? "failed" : "completed", result: result.slice(0, 2000) });
        this.history.push({ role: "tool", tool_call_id: c.id, content: result });
      }
    }
    this.abort = null;
    this.emit({ type: "usage", model: ep.model });
    this.emit({ type: "done" });
  }

  private askPermission(c: { id: string; name: string; args: string }): Promise<boolean> {
    this.emit({ type: "permission", id: c.id, title: c.name, options: [
      { optionId: "allow", name: "Allow", kind: "allow_once" },
      { optionId: "deny", name: "Deny", kind: "reject_once" },
    ] });
    return new Promise((resolve) => this.pending.set(c.id, resolve));
  }

  getTranscript(): { role: "user" | "assistant"; content: string }[] {
    const out: { role: "user" | "assistant"; content: string }[] = [];
    for (const m of this.history) {
      if ((m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content)
        out.push({ role: m.role, content: m.content });
    }
    return out;
  }

  getActiveChatId() { return this.activeChatId; }
  setActiveChat(id: string | null) { this.activeChatId = id; }

  loadTranscript(chatId: string, messages: { role: "user" | "assistant"; content: string }[]) {
    this.history = messages.map((m) => ({ role: m.role, content: m.content }));
    this.activeChatId = chatId;
  }

  reset() {
    this.history = [];
    this.activeChatId = null;
  }

  async dispose() {
    await Promise.all([...this.clients.values()].map((c) => c.close().catch(() => {})));
    this.clients.clear();
    this.tools = [];
    this.toolOwner.clear();
  }
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s || "{}"); } catch { return {}; }
}
