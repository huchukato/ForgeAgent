export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "think"; text: string }
  | { type: "user"; text: string }
  | { type: "tool"; id: string; name: string; status: string; args?: unknown; result?: string }
  | { type: "permission"; id: string; title: string; options: { optionId: string; name: string; kind: string }[] }
  | { type: "usage"; cost?: number; model: string; inTok?: number; outTok?: number; ctx?: number; priceIn?: number; priceOut?: number }
  | { type: "error"; message: string }
  | { type: "done" };

export type DevinSessionInfo = { sessionId: string; title: string; cwd: string; updatedAt: string; locked: boolean };
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type LocalChatInfo = { id: string; endpointId: string; title: string; createdAt: number; updatedAt: number };
export type LocalChat = LocalChatInfo & { messages: ChatMessage[] };
export type ChatOpenArg = { kind: "devin"; sessionId: string; cwd: string } | { kind: "local"; id: string };
export type ChatDeleteArg = { kind: "devin" | "local"; id: string };

export type Attachment = { name: string; mime: string; kind: "image" | "video" | "audio" | "doc" | "text"; data: string; path?: string };

export type PromptVar = { name: string; type: "input" | "select"; options?: string[] };
export type Prompt = { id: string; name: string; template: string; variables: PromptVar[] };

export type Endpoint = {
  id: string;
  name: string;
  baseURL: string;
  apiKey: string;
  model: string;
  models?: string[];
  contextLen?: number;
  enabled: boolean;
  provider?: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  reasoningEffort?: string;
  reasoningLevels?: string[];
  systemPrompt?: string;
  vision?: boolean;
  priceIn?: number;
  priceOut?: number;
};

export type Settings = {
  endpoints: Endpoint[];
  mcpServers: string[];
  maxIterations: number;
  gateDestructive: boolean;
  theme: "system" | "light" | "dark";
  language?: "auto" | "it" | "en";
  webSearch: boolean;
  searchEngine: "google" | "bing" | "ddg" | "wiki" | "brave";
  prompts: Prompt[];
  onboarded?: boolean;
  devinEnabled?: boolean;
};

export type BackendId = "devin" | string;
