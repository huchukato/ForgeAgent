import { spawn, execFile, ChildProcess } from "child_process";
import os from "os";
import { Readable, Writable } from "stream";
import type { Attachment, ChatEvent } from "../src/shared/types.js";
import { textWithFiles } from "../src/shared/attachments.js";

type Perm = { optionId: string; name: string; kind: string };
type Update = { sessionUpdate: string; content?: { type: string; text?: string }; toolCallId?: string; title?: string; status?: string };
type PermReq = { toolCall: { toolCallId: string; title?: string }; options: Perm[] };
type Acp = {
  PROTOCOL_VERSION: number;
  ndJsonStream: (o: WritableStream<Uint8Array>, i: ReadableStream<Uint8Array>) => unknown;
  ClientSideConnection: new (h: () => unknown, s: unknown) => Conn;
};
type ConfigOption = { id: string; currentValue?: string; options?: { value: string; name: string }[] };
type SessionInit = { sessionId?: string; modes?: { currentModeId?: string }; configOptions?: ConfigOption[] };
export type DevinSession = { sessionId: string; title: string; cwd: string; updatedAt: string; locked: boolean };
type Conn = {
  initialize: (p: unknown) => Promise<{ authMethods?: { id: string }[] }>;
  authenticate: (p: unknown) => Promise<unknown>;
  newSession: (p: unknown) => Promise<SessionInit>;
  loadSession: (p: unknown) => Promise<SessionInit>;
  prompt: (p: unknown) => Promise<unknown>;
  cancel: (p: unknown) => Promise<void>;
  setSessionModel: (p: unknown) => Promise<unknown>;
};

export class DevinBackend {
  private proc: ChildProcess | null = null;
  private conn: Conn | null = null;
  private sessionId: string | null = null;
  private pending = new Map<string, (ok: boolean) => void>();
  private init: SessionInit | null = null;
  private replaying = false;
  private rpcPending = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();
  private rpcId = 1_000_000_000;
  private stdinWriter: WritableStreamDefaultWriter<Uint8Array> | null = null;

  constructor(private emit: (e: ChatEvent) => void) {}

  shellEnv: Record<string, string> | null = null;
  hasSession() { return !!this.sessionId; }

  private cliAuthed(): Promise<boolean> {
    return new Promise((res) => {
      execFile("devin", ["auth", "status"], { env: (this.shellEnv ?? process.env) as NodeJS.ProcessEnv, timeout: 15000 }, (e, out) => {
        res(!e && /logged in/i.test(out));
      });
    });
  }

