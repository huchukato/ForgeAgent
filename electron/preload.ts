import { contextBridge, ipcRenderer } from "electron";
import type { Attachment, ChatDeleteArg, ChatEvent, ChatOpenArg, Settings } from "../src/shared/types.js";

contextBridge.exposeInMainWorld("forge", {
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (s: Settings) => ipcRenderer.invoke("settings:set", s),
  send: (backend: string, text: string, webSearch?: boolean, attachments?: Attachment[], reasoning?: string, cwd?: string, mode?: string, agent?: boolean, mcpFilter?: string[]) => ipcRenderer.invoke("chat:send", { backend, text, webSearch, attachments, reasoning, cwd, mode, agent, mcpFilter }),
  editMessage: (backend: string, turnIndex: number, text: string, webSearch?: boolean, reasoning?: string, mode?: string, cwd?: string, agent?: boolean) => ipcRenderer.invoke("chat:edit", { backend, turnIndex, text, webSearch, reasoning, mode, cwd, agent }),
  regenerate: (backend: string, webSearch?: boolean, reasoning?: string, mode?: string, cwd?: string, agent?: boolean) => ipcRenderer.invoke("chat:regenerate", { backend, webSearch, reasoning, mode, cwd, agent }),
  cancel: () => ipcRenderer.invoke("chat:cancel"),
  devinStatus: () => ipcRenderer.invoke("devin:status"),
  devinConfig: () => ipcRenderer.invoke("devin:config"),
  setDevinModel: (id: string) => ipcRenderer.invoke("devin:setModel", id),
  setDevinMode: (id: string) => ipcRenderer.invoke("devin:setMode", id),
  setDevinConfig: (configId: string, value: string) => ipcRenderer.invoke("devin:setConfig", configId, value),
  savePastedText: (text: string) => ipcRenderer.invoke("paste:save", text),
  runCode: (bin: string, code: string) => ipcRenderer.invoke("code:run", bin, code),
  checkUpdates: () => ipcRenderer.invoke("update:check"),
  downloadUpdate: (zipUrl?: string) => ipcRenderer.invoke("update:download", { zipUrl }),
  installUpdate: (newApp?: string) => ipcRenderer.invoke("update:install", { newApp }),
  onUpdateEvent: (cb: (e: { type: string; percent?: number; error?: string }) => void) => {
    const listener = (_: unknown, e: { type: string; percent?: number; error?: string }) => cb(e);
    ipcRenderer.on("update:event", listener);
    return () => ipcRenderer.removeListener("update:event", listener);
  },
  getShellEnv: () => ipcRenderer.invoke("shellenv:get"),
  pickDir: () => ipcRenderer.invoke("dialog:pickDir"),
  reset: () => ipcRenderer.invoke("chat:reset"),
  resolvePermission: (id: string, ok: boolean) => ipcRenderer.invoke("permission:resolve", id, ok),
  openExternal: (url: string) => ipcRenderer.invoke("external:open", url),
  setBraveKey: (key: string) => ipcRenderer.invoke("secrets:brave:set", key),
  hasBraveKey: () => ipcRenderer.invoke("secrets:brave:has"),
  fetchModelInfo: (model: string) => ipcRenderer.invoke("endpoints:modelInfo", { model }),
  fetchBilling: (baseURL: string, apiKey: string) => ipcRenderer.invoke("endpoints:billing", { baseURL, apiKey }),
  fetchModels: (baseURL: string, apiKey: string) => ipcRenderer.invoke("endpoints:fetchModels", { baseURL, apiKey }),
  mcpAdd: (spec: { name: string; command?: string; args?: string[]; env?: Record<string, string>; url?: string }) => ipcRenderer.invoke("mcp:add", spec),
  mcpRemove: (name: string) => ipcRenderer.invoke("mcp:remove", name),
  mcpStatus: () => ipcRenderer.invoke("mcp:status"),
  mcpReconnect: (name: string) => ipcRenderer.invoke("mcp:reconnect", name),
  listChats: () => ipcRenderer.invoke("chats:list"),
  openChat: (arg: ChatOpenArg) => ipcRenderer.invoke("chats:open", arg),
  deleteChat: (arg: ChatDeleteArg) => ipcRenderer.invoke("chats:delete", arg),
  onEvent: (cb: (e: ChatEvent) => void) => {
    const listener = (_: unknown, e: ChatEvent) => cb(e);
    ipcRenderer.on("chat:event", listener);
    return () => ipcRenderer.removeListener("chat:event", listener);
  },
});
