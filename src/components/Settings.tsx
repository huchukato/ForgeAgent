import { useState } from "react";
import { Globe, Plug, ScrollText, SlidersHorizontal, Boxes, X } from "lucide-react";
import { useT } from "../i18n";
import type { Endpoint, Prompt, Settings as S } from "../shared/types";

const blank = (): Endpoint => ({ id: crypto.randomUUID(), name: "", baseURL: "", apiKey: "", model: "", enabled: true });
const input = "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-amber-500";

const H = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-2 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
    <span className="h-3 w-[3px] rounded-full bg-amber-500" />{children}
  </h3>
);

type Cat = "general" | "endpoints" | "prompts" | "mcp" | "search";
const CATS: { id: Cat; it: string; en: string; icon: React.ReactNode }[] = [
  { id: "general", it: "Generale", en: "General", icon: <SlidersHorizontal size={15} /> },
  { id: "endpoints", it: "Endpoint", en: "Endpoints", icon: <Plug size={15} /> },
  { id: "prompts", it: "Prompt", en: "Prompts", icon: <ScrollText size={15} /> },
  { id: "mcp", it: "MCP", en: "MCP", icon: <Boxes size={15} /> },
  { id: "search", it: "Ricerca", en: "Search", icon: <Globe size={15} /> },
];

