import { app, BrowserWindow, dialog, ipcMain, net, safeStorage, shell } from "electron";
import { autoUpdater } from "electron-updater";
import fs from "fs";
import os from "os";
import path from "path";
import { DevinBackend } from "./devinBackend.js";
import { OpenAIBackend, type McpInstallSpec } from "./openaiBackend.js";
import { addMcpServer, readMcpConfig, removeMcpServer, type McpServerSpec } from "./mcpConfig.js";
import * as chatStore from "./chatStore.js";
import type { Attachment, BackendId, ChatDeleteArg, ChatEvent, ChatOpenArg, Endpoint, LocalChat, Settings } from "../src/shared/types.js";
import { SEED_PROMPTS } from "../src/shared/prompts.js";
import { spawn, execFile, spawnSync } from "child_process";

const SETTINGS_PATH = path.join(app.getPath("userData"), "settings.json");

const DEFAULT_SETTINGS: Settings = { endpoints: [], mcpServers: [], maxIterations: 12, gateDestructive: true, webSearch: false, searchEngine: "google", theme: "system", prompts: SEED_PROMPTS };

const loadSettings = (): Settings => {
  let s: Settings;
  try { s = { ...DEFAULT_SETTINGS, ...JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8")) }; }
  catch { s = DEFAULT_SETTINGS; }
  let dirty = false;
  for (const ep of s.endpoints ?? []) {
    if (ep.apiKey) { writeSecret(`ep:${ep.id}`, ep.apiKey); dirty = true; }
    else ep.apiKey = readSecret(`ep:${ep.id}`) ?? "";
  }
  if (dirty) saveSettings(s);
  return s;
};
const saveSettings = (s: Settings) => {
  const copy: Settings = JSON.parse(JSON.stringify(s));
  for (const ep of copy.endpoints ?? []) {
    if (ep.apiKey) { writeSecret(`ep:${ep.id}`, ep.apiKey); ep.apiKey = ""; }
    else deleteSecret(`ep:${ep.id}`);
  }
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(copy, null, 2));
};

const SECRETS_PATH = path.join(app.getPath("userData"), "secrets.json");
const readSecrets = (): Record<string, string> => {
  try { return JSON.parse(fs.readFileSync(SECRETS_PATH, "utf8")); } catch { return {}; }
};
const readSecret = (name: string): string | null => {
  const enc = readSecrets()[name];
  return enc && safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(Buffer.from(enc, "base64")) : null;
};
const writeSecret = (name: string, value: string) => {
  const all = readSecrets();
  all[name] = safeStorage.encryptString(value).toString("base64");
  fs.writeFileSync(SECRETS_PATH, JSON.stringify(all, null, 2));
};
const deleteSecret = (name: string) => {
  const all = readSecrets();
  if (name in all) { delete all[name]; fs.writeFileSync(SECRETS_PATH, JSON.stringify(all, null, 2)); }
};

let shellEnvPromise: Promise<Record<string, string>> | null = null;
const getShellEnv = (): Promise<Record<string, string>> => {
  if (!shellEnvPromise) shellEnvPromise = new Promise((res) => {
    const fallback = () => res({ ...process.env } as Record<string, string>);
    const p = spawn(process.env.SHELL || "/bin/zsh", ["-lic", "echo __FORGEENV__; env"], { timeout: 6000 });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.on("error", fallback);
    p.on("close", (code) => {
      const body = out.split("__FORGEENV__\n")[1];
      if (code !== 0 || !body) { fallback(); return; }
      const env: Record<string, string> = {};
      for (const line of body.split("\n")) {
        const i = line.indexOf("=");
        if (i > 0) env[line.slice(0, i)] = line.slice(i + 1);
      }
      if (env.PATH) env.PATH = [...new Set(env.PATH.split(":"))].join(":");
      res({ ...process.env as Record<string, string>, ...env });
    });
  });
  return shellEnvPromise;
};

const readMcpServers = () => readMcpConfig().mcpServers ?? {};

let win: InstanceType<typeof BrowserWindow> | null = null;
const send = (e: ChatEvent) => win?.webContents.send("chat:event", e);

const devin = new DevinBackend(send);
const openai = new OpenAIBackend(send);
void getShellEnv().then((env) => { devin.shellEnv = env; openai.shellEnv = env; });
let busy = false;

const backendFor = (id: BackendId) => id === "devin" ? "devin" : "openai";

const enabledMcpEntries = (settings: Settings) => {
  const all = readMcpServers();
  return settings.mcpServers.filter((n) => all[n]).map((n) => ({ name: n, ...all[n] }));
};

const installMcp = async (name: string, spec: McpServerSpec) => {
  const r = addMcpServer(name, spec);
  if (!r.ok) return { ok: false as const, error: r.error };
  const settings = loadSettings();
  if (!settings.mcpServers.includes(name)) {
    settings.mcpServers.push(name);
    saveSettings(settings);
  }
  const { failed } = await openai.reconcile(enabledMcpEntries(settings));
  const toolCount = openai.toolsOf(name);
  return { ok: true as const, name, toolCount, error: failed[name], mcpAvailable: Object.keys(readMcpServers()) };
};

openai.onInstallMcp = async (spec: McpInstallSpec) => {
  const name = String(spec.name ?? "").trim();
  if (!name) return { ok: false, error: "name required" };
  const r = await installMcp(name, spec);
  if (!r.ok) return r;
  return { ok: true, name: r.name, toolCount: r.toolCount, error: r.error };
};

ipcMain.handle("mcp:add", async (_e, args: { name?: string } & McpServerSpec) => {
  const name = String(args?.name ?? "").trim();
  const r = await installMcp(name, args ?? {});
  if (!r.ok) return r;
  return { ok: true, mcpAvailable: r.mcpAvailable };
});

ipcMain.handle("mcp:remove", async (_e, name: string) => {
  const r = removeMcpServer(name);
  if (!r.ok) return r;
  const settings = loadSettings();
  settings.mcpServers = settings.mcpServers.filter((n) => n !== name);
  saveSettings(settings);
  await openai.reconcile(enabledMcpEntries(settings));
  return { ok: true, mcpAvailable: Object.keys(readMcpServers()) };
});

const manualUpdateCheck = async () => {
  try {
    const res = await net.fetch("https://api.github.com/repos/huchukato/ForgeAgent/releases/latest", {
      headers: { "User-Agent": "ForgeAgent" },
    });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const rel = await res.json() as { tag_name?: string; html_url?: string; body?: string; assets?: { name: string; browser_download_url: string }[] };
    const latest = String(rel.tag_name ?? "").replace(/^v/, "");
    const current = app.getVersion();
    const newer = (() => {
      const a = latest.split(".").map(Number);
      const b = current.split(".").map(Number);
      for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
      return false;
    })();
    if (!latest || !newer) return { upToDate: true, current, latest };
    const pick = (re: RegExp) => (rel.assets ?? []).find((a) => re.test(a.name))?.browser_download_url;
    const downloadUrl =
      process.platform === "darwin" ? pick(/\.dmg$/)
      : process.platform === "win32" ? pick(/\.exe$/)
      : pick(/\.AppImage$/) ?? pick(/\.deb$/);
    const zipUrl = process.platform === "darwin" ? (pick(/arm64-mac\.zip$/) ?? pick(/\.zip$/)) : undefined;
    return { upToDate: false, current, latest, releaseUrl: rel.html_url, downloadUrl, zipUrl, notes: String(rel.body ?? "").slice(0, 600) };
  } catch (e) {
    return { error: String(e) };
  }
};

autoUpdater.autoDownload = false;
const updLog = (m: string) => { try { fs.appendFileSync(path.join(app.getPath("userData"), "updater.log"), `${new Date().toISOString()} ${m}\n`); } catch {} };
autoUpdater.on("download-progress", (p) => win?.webContents.send("update:event", { type: "progress", percent: Math.round(p.percent) }));
autoUpdater.on("update-downloaded", (i) => { updLog(`downloaded ${i?.version}`); win?.webContents.send("update:event", { type: "downloaded" }); });
autoUpdater.on("error", (e) => { updLog(`error: ${e?.stack ?? e}`); win?.webContents.send("update:event", { type: "error", error: String(e?.message ?? e) }); });

ipcMain.handle("update:check", async () => {
  const manual = await manualUpdateCheck();
  if (process.platform === "darwin") return manual.zipUrl ? { ...manual, auto: true } : manual;
  const canAuto = app.isPackaged && (process.platform !== "linux" || !!process.env.APPIMAGE);
  if (!canAuto || manual.upToDate || manual.error) return manual;
  try {
    const r = await autoUpdater.checkForUpdates();
    return r ? { ...manual, auto: true } : manual;
  } catch {
    return manual;
  }
});

ipcMain.handle("update:download", async (_e, args?: { zipUrl?: string }) => {
  if (process.platform === "darwin") {
    try {
      if (!args?.zipUrl) return { ok: false, error: "no update archive" };
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "forgeagent-update-"));
      const zipPath = path.join(dir, "update.zip");
      const res = await net.fetch(args.zipUrl, { redirect: "follow" });
      if (!res.ok || !res.body) return { ok: false, error: `HTTP ${res.status}` };
      const total = Number(res.headers.get("content-length")) || 0;
      const fd = fs.openSync(zipPath, "w");
      let got = 0;
      const reader = (res.body as unknown as ReadableStream<Uint8Array>).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        fs.writeSync(fd, value);
        got += value.length;
        if (total) win?.webContents.send("update:event", { type: "progress", percent: Math.round((got / total) * 100) });
      }
      fs.closeSync(fd);
      const ex = spawnSync("ditto", ["-x", "-k", zipPath, dir], { encoding: "utf8" });
      fs.unlinkSync(zipPath);
      const entries = fs.readdirSync(dir).filter((n) => n.endsWith(".app"));
      if (ex.status !== 0 || entries.length !== 1) return { ok: false, error: ex.stderr || "extract failed" };
      const newApp = path.join(dir, entries[0]);
      if (spawnSync("codesign", ["-v", newApp], { encoding: "utf8" }).status !== 0) return { ok: false, error: "update signature invalid" };
      return { ok: true, newApp };
    } catch (e) { return { ok: false, error: String(e) }; }
  }
  try { await autoUpdater.downloadUpdate(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e) }; }
});

