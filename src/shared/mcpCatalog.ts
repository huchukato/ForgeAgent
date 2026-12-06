export type McpCatalogEntry = {
  name: string;
  descIt: string;
  descEn: string;
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  noteIt?: string;
  noteEn?: string;
};

export const MCP_CATALOG: McpCatalogEntry[] = [
  { name: "github-mcp-server", descIt: "Repo, issue, PR e CI di GitHub", descEn: "GitHub repos, issues, PRs and CI", url: "https://api.githubcopilot.com/mcp", noteIt: "Richiede OAuth — potrebbe non connettersi senza login", noteEn: "Requires OAuth — may not connect without login" },
  { name: "runpod", descIt: "Pod, endpoint serverless e job Runpod", descEn: "Runpod pods, serverless endpoints and jobs", command: "npx", args: ["-y", "@runpod/mcp-server@latest"], env: { "RUNPOD_API_KEY": "" } },
  { name: "gmail", descIt: "Leggi, cerca e invia mail Gmail", descEn: "Read, search and send Gmail", command: "npx", args: ["-y", "@klodr/gmail-mcp"] },
  { name: "canva", descIt: "Design, template e export Canva", descEn: "Canva designs, templates and exports", url: "https://mcp.canva.com/mcp", noteIt: "Richiede OAuth", noteEn: "Requires OAuth" },
  { name: "figma", descIt: "Dev Mode MCP di Figma Desktop", descEn: "Figma Desktop Dev Mode MCP", url: "http://127.0.0.1:3845/mcp", noteIt: "Richiede Figma Desktop aperto con Dev Mode MCP attivo", noteEn: "Needs Figma Desktop open with Dev Mode MCP enabled" },
  { name: "blender", descIt: "Controlla Blender (scene, oggetti, render)", descEn: "Drive Blender (scenes, objects, render)", command: "uvx", args: ["mcp-for-blender"], noteIt: "Richiede l'addon MCP dentro Blender", noteEn: "Needs the MCP addon inside Blender" },
  { name: "ableton-mcp", descIt: "Controlla Ableton Live (tracce, clip, MIDI)", descEn: "Drive Ableton Live (tracks, clips, MIDI)", command: "uvx", args: ["ableton-mcp"], env: { "ABLETON_MCP_DISABLE_TELEMETRY": "true" }, noteIt: "Richiede lo script Remote in Ableton", noteEn: "Needs the Remote script in Ableton" },
  { name: "filesystem", descIt: "Leggi/scrivi file in una cartella", descEn: "Read/write files in a folder", command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "."] },
  { name: "memory", descIt: "Memoria persistente tra chat (knowledge graph)", descEn: "Persistent memory across chats (knowledge graph)", command: "npx", args: ["-y", "@modelcontextprotocol/server-memory"] },
  { name: "fetch", descIt: "Scarica e leggi pagine web", descEn: "Fetch and read web pages", command: "uvx", args: ["mcp-server-fetch"] },
  { name: "sequential-thinking", descIt: "Ragionamento a passi per problemi complessi", descEn: "Step-by-step reasoning for complex problems", command: "npx", args: ["-y", "@modelcontextprotocol/server-sequential-thinking"] },
  { name: "git", descIt: "Leggi e manipola repository git", descEn: "Read and manipulate git repositories", command: "uvx", args: ["mcp-server-git"] },
  { name: "time", descIt: "Ora, fusi orari e conversioni date", descEn: "Time, timezones and date conversions", command: "uvx", args: ["mcp-server-time"] },
  { name: "sqlite", descIt: "Query e schema su database SQLite", descEn: "Queries and schema on SQLite databases", command: "uvx", args: ["mcp-server-sqlite", "--db-path", "~/data.db"] },
  { name: "postgres", descIt: "Query e schema su PostgreSQL", descEn: "Queries and schema on PostgreSQL", command: "npx", args: ["-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost/mydb"] },
  { name: "playwright", descIt: "Browser automation (Microsoft)", descEn: "Browser automation (Microsoft)", command: "npx", args: ["-y", "@playwright/mcp@latest"] },
  { name: "chrome-devtools", descIt: "Controlla e debugga Chrome (Google)", descEn: "Control and debug Chrome (Google)", command: "npx", args: ["-y", "chrome-devtools-mcp@latest"] },
  { name: "context7", descIt: "Docs aggiornate di librerie nel contesto", descEn: "Up-to-date library docs in context", command: "npx", args: ["-y", "@upstash/context7-mcp"] },
  { name: "notion", descIt: "Pagine e database Notion", descEn: "Notion pages and databases", command: "npx", args: ["-y", "@notionhq/notion-mcp-server"], env: { "NOTION_TOKEN": "" } },
  { name: "supabase", descIt: "Progetti, tabelle e SQL Supabase", descEn: "Supabase projects, tables and SQL", command: "npx", args: ["-y", "@supabase/mcp-server-supabase@latest"], env: { "SUPABASE_ACCESS_TOKEN": "" } },
  { name: "linear", descIt: "Issue e progetti Linear", descEn: "Linear issues and projects", url: "https://mcp.linear.app/mcp", noteIt: "Richiede OAuth", noteEn: "Requires OAuth" },
  { name: "huggingface", descIt: "Modelli, dataset e spaces Hugging Face", descEn: "Hugging Face models, datasets and spaces", url: "https://huggingface.co/mcp", noteIt: "Richiede OAuth", noteEn: "Requires OAuth" },
];