export function Settings({ settings, mcpAvailable, braveKeySet, onSave, onMcpAdded, onClose }: {
  settings: S;
  mcpAvailable: string[];
  braveKeySet: boolean;
  onSave: (s: S, braveKey: string) => void;
  onMcpAdded: (names: string[]) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [s, setS] = useState<S>(settings);
  const [brave, setBrave] = useState("");
  const [cat, setCat] = useState<Cat>("general");
  const [modelFetch, setModelFetch] = useState<Record<string, { loading?: boolean; models?: string[]; error?: string }>>({});
  const [addMode, setAddMode] = useState<"cmd" | "url" | "json">("cmd");
  const [addName, setAddName] = useState("");
  const [addCmd, setAddCmd] = useState("");
  const [addUrl, setAddUrl] = useState("");
  const [addEnv, setAddEnv] = useState("");
  const [addJson, setAddJson] = useState("");
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [addBusy, setAddBusy] = useState(false);

  const setEp = (i: number, patch: Partial<Endpoint>) =>
    setS({ ...s, endpoints: s.endpoints.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const setP = (i: number, patch: Partial<Prompt>) =>
    setS({ ...s, prompts: s.prompts.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const setVar = (i: number, j: number, patch: Partial<Prompt["variables"][number]>) =>
    setP(i, { variables: s.prompts[i].variables.map((v, k) => (k === j ? { ...v, ...patch } : v)) });
  const toggleMcp = (name: string) =>
    setS({ ...s, mcpServers: s.mcpServers.includes(name) ? s.mcpServers.filter((n) => n !== name) : [...s.mcpServers, name] });

  const general = (
    <>
      <H>{t("Aspetto", "Appearance")}</H>
      <div className="mb-4 flex w-fit gap-1 rounded-lg bg-surface p-1 text-xs">
        {(["system", "light", "dark"] as const).map((th) => (
          <button key={th} onClick={() => setS({ ...s, theme: th })} className={`rounded-md px-4 py-1.5 ${s.theme === th ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>{({ system: t("Sistema", "System"), light: t("Chiaro", "Light"), dark: t("Scuro", "Dark") })[th]}</button>
        ))}
      </div>
      <H>{t("Lingua", "Language")}</H>
      <div className="mb-6 flex w-fit gap-1 rounded-lg bg-surface p-1 text-xs">
        {([["auto", t("Sistema", "System")], ["it", "Italiano"], ["en", "English"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setS({ ...s, language: id })} className={`rounded-md px-4 py-1.5 ${(s.language ?? "auto") === id ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>{label}</button>
        ))}
      </div>
      <H>{t("Loop agente", "Agent loop")}</H>
      <div className="mb-6 grid grid-cols-2 items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted">{t("Iterazioni max", "Max iterations")}
          <input type="number" min={1} className={input} value={s.maxIterations} onChange={(e) => setS({ ...s, maxIterations: Number(e.target.value) })} />
        </label>
        <label className="flex items-center gap-2 pb-2"><input type="checkbox" className="accent-amber-500" checked={s.gateDestructive} onChange={(e) => setS({ ...s, gateDestructive: e.target.checked })} /> {t("Chiedi prima dei tool di scrittura", "Ask before write tools")}</label>
      </div>
    </>
  );

  const endpoints = (
    <>
      {s.endpoints.map((e, i) => (
        <div key={e.id} className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface p-3">
          <input className={input} placeholder={t("Nome", "Name")} value={e.name} onChange={(ev) => setEp(i, { name: ev.target.value })} />
          <div className="flex flex-col gap-1">
            <div className="flex gap-2">
              <input className={input} list={`models-${e.id}`} placeholder={t("Modello (es. glm-5.3)", "Model (e.g. glm-5.3)")} value={e.model} onChange={(ev) => setEp(i, { model: ev.target.value })} />
              <button
                className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-xs hover:border-amber-500 disabled:opacity-50"
                disabled={modelFetch[e.id]?.loading || !e.baseURL || !e.apiKey}
                onClick={async () => {
                  setModelFetch((m) => ({ ...m, [e.id]: { loading: true } }));
                  const r = await window.forge.fetchModels(e.baseURL, e.apiKey);
                  if (r.ok) {
                    setModelFetch((m) => ({ ...m, [e.id]: { models: r.models } }));
                    if (r.models.length === 1) setEp(i, { model: r.models[0] });
                  } else {
                    setModelFetch((m) => ({ ...m, [e.id]: { error: r.error } }));
                  }
                }}
              >{modelFetch[e.id]?.loading ? "…" : "Fetch"}</button>
            </div>
            <datalist id={`models-${e.id}`}>
              {(modelFetch[e.id]?.models ?? []).map((m) => <option key={m} value={m} />)}
            </datalist>
            {modelFetch[e.id]?.models && modelFetch[e.id]!.models!.length > 1 && (
              <span className="text-xs text-muted">{modelFetch[e.id]!.models!.length} {t("modelli", "models")}</span>
            )}
            {modelFetch[e.id]?.error && <span className="text-xs text-danger-400">{modelFetch[e.id]!.error}</span>}
          </div>
          <input className={`col-span-2 ${input}`} placeholder="Base URL (…/openai/v1)" value={e.baseURL} onChange={(ev) => setEp(i, { baseURL: ev.target.value })} />
          <input className={`col-span-2 ${input}`} type="password" placeholder="API key" value={e.apiKey} onChange={(ev) => setEp(i, { apiKey: ev.target.value })} />
          <details className="col-span-2">
            <summary className="cursor-pointer text-xs text-muted">{t("Impostazioni aggiuntive", "Additional settings")}</summary>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="col-span-2 flex flex-col gap-1 text-xs text-muted">Max tokens
                <input type="number" min={1} className={input} placeholder="4096" value={e.maxTokens ?? ""} onChange={(ev) => setEp(i, { maxTokens: ev.target.value === "" ? undefined : Number(ev.target.value) })} />
                <span>{t("Numero massimo di token da generare.", "Maximum tokens to generate.")}</span>
              </label>
              <label className="col-span-2 flex flex-col gap-1 text-xs text-muted">Temperature
                <input type="number" step={0.1} min={0} max={2} className={input} placeholder="default" value={e.temperature ?? ""} onChange={(ev) => setEp(i, { temperature: ev.target.value === "" ? undefined : Number(ev.target.value) })} />
                <span>{t("Valori bassi = risposte più deterministiche.", "Lower values = more deterministic responses.")}</span>
              </label>
              <label className="col-span-2 flex flex-col gap-1 text-xs text-muted">Top P
                <input type="number" step={0.05} min={0} max={1} className={input} placeholder="default" value={e.topP ?? ""} onChange={(ev) => setEp(i, { topP: ev.target.value === "" ? undefined : Number(ev.target.value) })} />
                <span>{t("Nucleus sampling: considera solo i token nella massa di probabilità superiore.", "Nucleus sampling: only considers tokens in the top probability mass.")}</span>
              </label>
              <label className="col-span-2 flex flex-col gap-1 text-xs text-muted">Vision
                <span className="flex items-center gap-2"><input type="checkbox" className="accent-amber-500" checked={e.vision ?? false} onChange={(ev) => setEp(i, { vision: ev.target.checked || undefined })} /> <span className="text-ink">{t("vede le immagini", "sees images")}</span></span>
                <span>{t("Attivalo se il modello accetta immagini in input. Lascialo spento per i modelli solo-testo.", "Enable if the model accepts image input. Leave off for text-only models.")}</span>
              </label>
              <label className="col-span-2 flex flex-col gap-1 text-xs text-muted">System prompt
                <textarea rows={2} className={input} placeholder={t("es. Sei un generatore di prompt per MMH3/Qwen VL…", "e.g. You are a prompt generator for MMH3/Qwen VL…")} value={e.systemPrompt ?? ""} onChange={(ev) => setEp(i, { systemPrompt: ev.target.value || undefined })} />
                <span>{t("Istruzione fissa iniettata a inizio di ogni richiesta — per preset personalizzati.", "Fixed instruction injected at the start of every request — for custom presets.")}</span>
              </label>
              <label className="col-span-2 flex flex-col gap-1 text-xs text-muted">{t("Ragionamento", "Reasoning")}
                <span className="flex flex-wrap gap-1.5">
                  {["low", "medium", "high", "xhigh", "max"].map((lv) => {
                    const on = e.reasoningLevels?.includes(lv) ?? false;
                    return (
                      <button key={lv} type="button" onClick={() => setEp(i, { reasoningLevels: on ? e.reasoningLevels!.filter((x) => x !== lv) : [...(e.reasoningLevels ?? []), lv] })}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${on ? "border-amber-500 bg-amber-500/15 text-amber-500" : "border-line text-muted hover:border-muted"}`}>
                        {lv}
                      </button>
                    );
                  })}
                </span>
                <span>{t("Livelli che il modello supporta (es. GLM: low·medium·high, Qwen3.8: low·medium·xhigh). Nessuno = nascondi il controllo in chat.", "Levels the model supports (e.g. GLM: low·medium·high, Qwen3.8: low·medium·xhigh). None = hide the control in chat.")}</span>
              </label>
            </div>
          </details>
          <div className="col-span-2 flex justify-between text-xs text-muted">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-amber-500" checked={e.enabled} onChange={(ev) => setEp(i, { enabled: ev.target.checked })} /> {t("attivo", "enabled")}</label>
            <button className="text-danger-400" onClick={() => setS({ ...s, endpoints: s.endpoints.filter((_, j) => j !== i) })}>{t("rimuovi", "remove")}</button>
          </div>
        </div>
      ))}
      <button className="rounded-lg border border-line px-3 py-1.5 text-xs hover:border-amber-500" onClick={() => setS({ ...s, endpoints: [...s.endpoints, blank()] })}>+ {t("Aggiungi endpoint", "Add endpoint")}</button>
    </>
  );

  const [pi, setPi] = useState(0);
  const cur = s.prompts[Math.min(pi, s.prompts.length - 1)];

  const prompts = (
    <div className="flex h-full min-h-0 gap-4">
      <div className="flex w-44 shrink-0 flex-col rounded-xl border border-line bg-surface">
        <div className="flex-1 overflow-y-auto p-1">
          {s.prompts.map((p, i) => (
            <button key={i} onClick={() => setPi(i)} className={`block w-full truncate rounded-lg px-3 py-2 text-left text-sm ${i === pi ? "bg-selection text-ink" : "text-muted hover:bg-selection/60"}`}>
              {p.name || t("(senza nome)", "(untitled)")}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-line p-1.5">
          <button
            className="rounded-lg p-1.5 text-muted hover:bg-line/60 hover:text-ink"
            title={t("Aggiungi prompt", "Add prompt")}
            onClick={() => { setS({ ...s, prompts: [...s.prompts, { id: "prompt-" + (s.prompts.length + 1), name: t("Nuovo prompt", "New prompt"), template: "", variables: [] }] }); setPi(s.prompts.length); }}
          >+</button>
          <button
            className="rounded-lg p-1.5 text-muted hover:bg-line/60 hover:text-danger-400"
            title={t("Rimuovi prompt", "Remove prompt")}
            onClick={() => { setS({ ...s, prompts: s.prompts.filter((_, k) => k !== pi) }); setPi(0); }}
          >−</button>
        </div>
      </div>
      {cur ? (
        <div className="min-w-0 flex-1">
          <div className="mb-2 grid grid-cols-2 gap-2">
            <input className={input} placeholder={t("Nome", "Name")} value={cur.name} onChange={(e) => setP(pi, { name: e.target.value })} />
            <input className={input} placeholder={t("id — usato come /id", "id — used as /id")} value={cur.id} onChange={(e) => setP(pi, { id: e.target.value.replace(/[^a-z0-9-]/g, "") })} />
          </div>
          <textarea className={`${input} min-h-24 font-mono text-xs`} placeholder={t("Template — usa @{{nome}} per le variabili", "Template — use @{{name}} for variables")} value={cur.template} onChange={(e) => setP(pi, { template: e.target.value })} />
          <div className="mt-3 flex flex-col gap-1.5">
            {cur.variables.map((v, j) => (
              <div key={j} className="flex items-center gap-2 text-xs">
                <input className="w-28 rounded-lg border border-line bg-bg px-2 py-1" placeholder="name" value={v.name} onChange={(e) => setVar(pi, j, { name: e.target.value })} />
                <select className="rounded-lg border border-line bg-bg px-2 py-1" value={v.type} onChange={(e) => setVar(pi, j, { type: e.target.value as "input" | "select", options: e.target.value === "select" ? v.options ?? [] : undefined })}>
                  <option value="input">input</option>
                  <option value="select">select</option>
                </select>
                {v.type === "select" && <input className="flex-1 rounded-lg border border-line bg-bg px-2 py-1" placeholder={t("opzione, opzione, …", "option, option, …")} value={(v.options ?? []).join(", ")} onChange={(e) => setVar(pi, j, { options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) })} />}
                <button className="text-danger-400" onClick={() => setP(pi, { variables: cur.variables.filter((_, k) => k !== j) })}>✕</button>
              </div>
            ))}
            <button className="w-fit text-xs text-muted hover:text-ink" onClick={() => setP(pi, { variables: [...cur.variables, { name: "", type: "input" }] })}>+ {t("variabile", "variable")}</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-muted">{t("Nessun prompt — premi + per aggiungerne uno", "No prompts — press + to add one")}</div>
      )}
    </div>
  );

  const addServer = async () => {
    let spec: { name: string; command?: string; args?: string[]; env?: Record<string, string>; url?: string };
    try {
      if (addMode === "json") {
        let j = JSON.parse(addJson);
        if (j.mcpServers && typeof j.mcpServers === "object") j = j.mcpServers;
        let name = addName.trim();
        let body = j;
        if (j.command || j.url) name = name || String(j.name ?? "");
        else {
          const k = Object.keys(j)[0];
          if (!k || typeof j[k] !== "object" || !j[k]) throw new Error("no server entry found");
          name = name || k;
          body = j[k];
        }
        spec = { name, command: body.command, args: body.args, env: body.env, url: body.url };
      } else if (addMode === "url") {
        spec = { name: addName.trim(), url: addUrl.trim() };
      } else {
        const parts = addCmd.trim().split(/\s+/).filter(Boolean);
        const env: Record<string, string> = {};
        for (const line of addEnv.split("\n")) {
          const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
          if (m) env[m[1]] = m[2];
        }
        spec = { name: addName.trim(), command: parts[0], args: parts.slice(1), env };
      }
    } catch (e) {
      setAddMsg({ ok: false, text: (e as Error).message });
      return;
    }
    if (!spec.name) { setAddMsg({ ok: false, text: t("nome richiesto", "name required") }); return; }
    setAddBusy(true);
    const r = await window.forge.mcpAdd(spec);
    setAddBusy(false);
    if (r.ok) {
      onMcpAdded(r.mcpAvailable);
      setS((p) => ({ ...p, mcpServers: [...new Set([...p.mcpServers, spec.name])] }));
      setAddMsg({ ok: true, text: t(`aggiunto "${spec.name}"`, `added "${spec.name}"`) });
      setAddName(""); setAddCmd(""); setAddUrl(""); setAddEnv(""); setAddJson("");
    } else setAddMsg({ ok: false, text: r.error });
  };

  const mcp = (
    <>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {mcpAvailable.length === 0 && <span className="text-muted">{t("nessuno trovato", "none found")}</span>}
        {mcpAvailable.map((n) => (
          <span key={n} className="group flex items-center gap-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-amber-500" checked={s.mcpServers.includes(n)} onChange={() => toggleMcp(n)} /> {n}
            </label>
            <button
              className="rounded p-0.5 text-muted opacity-0 transition hover:text-danger-400 group-hover:opacity-100"
              title={t("Rimuovi server", "Remove server")}
              onClick={() => {
                if (!confirm(t(`Rimuovere "${n}" dalla config MCP? Sparirà anche da Devin.`, `Remove "${n}" from the MCP config? It will also disappear from Devin.`))) return;
                void window.forge.mcpRemove(n).then((r) => {
                  if (r.ok) { onMcpAdded(r.mcpAvailable); setS((p) => ({ ...p, mcpServers: p.mcpServers.filter((x) => x !== n) })); }
                });
              }}
            >
              <X size={13} />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-6">
        <H>{t("Aggiungi server", "Add server")}</H>
        <div className="mb-3 flex w-fit gap-1 rounded-lg bg-surface p-1 text-xs">
          {([["cmd", t("Comando", "Command")], ["url", "HTTP URL"], ["json", t("Incolla JSON", "Paste JSON")]] as const).map(([id, label]) => (
            <button key={id} onClick={() => { setAddMode(id); setAddMsg(null); }} className={`rounded-md px-3 py-1.5 ${addMode === id ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>{label}</button>
          ))}
        </div>
        <div className="mb-2 grid grid-cols-2 gap-2">
          <input className={input} placeholder={t("Nome", "Name")} value={addName} onChange={(e) => setAddName(e.target.value)} />
          {addMode === "cmd" && <input className={input} placeholder="npx -y @foo/mcp --flag x" value={addCmd} onChange={(e) => setAddCmd(e.target.value)} />}
          {addMode === "url" && <input className={input} placeholder="https://…/mcp" value={addUrl} onChange={(e) => setAddUrl(e.target.value)} />}
        </div>
        {addMode === "cmd" && <textarea className={`${input} mb-2 min-h-14 font-mono text-xs`} placeholder={t("Env, un KEY=VALUE per riga (opzionale)", "Env, one KEY=VALUE per line (optional)")} value={addEnv} onChange={(e) => setAddEnv(e.target.value)} />}
        {addMode === "json" && <textarea className={`${input} mb-2 min-h-24 font-mono text-xs`} placeholder={'{"my-server": {"command": "…"}}  or  {"mcpServers": {…}}'} value={addJson} onChange={(e) => setAddJson(e.target.value)} />}
        <div className="flex items-center gap-3">
          <button className="rounded-lg border border-line px-3 py-1.5 text-xs hover:border-amber-500 disabled:opacity-50" disabled={addBusy} onClick={addServer}>{addBusy ? t("Aggiungo…", "Adding…") : t("Aggiungi", "Add")}</button>
          {addMsg && <span className={`text-xs ${addMsg.ok ? "text-muted" : "text-danger-400"}`}>{addMsg.text}</span>}
        </div>
      </div>
    </>
  );

  const search = (
    <>
      <H>{t("Motore", "Engine")}</H>
      <div className="mb-4 flex w-fit gap-1 rounded-lg bg-surface p-1 text-xs">
        {(["google", "bing", "ddg", "wiki", "brave"] as const).map((e) => (
          <button key={e} onClick={() => setS({ ...s, searchEngine: e })} className={`rounded-md px-3 py-1.5 capitalize ${s.searchEngine === e ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>{e === "wiki" ? "Wikipedia" : e === "ddg" ? "DuckDuckGo" : e}</button>
        ))}
      </div>
      {s.searchEngine === "brave" ? (
        <>
          <input type="password" className={input} placeholder={braveKeySet ? "••••••••••••••••" : "Brave Search API key"} value={brave} onChange={(e) => setBrave(e.target.value)} />
          <span className="text-xs text-muted">{braveKeySet ? t("Chiave salvata, cifrata nel Portachiavi macOS. Scrivine una nuova per sostituirla.", "Key saved, encrypted in the macOS Keychain. Type a new one to replace it.") : t("Prendi una chiave su brave.com/search/api — salvata cifrata nel Portachiavi macOS.", "Get a key at brave.com/search/api — stored encrypted in the macOS Keychain.")}</span>
        </>
      ) : s.searchEngine === "wiki" ? (
        <span className="text-xs text-muted">{t("Gratis, nessuna chiave. Solo Wikipedia — va bene per i fatti, debole per le notizie.", "Free, no key. Wikipedia only — good for facts, weak for news.")}</span>
      ) : (
        <span className="text-xs text-muted">{t("Gratis. Cerca su {0} in una finestra nascosta in-app — nessuna chiave API.", "Free. Searches {0} in a hidden in-app window — no API key.", ({ google: "google.com", bing: "bing.com", ddg: "duckduckgo.com" } as Record<string, string>)[s.searchEngine] ?? s.searchEngine)}</span>
      )}
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-500" checked={s.webSearch} onChange={(e) => setS({ ...s, webSearch: e.target.checked })} /> {t("Ricerca web per gli endpoint", "Web search for endpoints")}</label>
    </>
  );

  const body: Record<Cat, React.ReactNode> = { general, endpoints, prompts, mcp, search };

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="flex h-[560px] w-[720px] overflow-hidden rounded-2xl border border-line bg-panel text-sm shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <nav className="flex w-44 shrink-0 flex-col gap-0.5 border-r border-line bg-panel p-2">
          {CATS.map((c) => (
            <button key={c.id} onClick={() => setCat(c.id)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left ${cat === c.id ? "bg-selection text-ink" : "text-muted hover:bg-selection/60"}`}>
              {c.icon}{t(c.it, c.en)}
            </button>
          ))}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-line px-5 py-3 font-medium">{t(CATS.find((c) => c.id === cat)?.it ?? "", CATS.find((c) => c.id === cat)?.en)}</div>
          <div className="flex flex-1 flex-col overflow-y-auto p-5">{cat === "prompts" ? <div className="min-h-0 flex-1">{body[cat]}</div> : body[cat]}</div>
          <div className="flex justify-end gap-2 border-t border-line p-3">
            <button className="rounded-lg border border-line px-4 py-2 hover:bg-line/50" onClick={onClose}>{t("Annulla", "Cancel")}</button>
            <button className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-amber-950 hover:bg-amber-400" onClick={() => onSave(s, brave.trim())}>{t("Salva", "Save")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
