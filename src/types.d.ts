import type { Attachment, ChatDeleteArg, ChatEvent, ChatMessage, ChatOpenArg, DevinSessionInfo, LocalChatInfo, Settings } from "./shared/types";

declare global {
  interface Window {
    forge: {
      getSettings: () => Promise<{ settings: Settings; mcpAvailable: string[]; mcpSpecs: Record<string, { command?: string; args?: string[]; url?: string; env?: Record<string, string> }> }>;
      setSettings: (s: Settings) => Promise<boolean>;
      send: (backend: string, text: string, webSearch?: boolean, attachments?: Attachment[], reasoning?: string, cwd?: string, mode?: string, agent?: boolean, mcpFilter?: string[]) => Promise<{ ok: boolean; error?: string }>;
      editMessage: (backend: string, turnIndex: number, text: string, webSearch?: boolean, reasoning?: string, mode?: string, cwd?: string, agent?: boolean) => Promise<{ ok: boolean; error?: string }>;
      regenerate: (backend: string, webSearch?: boolean, reasoning?: string, mode?: string, cwd?: string, agent?: boolean) => Promise<{ ok: boolean; error?: string }>;
      cancel: () => Promise<void>;
      devinStatus: () => Promise<{ installed: boolean; authed: boolean }>;
      devinConfig: () => Promise<{ model: { current: string; options: { value: string; name: string; cost: { free: boolean; label: string } | null }[] } | null; mode: { current: string; options: { value: string; name: string }[] } | null; thinking: { current: string; options: { value: string; name: string }[] } | null; speed: { current: string; options: { value: string; name: string }[] } | null } | null>;
      setDevinModel: (id: string) => Promise<void>;
      setDevinMode: (id: string) => Promise<void>;
      setDevinConfig: (configId: string, value: string) => Promise<void>;
      savePastedText: (text: string) => Promise<{ ok: true; path: string; name: string } | { ok: false; error: string }>;
      runCode: (bin: string, code: string) => Promise<{ ok: boolean; text: string }>;
      checkUpdates: () => Promise<{ upToDate?: boolean; auto?: boolean; current?: string; latest?: string; releaseUrl?: string; downloadUrl?: string; zipUrl?: string; notes?: string; error?: string }>;
      downloadUpdate: (zipUrl?: string) => Promise<{ ok: boolean; newApp?: string; error?: string }>;
      installUpdate: (newApp?: string) => Promise<void>;
      onUpdateEvent: (cb: (e: { type: string; percent?: number; error?: string }) => void) => () => void;
      getShellEnv: () => Promise<Record<string, string>>;
      pickDir: () => Promise<string | null>;
      reset: () => Promise<void>;
      resolvePermission: (id: string, ok: boolean) => Promise<void>;
      openExternal: (url: string) => Promise<void>;
      setBraveKey: (key: string) => Promise<boolean>;
      hasBraveKey: () => Promise<boolean>;
      fetchModelInfo: (model: string) => Promise<{ ok: true; contextLen: number | null; vision?: boolean } | { ok: false; error: string }>;
      fetchBilling: (baseURL: string, apiKey: string) => Promise<{ ok: true; total: number } | { ok: false; error: string }>;
      fetchModels: (baseURL: string, apiKey: string) => Promise<{ ok: true; models: string[] } | { ok: false; error: string }>;
      mcpAdd: (spec: { name: string; command?: string; args?: string[]; env?: Record<string, string>; url?: string }) => Promise<{ ok: true; mcpAvailable: string[] } | { ok: false; error: string }>;
      mcpRemove: (name: string) => Promise<{ ok: true; mcpAvailable: string[] } | { ok: false; error: string }>;
      mcpStatus: () => Promise<Record<string, { tools?: number; error?: string }>>;
      mcpReconnect: (name: string) => Promise<{ ok: boolean; error?: string; status?: Record<string, { tools?: number; error?: string }> }>;
      listChats: () => Promise<{ devin: DevinSessionInfo[]; local: LocalChatInfo[] }>;
      openChat: (arg: ChatOpenArg) => Promise<{ ok: boolean; error?: string; backend?: string; messages?: ChatMessage[] }>;
      deleteChat: (arg: ChatDeleteArg) => Promise<{ ok: boolean; error?: string }>;
      onEvent: (cb: (e: ChatEvent) => void) => () => void;
    };
  }
}
export {};