  private async connect(cwd: string) {
    if (this.conn) return;
    this.dispose();
    const acp = (await import("@zed-industries/agent-client-protocol")) as unknown as Acp;
    this.proc = spawn("devin", ["acp"], { cwd, stdio: ["pipe", "pipe", "inherit"], env: this.shellEnv ?? process.env });
    const spawnErr = new Promise<never>((_, rej) => this.proc!.once("error", (e: NodeJS.ErrnoException) =>
      rej(new Error(e.code === "ENOENT"
        ? "Devin CLI non trovato sul PATH — installalo (curl -fsSL https://cli.devin.ai/install.sh | bash) e fai `devin auth login`, oppure usa un endpoint."
        : `devin: ${e.message}`))));
    const input = Writable.toWeb(this.proc.stdin!) as WritableStream<Uint8Array>;
    const output = Readable.toWeb(this.proc.stdout!) as ReadableStream<Uint8Array>;
    this.stdinWriter = input.getWriter();
    const sdkIn = new WritableStream<Uint8Array>({
      write: (c) => this.stdinWriter!.write(c),
      close: () => this.stdinWriter!.close(),
      abort: (r) => this.stdinWriter!.abort(r),
    });
    const dec = new TextDecoder();
    const enc = new TextEncoder();
    const sdkOut = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const reader = output.getReader();
        let buf = "";
        (async () => {
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) { controller.close(); return; }
              buf += dec.decode(value, { stream: true });
              let i;
              while ((i = buf.indexOf("\n")) >= 0) {
                const line = buf.slice(0, i); buf = buf.slice(i + 1);
                let mine = false;
                try {
                  const m = JSON.parse(line) as { id?: number; method?: string; error?: { message?: string }; result?: unknown };
                  if (m.method === undefined && typeof m.id === "number" && this.rpcPending.has(m.id)) {
                    mine = true;
                    const p = this.rpcPending.get(m.id)!;
                    this.rpcPending.delete(m.id);
                    if (m.error) p.rej(new Error(m.error.message ?? "rpc error")); else p.res(m.result);
                  }
                } catch { /* forward */ }
                if (!mine) controller.enqueue(enc.encode(line + "\n"));
              }
            }
          } catch (e) { controller.error(e); }
        })();
      },
    });
    this.conn = new acp.ClientSideConnection(() => ({
      sessionUpdate: async (p: { update: Update }) => this.onUpdate(p.update),
      requestPermission: async (p: PermReq) => this.askPermission(p),
    }), acp.ndJsonStream(sdkIn, sdkOut));
    const init = await Promise.race([this.conn.initialize({ protocolVersion: acp.PROTOCOL_VERSION, clientCapabilities: {} }), spawnErr]);
    // authenticate() opens the browser every time — skip it when the CLI
    // already reports a logged-in session (devin auth status touches no browser).
    const methodId = init.authMethods?.[0]?.id;
    if (methodId && !(await this.cliAuthed())) await this.conn.authenticate({ methodId });
  }

  async ensure(cwd: string) {
    if (this.conn && this.sessionId) return;
    await this.connect(cwd);
    const s = await this.conn!.newSession({ cwd, mcpServers: [] });
    this.sessionId = s.sessionId ?? null;
    this.init = s;
  }

  private rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = this.rpcId++;
    return new Promise((res, rej) => {
      this.rpcPending.set(id, { res, rej });
      this.stdinWriter!.write(new TextEncoder().encode(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"));
    });
  }

  async listSessions(): Promise<DevinSession[]> {
    await this.connect(os.homedir());
    const rows: Record<string, unknown>[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const r = (await this.rpc("session/list", cursor ? { cursor } : {})) as { sessions?: Record<string, unknown>[]; nextCursor?: string };
      rows.push(...(r.sessions ?? []));
      if (!r.nextCursor) break;
      cursor = r.nextCursor;
    }
    return rows.map((s) => ({
      sessionId: String(s.sessionId ?? ""),
      title: String(s.title ?? "Untitled"),
      cwd: String(s.cwd ?? ""),
      updatedAt: String(s.updatedAt ?? ""),
      locked: !!((s._meta as Record<string, unknown> | undefined)?.["cognition.ai/isLocked"]),
    }));
  }

  async loadSession(sessionId: string, cwd: string) {
    await this.connect(cwd);
    this.replaying = true;
    try {
      const s = await this.conn!.loadSession({ sessionId, cwd, mcpServers: [] });
      this.sessionId = sessionId;
      this.init = { ...s, sessionId };
    } finally {
      this.replaying = false;
    }
  }

  async deleteSession(sessionId: string) {
    await this.connect(os.homedir());
    await this.rpc("session/delete", { sessionId });
    if (this.sessionId === sessionId) { this.sessionId = null; this.init = null; }
  }

  private onUpdate(u: Update) {
    if (u.sessionUpdate === "user_message_chunk" && u.content?.type === "text") {
      if (this.replaying) this.emit({ type: "user", text: u.content.text ?? "" });
    }
    else if (u.sessionUpdate === "agent_message_chunk" && u.content?.type === "text")
      this.emit({ type: "text", text: u.content.text ?? "" });
    else if (u.sessionUpdate === "tool_call")
      this.emit({ type: "tool", id: u.toolCallId ?? "", name: u.title ?? "tool", status: "running" });
    else if (u.sessionUpdate === "tool_call_update")
      this.emit({ type: "tool", id: u.toolCallId ?? "", name: u.title ?? "", status: u.status ?? "running" });
  }

  private askPermission(p: PermReq): Promise<unknown> {
    const id = p.toolCall.toolCallId;
    this.emit({ type: "permission", id, title: p.toolCall.title ?? "tool", options: p.options });
    return new Promise((resolve) => {
      this.pending.set(id, (ok) => {
        const pick = p.options.find((o) => (ok ? o.kind.startsWith("allow") : o.kind.startsWith("reject")));
        resolve(pick
          ? { outcome: { outcome: "selected", optionId: pick.optionId } }
          : { outcome: { outcome: "cancelled" } });
      });
    });
  }

  resolvePermission(id: string, ok: boolean) {
    this.pending.get(id)?.(ok);
    this.pending.delete(id);
  }

  async send(text: string, cwd: string, atts: Attachment[]) {
    await this.ensure(cwd);
    const prompt = [
      { type: "text", text: textWithFiles(text, atts.filter((a) => !a.path)) + atts.filter((a) => a.path).map((a) => `\n\n[Contenuto incollato dall'utente, salvato in ${a.path} — leggi il file]`).join("") },
      ...atts.filter((a) => a.kind === "image").map((a) => ({ type: "image", data: a.data, mimeType: a.mime })),
      ...atts.filter((a) => a.kind === "doc").map((a) => ({ type: "resource", resource: { uri: `attachment://${a.name}`, mimeType: a.mime, blob: a.data } })),
    ];
    await this.conn!.prompt({ sessionId: this.sessionId!, prompt });
    this.emit({ type: "done" });
  }

  config() {
    const opt = (id: string) => {
      const o = this.init?.configOptions?.find((c) => c.id === id);
      return o ? { current: o.currentValue ?? o.options?.[0]?.value, options: o.options ?? [] } : null;
    };
    return this.init ? { model: opt("model"), mode: opt("mode"), thinking: opt("thought_level"), speed: opt("speed") } : null;
  }

  async setModel(modelId: string) {
    if (!this.conn || !this.sessionId) return;
    const modeId = this.init?.modes?.currentModeId ?? "accept-edits";
    await this.conn.setSessionModel({ sessionId: this.sessionId, modelId, modeId });
    const m = this.init?.configOptions?.find((c) => c.id === "model");
    if (m) m.currentValue = modelId;
  }

  async setMode(modeId: string) {
    if (!this.conn || !this.sessionId) return;
    await this.rpc("session/set_mode", { sessionId: this.sessionId, modeId });
    if (this.init?.modes) this.init.modes.currentModeId = modeId;
    const m = this.init?.configOptions?.find((c) => c.id === "mode");
    if (m) m.currentValue = modeId;
  }

  async setConfigOption(configId: string, value: string) {
    if (!this.conn || !this.sessionId) return;
    await this.rpc("session/set_config_option", { sessionId: this.sessionId, configId, value });
    const o = this.init?.configOptions?.find((c) => c.id === configId);
    if (o) o.currentValue = value;
  }

  async cancel() {
    if (this.conn && this.sessionId) await this.conn.cancel({ sessionId: this.sessionId });
  }

  dispose() {
    this.proc?.kill();
    this.proc = null;
    this.conn = null;
    this.sessionId = null;
    this.init = null;
  }
}
