import fs from "fs";
import os from "os";
import path from "path";

export const MCP_CONFIG_PATH = path.join(os.homedir(), ".config", "devin", "mcp_config.json");

export type McpServerSpec = { command?: string; args?: string[]; env?: Record<string, string>; url?: string };
type McpConfig = { mcpServers?: Record<string, McpServerSpec & Record<string, unknown>> } & Record<string, unknown>;

export const readMcpConfig = (): McpConfig => {
  try { return JSON.parse(fs.readFileSync(MCP_CONFIG_PATH, "utf8")); } catch { return {}; }
};

const writeMcpConfig = (cfg: McpConfig) => {
  const tmp = `${MCP_CONFIG_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2));
  fs.renameSync(tmp, MCP_CONFIG_PATH);
};

export const addMcpServer = (name: string, spec: McpServerSpec): { ok: true; entry: McpServerSpec } | { ok: false; error: string } => {
  if (!/^[A-Za-z0-9_-]+$/.test(name)) return { ok: false, error: "invalid name — use letters, numbers, - and _" };
  if (spec.command && spec.url) return { ok: false, error: "specify either command or url, not both" };
  if (spec.url) {
    try { new URL(spec.url); } catch { return { ok: false, error: "invalid url" }; }
  } else if (!spec.command) return { ok: false, error: "command or url required" };
  const cfg = readMcpConfig();
  const servers = { ...(cfg.mcpServers ?? {}) };
  if (servers[name]) return { ok: false, error: `server "${name}" already exists` };
  const entry: McpServerSpec = {};
  if (spec.command) entry.command = spec.command;
  if (spec.args?.length) entry.args = spec.args;
  if (spec.env && Object.keys(spec.env).length) entry.env = spec.env;
  if (spec.url) entry.url = spec.url;
  servers[name] = entry;
  cfg.mcpServers = servers;
  writeMcpConfig(cfg);
  return { ok: true, entry };
};

export const removeMcpServer = (name: string): { ok: boolean; error?: string } => {
  const cfg = readMcpConfig();
  const servers = { ...(cfg.mcpServers ?? {}) };
  if (!servers[name]) return { ok: false, error: `server "${name}" non trovato` };
  delete servers[name];
  cfg.mcpServers = servers;
  writeMcpConfig(cfg);
  return { ok: true };
};