ipcMain.handle("update:install", (_e, args?: { newApp?: string }) => {
  if (process.platform === "darwin" && args?.newApp) {
    const target = path.resolve(path.dirname(process.execPath), "..", "..");
    const tmp = path.dirname(args.newApp);
    const sh = path.join(os.tmpdir(), `forgeagent-update-${process.pid}.sh`);
    fs.writeFileSync(sh, [
      "#!/bin/bash",
      `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.2; done`,
      `rm -rf "${target}"`,
      `ditto "${args.newApp}" "${target}" && open "${target}"`,
      `rm -rf "${tmp}" "${sh}"`,
    ].join("\n"), { mode: 0o755 });
    spawn("/bin/bash", [sh], { detached: true, stdio: "ignore" }).unref();
    app.exit(0);
    return;
  }
  autoUpdater.quitAndInstall();
});

ipcMain.handle("shellenv:get", () => getShellEnv());
ipcMain.handle("mcp:status", () => openai.mcpStatus());
ipcMain.handle("mcp:reconnect", async (_e, name: string) => {
  await openai.reconnect(name);
  const settings = loadSettings();
  const { failed } = await openai.reconcile(enabledMcpEntries(settings), openai.lastCwd ?? os.homedir());
  return { ok: !failed[name], error: failed[name], status: openai.mcpStatus() };
});
ipcMain.handle("settings:get", () => ({ settings: loadSettings(), mcpAvailable: Object.keys(readMcpServers()), mcpSpecs: readMcpServers() }));
ipcMain.handle("settings:set", (_e, s: Settings) => { saveSettings(s); return true; });
ipcMain.handle("secrets:brave:set", (_e, key: string) => { writeSecret("braveKey", key); return true; });
ipcMain.handle("secrets:brave:has", () => !!readSecret("braveKey"));

ipcMain.handle("endpoints:modelInfo", async (_e, args: { model: string }) => {
  try {
    const res = await net.fetch(`https://huggingface.co/${args.model}/raw/main/config.json`, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const cfg = await res.json() as Record<string, unknown>;
    const textCfg = (cfg.text_config ?? cfg) as Record<string, unknown>;
    const ctx = Number(textCfg.max_position_embeddings ?? textCfg.model_max_length ?? cfg.max_position_embeddings) || null;
    const archs = (cfg.architectures ?? []) as string[];
    const vision = !!cfg.vision_config || archs.some((a) => /ForConditionalGeneration|Vision/i.test(a));
    return { ok: true, contextLen: ctx, vision };
  } catch (e) { return { ok: false, error: String((e as Error).message) }; }
});

ipcMain.handle("endpoints:billing", async (_e, args: { baseURL: string; apiKey: string }) => {
  try {
    const id = args.baseURL.match(/api\.runpod\.ai\/v2\/([a-z0-9-]+)\//i)?.[1];
    if (!id) return { ok: false, error: "not a runpod endpoint" };
    const res = await net.fetch(`https://api.runpod.io/v2/billing/serverless?serverlessId=${id}&bucketSize=day&lastN=1`, {
      headers: { Authorization: `Bearer ${args.apiKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const j = await res.json() as { metadata?: { totals?: { totalAmount?: number } } };
    return { ok: true, total: j.metadata?.totals?.totalAmount ?? 0 };
  } catch (e) { return { ok: false, error: String((e as Error).message) }; }
});

ipcMain.handle("endpoints:fetchModels", async (_e, args: { baseURL: string; apiKey: string }) => {
  try {
    const res = await net.fetch(`${args.baseURL.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${args.apiKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(180000),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const body = await res.json() as { data?: { id?: unknown }[] };
    const models = (body.data ?? []).map((m) => m.id).filter((id): id is string => typeof id === "string");
    return { ok: true, models };
  } catch (e) {
    const msg = (e as Error).message;
    return { ok: false, error: /abort|timeout/i.test(msg) ? "timeout — l'endpoint potrebbe essere in cold start, riprova" : msg };
  }
});

const runEndpoint = async (backendId: string, fn: (ep: Endpoint, opts: { maxIterations: number; gateDestructive: boolean; webSearch: boolean; braveKey: string | null; searchEngine: string; attachments: Attachment[]; reasoning?: string; mode?: "auto" | "smart" | "plan" | "ask"; cwd?: string; agent?: boolean; mcpFilter?: string[] }) => Promise<void>, args: { webSearch?: boolean; reasoning?: string; mode?: string; cwd?: string; agent?: boolean; mcpFilter?: string[] }) => {
  const settings = loadSettings();
  const ep = settings.endpoints.find((e: Endpoint) => e.id === backendId && e.enabled);
  if (!ep) throw new Error(`endpoint ${backendId} not found or disabled`);
  const dir = args.cwd ?? os.homedir();
  openai.shellEnv = await getShellEnv();
  await openai.reconcile(enabledMcpEntries(settings), dir);
  try {
    await fn(ep, { maxIterations: settings.maxIterations, gateDestructive: settings.gateDestructive, webSearch: args.webSearch ?? settings.webSearch, braveKey: readSecret("braveKey"), searchEngine: settings.searchEngine, attachments: [], reasoning: args.reasoning, mode: (args.mode ?? (settings.gateDestructive ? "smart" : "auto")) as "auto" | "smart" | "plan" | "ask", cwd: dir, agent: args.agent, mcpFilter: args.mcpFilter });
  } finally {
    const messages = openai.getTranscript();
    if (messages.length) {
      const now = Date.now();
      const existing = openai.getActiveChatId() ? chatStore.get(openai.getActiveChatId()!) : null;
      const chat: LocalChat = existing
        ? { ...existing, messages, updatedAt: now }
        : { id: chatStore.newId(), endpointId: backendId, title: (messages[0]?.content ?? "Chat").slice(0, 60), createdAt: now, updatedAt: now, messages };
      chatStore.upsert(chat);
      openai.setActiveChat(chat.id);
    }
  }
};

ipcMain.handle("chat:send", async (_e, args: { backend: BackendId; text: string; cwd?: string; webSearch?: boolean; attachments?: Attachment[]; reasoning?: string; mode?: string; agent?: boolean; mcpFilter?: string[] }) => {
  if (busy) return { ok: false, error: "busy" };
  busy = true;
  try {
    const cwd = args.cwd ?? os.homedir();
    if (backendFor(args.backend) === "devin") {
      devin.shellEnv = await getShellEnv();
      await devin.send(args.text, cwd, args.attachments ?? []);
    } else {
      await runEndpoint(args.backend, (ep, opts) => openai.send(args.text, ep, { ...opts, attachments: args.attachments ?? [] }), args);
    }
    return { ok: true };
  } catch (e) {
    send({ type: "error", message: (e as Error).message });
    return { ok: false, error: (e as Error).message };
  } finally {
    busy = false;
  }
});

ipcMain.handle("chat:edit", async (_e, args: { backend: BackendId; turnIndex: number; text: string; webSearch?: boolean; reasoning?: string; mode?: string; cwd?: string; agent?: boolean }) => {
  if (busy) return { ok: false, error: "busy" };
  busy = true;
  try {
    await runEndpoint(args.backend, (ep, opts) => openai.sendEdited(args.turnIndex, args.text, ep, opts), args);
    return { ok: true };
  } catch (e) {
    send({ type: "error", message: (e as Error).message });
    return { ok: false, error: (e as Error).message };
  } finally {
    busy = false;
  }
});

ipcMain.handle("chat:regenerate", async (_e, args: { backend: BackendId; webSearch?: boolean; reasoning?: string; mode?: string; cwd?: string; agent?: boolean }) => {
  if (busy) return { ok: false, error: "busy" };
  busy = true;
  try {
    await runEndpoint(args.backend, (ep, opts) => openai.regenerate(ep, opts), args);
    return { ok: true };
  } catch (e) {
    send({ type: "error", message: (e as Error).message });
    return { ok: false, error: (e as Error).message };
  } finally {
    busy = false;
  }
});

type ModelCost = { free: boolean; label: string; inputPrice: number };
let modelCosts: Record<string, ModelCost> | null = null;
const parseDevinModels = async (): Promise<Record<string, ModelCost>> => {
  if (modelCosts) return modelCosts;
  const out: Record<string, ModelCost> = {};
  try {
    const stdout = await new Promise<string>((resolve, reject) => {
      const p = spawn("devin", ["models"], { stdio: ["ignore", "pipe", "ignore"] });
      let s = ""; p.stdout.on("data", (d) => (s += d)); p.on("close", () => resolve(s)); p.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 20000);
    });
    for (const m of stdout.matchAll(/^\s{2}(\S+)\s+(.+?)\s+\[([^\]]+)\]\s*$/gm)) {
      const [, id, , bracket] = m;
      // Drop the "Sidekick: Free" segment: it describes the helper model, not the lead's price.
      const lead = bracket.replace(/·\s*Sidekick:[^·\]]*/i, "");
      const inp = Number((lead.match(/\$([\d.]+)\s*\/\s*1M Input/i) ?? [])[1] ?? NaN);
      const outp = Number((lead.match(/\$([\d.]+)\s*\/\s*1M Output/i) ?? [])[1] ?? NaN);
      const free = isNaN(inp) && isNaN(outp) && /free/i.test(lead);
      out[id] = {
        free,
        label: free ? "Free" : `$${isNaN(inp) ? "?" : inp}/1M in · $${isNaN(outp) ? "?" : outp}/1M out`,
        inputPrice: isNaN(inp) ? Infinity : inp,
      };
    }
  } catch { /* devin models unavailable */ }
  modelCosts = out;
  return out;
};

ipcMain.handle("devin:status", async () => {
  const env = await getShellEnv();
  return new Promise((res) => {
    execFile("devin", ["auth", "status"], { env: env as NodeJS.ProcessEnv, timeout: 15000 }, (e, out) => {
      if (!e) return res({ installed: true, authed: /logged in/i.test(out) });
      res({ installed: (e as NodeJS.ErrnoException).code !== "ENOENT", authed: false });
    });
  });
});

ipcMain.handle("devin:config", async () => {
  devin.shellEnv = await getShellEnv();
  if (!devin.hasSession()) await devin.ensure(os.homedir());
  const cfg = devin.config();
  if (cfg?.model) {
    const costs = await parseDevinModels();
    cfg.model.options = cfg.model.options
      .map((o) => ({ ...o, cost: costs[o.value] ?? null }))
      .sort((a, b) => (b.cost?.free ? 1 : 0) - (a.cost?.free ? 1 : 0) || (a.cost?.inputPrice ?? Infinity) - (b.cost?.inputPrice ?? Infinity));
  }
  return cfg;
});
ipcMain.handle("devin:setModel", (_e, modelId: string) => devin.setModel(modelId));
ipcMain.handle("devin:setMode", (_e, modeId: string) => devin.setMode(modeId));
ipcMain.handle("devin:setConfig", (_e, configId: string, value: string) => devin.setConfigOption(configId, value));
ipcMain.handle("code:run", (_e, bin: string, code: string) => new Promise((res) => {
  const spec: Record<string, string[]> = { python3: ["-"], node: ["-"], bash: ["-s"] };
  const args = spec[bin];
  if (!args) return res({ ok: false, text: "Interprete non consentito" });
  let out = "";
  let p;
  try { p = spawn(bin, args, { timeout: 15000 }); } catch (e) { return res({ ok: false, text: String(e) }); }
  p.stdout.on("data", (d) => { if (out.length < 50_000) out += d; });
  p.stderr.on("data", (d) => { if (out.length < 50_000) out += d; });
  p.on("error", (e) => res({ ok: false, text: e.message }));
  p.on("close", (c) => res({ ok: c === 0, text: out.trim() || `(exit ${c ?? "?"})` }));
  p.stdin.write(code);
  p.stdin.end();
}));

ipcMain.handle("paste:save", async (_e, text: string) => {
  try {
    const dir = path.join(os.tmpdir(), "forgeagent-pasted");
    fs.mkdirSync(dir, { recursive: true });
    const name = `pasted_${new Date().toISOString().replace(/[:.]/g, "-")}.txt`;
    const p = path.join(dir, name);
    fs.writeFileSync(p, text, "utf8");
    return { ok: true, path: p, name };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
});

ipcMain.handle("dialog:pickDir", async () => {
  const r = await dialog.showOpenDialog(win!, { properties: ["openDirectory", "createDirectory"] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle("chats:list", async () => {
  let devinSessions: Awaited<ReturnType<typeof devin.listSessions>> = [];
  if (loadSettings().devinEnabled !== false) {
    try { devinSessions = await devin.listSessions(); } catch { /* devin acp unavailable */ }
  }
  devinSessions.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return { devin: devinSessions, local: chatStore.list() };
});

ipcMain.handle("chats:open", async (_e, arg: ChatOpenArg) => {
  if (arg.kind === "devin") {
    if (busy) return { ok: false, error: "busy" };
    try {
      await devin.loadSession(arg.sessionId, arg.cwd);
      return { ok: true, backend: "devin" };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }
  const chat = chatStore.get(arg.id);
  if (!chat) return { ok: false, error: "chat not found" };
  openai.loadTranscript(chat.id, chat.messages);
  return { ok: true, backend: chat.endpointId, messages: chat.messages };
});

ipcMain.handle("chats:delete", async (_e, arg: ChatDeleteArg) => {
  try {
    if (arg.kind === "devin") await devin.deleteSession(arg.id);
    else chatStore.remove(arg.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
});

ipcMain.handle("chat:cancel", async () => { openai.cancel(); await devin.cancel(); });
ipcMain.handle("chat:reset", () => { devin.dispose(); openai.reset(); });
ipcMain.handle("permission:resolve", (_e, id: string, ok: boolean) => {
  devin.resolvePermission(id, ok);
  openai.resolvePermission(id, ok);
});
ipcMain.handle("external:open", (_e, url: string) => shell.openExternal(url));

const createWindow = () => {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    title: "ForgeAgent",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false },
  });
  if (process.env.NODE_ENV === "development") win.loadURL("http://localhost:5174");
  else win.loadFile(path.join(__dirname, "../../dist/index.html"));
};

app.whenReady().then(() => {
  if (!app.isPackaged && process.platform === "darwin") app.dock?.setIcon(path.join(__dirname, "../../img/icon.iconset/icon_512x512@2x.png"));
  createWindow();
});
app.on("window-all-closed", () => {
  devin.dispose();
  openai.dispose();
  app.quit();
});
