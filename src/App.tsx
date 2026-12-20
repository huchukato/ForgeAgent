import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, BookOpen, Brain, ChevronDown, FileText, Film, FolderOpen, Globe, History, MessageSquare, MessageSquareQuote, Music, Paperclip, PanelLeft, PanelRight, Plug, Plus, Settings as SettingsIcon, ShieldCheck, Square, TriangleAlert, Wrench, X } from "lucide-react";
import type { Attachment, ChatEvent, ChatOpenArg, Endpoint, Settings } from "./shared/types";
import { Settings as SettingsPanel } from "./components/Settings";
import Onboarding from "./components/Onboarding";
import { Artifacts, Artifact } from "./components/Artifacts";
import { Message, ThinkBlock, ToolCard, PermissionCard } from "./components/Chat";
import type { Citations } from "./components/Markdown";
import { PromptMenu, VarForm } from "./components/PromptMenu";
import { HistoryDrawer } from "./components/HistoryDrawer";
import type { Prompt } from "./shared/types";
import { LangContext, makeT, resolveLang } from "./i18n";

type Item = { kind: "user"; text: string; atts?: Attachment[] } | { kind: "assistant"; text: string } | ChatEvent & { kind: "event" };

const PRICES: Record<string, { in: number; out: number }> = {
  "glm-5.3": { in: 0.77, out: 2.42 },
  "Qwen/Qwen3-32B-AWQ": { in: 10, out: 10 },
  "kimi-k2.6": { in: 0.95, out: 4 },
  "kimi-k2.7-code": { in: 0.95, out: 4 },
  "kimi-k3": { in: 3, out: 15 },
  "kimi-k3.1-pro": { in: 2, out: 10 },
  "kimi-k3.1-pro-highspeed": { in: 4, out: 20 },
};

const EMPTY: Settings = { endpoints: [], mcpServers: [], maxIterations: 12, gateDestructive: true, webSearch: false, searchEngine: "google", theme: "system", prompts: [] };

const MODE_SEQ = ["smart", "auto", "plan", "ask"];
const MODE_LABEL: Record<string, string> = { smart: "Smart", auto: "Auto", plan: "Plan", ask: "Chiedi" };

const openError = (err: string | undefined, t: (it: string, en?: string, ...a: (string | number)[]) => string) => {
  const m = err?.match(/Session '(.+)' is already open in another process \(PID (\d+)\)/);
  if (m) return t(`La sessione "{0}" è già aperta in un altro processo (PID {1}). Chiudi l'altra istanza per riprenderla qui.`, `Session "{0}" is already open in another process (PID {1}). Close the other instance to resume it here.`, m[1], m[2]);
  return err;
};

export default function App() {
  const [settings, setSettings] = useState<Settings>(EMPTY);
  const lang = resolveLang(settings.language);
  const t = makeT(lang);
  const [mcpAvailable, setMcpAvailable] = useState<string[]>([]);
  const [mcpSpecs, setMcpSpecs] = useState<Record<string, { command?: string; args?: string[]; url?: string }>>({});
  const [backend, setBackend] = useState<string>("devin");
  const [items, setItems] = useState<Item[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [usage, setUsage] = useState({ inTok: 0, outTok: 0, cost: 0, priced: false, ctx: 0 });
  const [todayCost, setTodayCost] = useState<number | null>(null);
  const mcpEnabledNames = Object.keys(mcpSpecs).filter((n) => settings.mcpServers.includes(n));
  const [showSettings, setShowSettings] = useState(false);
  const [addEndpoint, setAddEndpoint] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  const [artifact, setArtifact] = useState<Artifact | null>(null);
  const [citations, setCitations] = useState<Citations>({});
  const [resolved, setResolved] = useState<Record<string, boolean>>({});
  const [braveKeySet, setBraveKeySet] = useState(false);
  const [web, setWeb] = useState(false);
  const [devinModel, setDevinModel] = useState<{ current: string; options: { value: string; name: string; cost: { free: boolean; label: string } | null }[] } | null>(null);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [reasoning, setReasoning] = useState("");
  const [editTurn, setEditTurn] = useState<{ index: number; turn: number } | null>(null);
  const [cwd, setCwd] = useState("");
  const [mode, setMode] = useState("smart");
  const [chatMode, setChatMode] = useState<"agent" | "chat">("chat");
  const [mcpPick, setMcpPick] = useState<string[] | null>([]);
  const [mcpMenuOpen, setMcpMenuOpen] = useState(false);
  const [promptMenuOpen, setPromptMenuOpen] = useState(false);
  const [devinMode, setDevinMode] = useState<{ current: string; options: { value: string; name: string }[] } | null>(null);
  const [devinThinking, setDevinThinking] = useState<{ current: string; options: { value: string; name: string }[] } | null>(null);
  const [update, setUpdate] = useState<{ latest?: string; releaseUrl?: string; downloadUrl?: string; zipUrl?: string; newApp?: string; auto?: boolean; phase?: "ready" | "downloading" | "done"; percent?: number; err?: string } | null>(null);
  const [devinStatus, setDevinStatus] = useState<{ installed: boolean; authed: boolean } | null>(null);
  const [onboarding, setOnboarding] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const dark = settings.theme === "dark" || (settings.theme === "system" && systemDark);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);

  useEffect(() => {
    window.forge.getSettings().then((r) => { setSettings(r.settings); setMcpAvailable(r.mcpAvailable); setMcpSpecs(r.mcpSpecs); setOnboarding(!r.settings.onboarded); });
    window.forge.hasBraveKey().then(setBraveKeySet);
    window.forge.checkUpdates().then((r) => { if (!r.error && !r.upToDate) setUpdate({ ...r, phase: "ready" }); }).catch(() => {});
    window.forge.onUpdateEvent?.((e) => {
      if (e.type === "progress") setUpdate((u) => u && { ...u, phase: "downloading", percent: e.percent });
      else if (e.type === "downloaded") setUpdate((u) => u && { ...u, phase: "done" });
      else if (e.type === "error") setUpdate((u) => u && { ...u, phase: u.phase === "done" ? "done" : "ready", err: e.error });
    });
    window.forge.devinStatus().then(setDevinStatus).catch(() => {});
    if (backend === "devin") window.forge.devinConfig().then((c) => { setDevinModel(c?.model ?? null); setDevinMode(c?.mode ?? null); setDevinThinking(c?.thinking ?? null); });
  }, []);

  useEffect(() => {
    setWeb(settings.webSearch);
    setMode(settings.gateDestructive ? "smart" : "auto");
  }, [settings.webSearch, settings.gateDestructive]);

  useEffect(() => {
    if (backend === "devin") window.forge.devinConfig().then((c) => { setDevinModel(c?.model ?? null); setDevinMode(c?.mode ?? null); setDevinThinking(c?.thinking ?? null); });
    setEditTurn(null);
    setPromptMenuOpen(false);
  }, [backend, running]);

  const eventQueue = useRef<ChatEvent[]>([]);
  const flushPending = useRef(false);

  useEffect(() => {
    const apply = (e: ChatEvent) => {
      if (e.type === "text") {
        setItems((prev) => {
          const last = prev[prev.length - 1];
          if (last?.kind === "assistant") return [...prev.slice(0, -1), { kind: "assistant", text: last.text + e.text }];
          return [...prev, { kind: "assistant", text: e.text }];
        });
      } else if (e.type === "user") {
        setItems((prev) => {
          const last = prev[prev.length - 1];
          if (last?.kind === "user") return [...prev.slice(0, -1), { kind: "user", text: last.text + e.text }];
          return [...prev, { kind: "user", text: e.text }];
        });
      } else if (e.type === "think") {
        setItems((prev) => {
          const last = prev[prev.length - 1];
          if (last?.kind === "event" && last.type === "think") return [...prev.slice(0, -1), { ...last, text: last.text + e.text }];
          return [...prev, { kind: "event", type: "think", text: e.text }];
        });
      } else if (e.type === "done" || e.type === "error") {
        setRunning(false);
        if (e.type === "error") setItems((p) => [...p, { kind: "event", ...e }]);
      } else if (e.type === "usage") {
        const p = e.priceIn != null ? { in: e.priceIn, out: e.priceOut ?? e.priceIn } : PRICES[e.model];
        setUsage((u) => ({ inTok: u.inTok + (e.inTok ?? 0), outTok: u.outTok + (e.outTok ?? 0), cost: u.cost + (p ? ((e.inTok ?? 0) * p.in + (e.outTok ?? 0) * p.out) / 1e6 : 0), priced: u.priced || !!p, ctx: e.ctx ?? u.ctx }));
      } else {
        if (e.type === "tool" && e.name === "web__search" && e.result) {
          const found: Citations = {};
          const re = /\[(\d+)\]\s+([^\n]+)\n(\S+)/g;
          let m: RegExpExecArray | null;
          while ((m = re.exec(e.result))) found[Number(m[1])] = { title: m[2].trim(), url: m[3] };
          if (Object.keys(found).length) setCitations((p) => ({ ...p, ...found }));
        }
        setItems((p) => {
          if (e.type === "tool" && e.id) {
            const idx = p.findIndex((it) => it.kind === "event" && it.type === "tool" && it.id === e.id);
            const prev = idx >= 0 ? p[idx] : null;
            if (prev?.kind === "event" && prev.type === "tool") {
              const next = p.slice();
              next[idx] = { ...prev, ...e, name: e.name || prev.name };
              return next;
            }
          }
          return [...p, { kind: "event", ...e }];
        });
      }
    };
    return window.forge.onEvent((e) => {
      const q = eventQueue.current;
      const last = q[q.length - 1];
      if ((e.type === "text" || e.type === "user" || e.type === "think") && last?.type === e.type && "text" in last)
        last.text += e.text;
      else q.push(e);
      if (flushPending.current) return;
      flushPending.current = true;
      requestAnimationFrame(() => {
        flushPending.current = false;
        const evs = eventQueue.current.splice(0);
        for (const ev of evs) apply(ev);
      });
    });
  }, []);

  useEffect(() => { bottom.current?.scrollIntoView(); }, [items]);

  const patchSettings = (ns: Settings) => { setSettings(ns); void window.forge.setSettings(ns); };
  const endpoints = settings.endpoints.filter((e: Endpoint) => e.enabled);
  useEffect(() => {
    const devinOn = settings.devinEnabled !== false;
    const on = backend === "devin" ? devinOn : settings.endpoints.find((e) => e.id === backend)?.enabled;
    if (!on) setBackend(devinOn ? "devin" : settings.endpoints.find((e) => e.enabled)?.id ?? "devin");
  }, [settings, backend]);
  const curEp = backend === "devin" ? null : endpoints.find((e) => e.id === backend) ?? null;
  const setEpModel = (m: string) => {
    if (!curEp) return;
    const s = { ...settings, endpoints: settings.endpoints.map((e) => e.id === curEp.id ? { ...e, model: m } : e) };
    setSettings(s);
    void window.forge.setSettings(s);
  };
  const reasoningLevels = curEp?.reasoningLevels ?? [];
  useEffect(() => {
    const lv = curEp?.reasoningLevels ?? [];
    setReasoning(lv.length ? (curEp!.reasoningEffort && lv.includes(curEp!.reasoningEffort) ? curEp!.reasoningEffort : lv.includes("medium") ? "medium" : lv[0]) : "");
  }, [backend, curEp?.id, curEp?.reasoningLevels?.join(",")]);
  const current = backend === "devin" ? "Devin" : curEp?.name ?? "Devin";
  useEffect(() => {
    if (!curEp?.baseURL.match(/api\.runpod\.ai\/v2\//i) || !curEp.apiKey) { setTodayCost(null); return; }
    void window.forge.fetchBilling(curEp.baseURL, curEp.apiKey).then((r) => setTodayCost(r.ok ? r.total : null)).catch(() => {});
  }, [curEp?.id, running]);

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if ((!text && !files.length) || running) return;
    const atts = files;
    const ep = backend === "devin" ? null : endpoints.find((e) => e.id === backend);
    const hasImages = atts.some((a) => a.kind === "image");
    setInput("");
    setFiles([]);
    if (editTurn !== null) {
      const { index, turn } = editTurn;
      setEditTurn(null);
      setItems((p) => [...p.slice(0, index), { kind: "user", text }]);
      setRunning(true);
      await window.forge.editMessage(backend, turn, text, web && backend !== "devin", reasoning || undefined, mode, cwd || undefined, chatMode === "agent");
      return;
    }
    setItems((p) => [...p, { kind: "user", text, atts: atts.length ? atts : undefined }]);
    if (hasImages && ep && !ep.vision) {
      setItems((p) => [...p, { kind: "event", type: "error", message: t("{0} è impostato come solo testo. Attiva Vision in Impostazioni → Endpoint → Impostazioni aggiuntive per inviare immagini.", "{0} is set as text-only. Enable Vision in Settings → Endpoint → Additional settings to send images.", ep.name) }]);
      return;
    }
    setRunning(true);
    await window.forge.send(backend, text, web && backend !== "devin", atts, reasoning || undefined, cwd || undefined, mode, chatMode === "agent", mcpPick ?? undefined);
  };

  const copyText = (t: string) => navigator.clipboard.writeText(t);

  const startEdit = (index: number, turn: number, text: string) => {
    setEditTurn({ index, turn });
    setInput(text.replace(/\n\nAllegati: .*/s, ""));
  };

  const regenerate = () => {
    setItems((p) => {
      for (let i = p.length - 1; i >= 0; i--) if (p[i].kind === "user") return p.slice(0, i + 1);
      return p;
    });
    setRunning(true);
    void window.forge.regenerate(backend, web && backend !== "devin", reasoning || undefined, mode, cwd || undefined, chatMode === "agent");
  };

  const slashQuery = input.startsWith("/") && !input.slice(1).includes(" ") ? input.slice(1).toLowerCase() : null;
  const promptMatches = slashQuery !== null
    ? settings.prompts.filter((p) => p.id.includes(slashQuery) || p.name.toLowerCase().includes(slashQuery))
    : [];
  const pickPrompt = (p: Prompt) => { setPrompt(p); setVars({}); setInput(""); setPromptMenuOpen(false); };
  const applyPrompt = () => {
    if (!prompt) return;
    const text = prompt.template.replace(/@\{\{(\w+)\}\}/g, (_, k) => vars[k] || `@{{${k}}}`);
    setPrompt(null);
    setVars({});
    send(text);
  };

  const addFiles = async (list: FileList) => {
    const out: Attachment[] = [];
    for (const f of Array.from(list)) {
      const kind: Attachment["kind"] = f.type.startsWith("image/") ? "image"
        : f.type.startsWith("video/") ? "video"
        : f.type.startsWith("audio/") ? "audio"
        : f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf") ? "doc"
        : "text";
      if (kind === "text" && f.size > 300_000) {
        setItems((p) => [...p, { kind: "event", type: "error", message: t("{0} supera i 300 KB ed è stato saltato", "{0} is over 300 KB and was skipped", f.name) }]);
        continue;
      }
      if (kind !== "text" && f.size > 30_000_000) {
        setItems((p) => [...p, { kind: "event", type: "error", message: t("{0} supera i 30 MB ed è stato saltato", "{0} is over 30 MB and was skipped", f.name) }]);
        continue;
      }
      const data = kind === "text" ? await f.text() : await new Promise<string>((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(",")[1]);
        r.readAsDataURL(f);
      });
      out.push({ name: f.name, mime: f.type || (kind === "doc" ? "application/pdf" : "text/plain"), kind, data });
    }
    setFiles((p) => [...p, ...out]);
  };

  const cancel = async () => { await window.forge.cancel(); setRunning(false); };

  const reset = async () => {
    await window.forge.reset();
    setItems([]);
    setArtifact(null);
    setCitations({});
    setUsage({ inTok: 0, outTok: 0, cost: 0, priced: false, ctx: 0 });
  };

  const openChat = async (arg: ChatOpenArg) => {
    setHistoryOpen(false);
    setCitations({});
    setUsage({ inTok: 0, outTok: 0, cost: 0, priced: false, ctx: 0 });
    if (arg.kind === "devin") {
      setBackend("devin");
      setItems([]);
      setArtifact(null);
      const r = await window.forge.openChat(arg);
      if (!r.ok) setItems((p) => [...p, { kind: "event", type: "error", message: openError(r.error, t) ?? t("Impossibile caricare la sessione", "Unable to load the session") }]);
      return;
    }
    const r = await window.forge.openChat(arg);
    if (r.ok && r.backend) {
      setBackend(r.backend);
      setItems((r.messages ?? []).map((m) => ({ kind: m.role, text: m.content })));
      setArtifact(null);
    } else if (!r.ok) {
      setItems((p) => [...p, { kind: "event", type: "error", message: openError(r.error, t) ?? t("Impossibile caricare la chat", "Unable to load the chat") }]);
    }
  };

  const resolve = async (id: string, ok: boolean) => {
    setResolved((r) => ({ ...r, [id]: ok }));
    await window.forge.resolvePermission(id, ok);
  };

  const saveSettings = async (s: Settings, braveKey: string) => {
    await window.forge.setSettings(s);
    if (braveKey) { await window.forge.setBraveKey(braveKey); setBraveKeySet(true); }
    setSettings(s);
    setShowSettings(false);
    setAddEndpoint(false);
  };

  const openArtifact = (a: Artifact) => setArtifact(a);

  const itemEls = useMemo(() => {
    const lastAssistant = items.reduce((acc, it, i) => it.kind === "assistant" ? i : acc, -1);
    let userTurn = -1;
    return items.map((it, i) => {
      if (it.kind === "user") {
        userTurn++;
        return <Message key={i} role="user" text={it.text} atts={it.atts} onCopy={() => copyText(it.text)} onEdit={backend === "devin" ? undefined : () => startEdit(i, userTurn, it.text)} />;
      }
      if (it.kind === "assistant") return <Message key={i} role="assistant" text={it.text} citations={citations} onOpenArtifact={openArtifact} onCopy={() => copyText(it.text)} onRegenerate={backend !== "devin" && i === lastAssistant && !running ? regenerate : undefined} />;
      if (it.type === "think") return <ThinkBlock key={i} text={it.text} done={i < items.length - 1 || !running} />;
      if (it.type === "tool") return <ToolCard key={i} tool={it} />;
      if (it.type === "permission") return <PermissionCard key={i} perm={it} decided={resolved[it.id]} onResolve={resolve} />;
      if (it.type === "error") return <div key={i} className="my-3 rounded-xl border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-danger-400">{it.message}</div>;
      return null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, backend, resolved, citations, running, web, reasoning, mode, cwd, chatMode]);

  const iconBtn = "rounded-lg p-1.5 text-muted transition hover:bg-line/60 hover:text-ink";

  return (
    <LangContext.Provider value={lang}>
    <div className="flex h-screen bg-bg text-ink">
      {sidebar && (
        <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-panel">
          <div className="flex items-center gap-1 p-2">
            <button className={iconBtn} onClick={() => setSidebar(false)} title={t("Nascondi barra", "Hide sidebar")}><PanelLeft size={17} /></button>
            <button className={iconBtn} onClick={() => { setAddEndpoint(true); setShowSettings(true); }} title={t("Aggiungi endpoint", "Add endpoint")}><Plus size={17} /></button>
          </div>
          <div className="flex-1 overflow-y-auto px-2 py-2">
            {([
              { label: "Agent", items: [{ id: "devin", name: "Devin", sub: t("CLI · ACP · il tuo account Devin", "CLI · ACP · your Devin account"), off: settings.devinEnabled === false, toggle: () => patchSettings({ ...settings, devinEnabled: settings.devinEnabled === false }) }] },
              { label: "Endpoints", items: settings.endpoints.map((e) => ({ id: e.id, name: e.name || "Untitled", sub: e.model, off: !e.enabled, toggle: () => patchSettings({ ...settings, endpoints: settings.endpoints.map((x) => (x.id === e.id ? { ...x, enabled: !x.enabled } : x)) }) })) },
            ]).filter((g) => g.items.length > 0).map((g) => (
              <div key={g.label} className="mb-4">
                <div className="mb-2 flex items-center justify-between px-2">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-[3px] rounded-full bg-amber-500" />
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">{g.label}</span>
                  </div>
                  <span className="rounded-md bg-line px-1.5 text-[10px] text-muted">{g.items.length}</span>
                </div>
                {g.items.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => !b.off && setBackend(b.id)}
                    className={`relative mb-1 flex w-full items-center rounded-lg px-3 py-2 text-left transition ${backend === b.id && !b.off ? "bg-selection" : "hover:bg-selection"} ${b.off ? "opacity-50" : ""}`}
                  >
                    {backend === b.id && !b.off && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-amber-500" />}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                        {b.name}
                        {b.id === "devin" && devinStatus && (!devinStatus.installed || !devinStatus.authed) && (
                          <TriangleAlert size={12} className="shrink-0 text-amber-500" />
                        )}
                      </span>
                      <span className="truncate text-[11px] text-muted">{b.sub}</span>
                    </span>
                    <span
                      role="switch"
                      aria-checked={!b.off}
                      onClick={(ev) => { ev.stopPropagation(); b.toggle(); }}
                      className={`relative ml-2 h-4 w-7 shrink-0 cursor-pointer rounded-full transition ${b.off ? "bg-line" : "bg-amber-500"}`}
                    >
                      <span className={`absolute top-0.5 size-3 rounded-full bg-white transition ${b.off ? "left-0.5" : "left-3.5"}`} />
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-line p-2">
            <button className={`${iconBtn} flex items-center gap-2 px-2 text-sm`} onClick={() => setShowSettings(true)}>
              <SettingsIcon size={16} /> {t("Impostazioni", "Settings")}
            </button>
          </div>
        </aside>
      )}

      <main
        className="relative flex min-w-0 flex-1 flex-col"
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
      >
        {dragging && (
          <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-amber-500 bg-bg/80 text-sm font-medium text-amber-500 backdrop-blur-sm">
            {t("Trascina qui i file da allegare", "Drop files here to attach")}
          </div>
        )}
        <header className="flex items-center justify-between border-b border-line px-4 py-2">
          <div className="flex items-center gap-1">
            {!sidebar && <button className={iconBtn} onClick={() => setSidebar(true)} title={t("Mostra barra", "Show sidebar")}><PanelLeft size={17} /></button>}
            <button className={iconBtn} onClick={reset} title={t("Nuova chat", "New chat")}><Plus size={17} /></button>
            <button className={iconBtn} onClick={() => setHistoryOpen((o) => !o)} title={t("Cronologia", "History")}><History size={17} /></button>
            <label className={`relative flex items-center gap-1 rounded-lg px-2 py-1 text-sm ${sidebar ? "" : "cursor-pointer hover:bg-line/60"}`}>
              <span className="font-medium">{current}</span>
              {!sidebar && (
                <>
                  <ChevronDown size={14} className="text-muted" />
                  <select
                    className="absolute inset-0 cursor-pointer opacity-0"
                    value={backend}
                    onChange={(e) => setBackend(e.target.value)}
                  >
                    {settings.devinEnabled !== false && <option value="devin">Devin (CLI · ACP)</option>}
                    {endpoints.map((e: Endpoint) => <option key={e.id} value={e.id}>{e.name} · {e.model}</option>)}
                  </select>
                </>
              )}
            </label>
            {backend !== "devin" && curEp && (curEp.models?.length ?? 0) > 1 && (
              <label className="relative flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-line/60">
                <span className="font-medium text-ink">{curEp.model}</span>
                <ChevronDown size={14} className="text-muted" />
                <select
                  className="absolute inset-0 cursor-pointer opacity-0"
                  value={curEp.model}
                  onChange={(e) => setEpModel(e.target.value)}
                >
                  {curEp.models!.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
            )}
            {backend === "devin" && devinModel && (
              <label className="relative flex items-center rounded-lg px-2 py-1 text-xs text-muted hover:bg-line/60">
                <span className="font-medium text-ink">{devinModel.options.find((o) => o.value === devinModel.current)?.name ?? devinModel.current}</span>
                <select
                  className="absolute inset-0 cursor-pointer opacity-0"
                  value={devinModel.current}
                  onChange={(e) => { window.forge.setDevinModel(e.target.value); setDevinModel({ ...devinModel, current: e.target.value }); }}
                >
                  {devinModel.options.map((o) => <option key={o.value} value={o.value}>{o.name}{o.cost ? ` — ${o.cost.label}` : ""}</option>)}
                </select>
              </label>
            )}
            {backend === "devin" && devinMode && (
              <label className="relative flex items-center rounded-lg px-2 py-1 text-xs text-muted hover:bg-line/60" title={t("Modalità sessione", "Session mode")}>
                <span className="font-medium text-amber-500">{devinMode.options.find((o) => o.value === devinMode.current)?.name ?? devinMode.current}</span>
                <select
                  className="absolute inset-0 cursor-pointer opacity-0"
                  value={devinMode.current}
                  onChange={(e) => { window.forge.setDevinMode(e.target.value); setDevinMode({ ...devinMode, current: e.target.value }); }}
                >
                  {devinMode.options.map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}
                </select>
              </label>
            )}
            {backend === "devin" && devinThinking && (
              <label className="relative flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-line/60" title={t("Livello di ragionamento", "Reasoning level")}>
                <Brain size={13} className="text-amber-500" />
                <span className="font-medium text-amber-500">{devinThinking.options.find((o) => o.value === devinThinking.current)?.name ?? devinThinking.current}</span>
                <select
                  className="absolute inset-0 cursor-pointer opacity-0"
                  value={devinThinking.current}
                  onChange={(e) => { window.forge.setDevinConfig("thought_level", e.target.value); setDevinThinking({ ...devinThinking, current: e.target.value }); }}
                >
                  {devinThinking.options.map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="flex items-center gap-1">
            {usage.priced && usage.cost > 0 && (
              <span className="mr-1 rounded-lg border border-line px-2 py-0.5 text-[11px] tabular-nums text-muted" title={t("Costo stimato della sessione", "Estimated session cost")}>~${usage.cost.toFixed(3)}</span>
            )}
            {todayCost != null && (
              <span className="mr-1 rounded-lg border border-line px-2 py-0.5 text-[11px] tabular-nums text-muted" title={t("Spesa fatturata oggi su questo endpoint (worker-time RunPod)", "Today's billed spend on this endpoint (RunPod worker-time)")}>{t("oggi", "today")} ${todayCost.toFixed(2)}</span>
            )}
            <button className={iconBtn} onClick={() => setArtifact(artifact ? null : artifact)} title="Artifacts" disabled={!artifact}>
              <PanelRight size={17} />
            </button>
          </div>
        </header>

        {update && (
          <div className="flex items-center justify-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs">
            <span>{t("ForgeAgent v{0} disponibile", "ForgeAgent v{0} is available", update.latest ?? "")}</span>
            {update.phase === "done" ? (
              <button className="font-semibold text-amber-500 hover:underline" onClick={() => window.forge.installUpdate(update.newApp)}>{t("Riavvia per aggiornare", "Restart to update")}</button>
            ) : update.auto ? (
              update.phase === "downloading" ? <span>{update.percent ?? 0}%</span>
              : <button className="font-semibold text-amber-500 hover:underline" onClick={async () => {
                  setUpdate({ ...update, phase: "downloading", percent: 0 });
                  const r = await window.forge.downloadUpdate(update.zipUrl);
                  setUpdate((u) => u && { ...u, phase: r?.ok ? "done" : "ready", newApp: r?.newApp, err: r?.ok ? undefined : r?.error });
                }}>{t("Aggiorna", "Update")}</button>
            ) : update.downloadUrl ? (
              <button className="font-semibold text-amber-500 hover:underline" onClick={() => window.forge.openExternal(update.downloadUrl!)}>{t("Scarica", "Download")}</button>
            ) : null}
            {update.err && <span className="text-red-400 truncate max-w-64" title={update.err}>{update.err}</span>}
            <button className="text-muted hover:text-ink hover:underline" onClick={() => window.forge.openExternal(update.releaseUrl ?? "")}>{t("Dettagli", "Details")}</button>
            <button className="text-muted hover:text-ink" onClick={() => setUpdate(null)}><X size={12} /></button>
          </div>
        )}

        {backend === "devin" && devinStatus && (!devinStatus.installed || !devinStatus.authed) && (
          <div className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs">
            <TriangleAlert size={12} className="shrink-0 text-amber-500" />
            {!devinStatus.installed ? (
              <span>{t("Devin CLI non trovato — installa con", "Devin CLI not found — install with")} <code className="rounded bg-line/60 px-1 font-mono">curl -fsSL https://cli.devin.ai/install.sh | bash</code> {t("poi esegui", "then run")} <code className="rounded bg-line/60 px-1 font-mono">devin auth login</code></span>
            ) : (
              <span>{t("Devin CLI non autenticato — esegui", "Devin CLI not authenticated — run")} <code className="rounded bg-line/60 px-1 font-mono">devin auth login</code></span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto w-full max-w-3xl px-6 py-6">
            {items.length === 0 && (
              <div className="mt-32 flex flex-col items-center gap-3 text-center text-muted">
                <MessageSquareQuote size={44} strokeWidth={1.5} />
                <div className="text-base text-ink">{t("Come posso aiutarti?", "How can I help you?")}</div>
                <div className="max-w-md text-xs">
                  {mcpAvailable.length ? t("{0} server MCP disponibili: {1}", "{0} MCP servers available: {1}", mcpAvailable.length, mcpAvailable.join(", ")) : t("Nessun server MCP trovato nella config di Devin.", "No MCP servers found in Devin's config.")}
                </div>
              </div>
            )}
            {itemEls}
            {running && (
              <div className="my-3 flex items-center gap-2 text-xs text-muted">
                <span className="flex gap-1">
                  <span className="size-1.5 animate-pulse rounded-full bg-amber-500" />
                  <span className="size-1.5 animate-pulse rounded-full bg-amber-500 [animation-delay:200ms]" />
                  <span className="size-1.5 animate-pulse rounded-full bg-amber-500 [animation-delay:400ms]" />
                </span>
                {t("Sto pensando…", "Thinking…")}
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl px-6 pb-5">
          <div className="rounded-2xl border border-line bg-surface p-3 transition focus-within:border-muted">
            {files.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {files.map((f, i) => (
                  <span key={i} className="flex items-center gap-1.5 rounded-lg border border-line bg-bg px-2 py-1 text-xs">
                    {f.kind === "image" && <img src={`data:${f.mime};base64,${f.data}`} alt="" className="size-5 rounded object-cover" />}
                    {f.kind === "video" && <Film size={13} className="text-muted" />}
                    {f.kind === "audio" && <Music size={13} className="text-muted" />}
                    {f.kind === "doc" && <FileText size={13} className="text-muted" />}
                    {f.name}
                    <button onClick={() => setFiles((p) => p.filter((_, j) => j !== i))} className="text-muted hover:text-ink"><X size={12} /></button>
                  </span>
                ))}
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              accept="image/*,video/*,audio/*,.pdf,.txt,.md,.json,.csv,.tsv,.py,.js,.jsx,.ts,.tsx,.html,.css,.yaml,.yml,.xml,.log,.sh,.toml,.ini"
              onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }}
            />
            {editTurn !== null && (
              <div className="mb-2 flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs">
                {t("Modifica messaggio — inviando si rigenera da qui in poi", "Editing message — sending regenerates from here on")}
                <button className="text-muted hover:text-ink" onClick={() => { setEditTurn(null); setInput(""); }}><X size={12} /></button>
              </div>
            )}
            {((slashQuery !== null && promptMatches.length > 0) || promptMenuOpen) && <PromptMenu prompts={promptMenuOpen && slashQuery === null ? settings.prompts : promptMatches} onPick={pickPrompt} />}
            {prompt && <VarForm prompt={prompt} values={vars} onChange={setVars} onCancel={() => setPrompt(null)} onApply={applyPrompt} />}
            <textarea
              rows={2}
              className="max-h-48 w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted"
              placeholder={t("Scrivi un messaggio, ↵ per inviare", "Type a message, ↵ to send")}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={(e) => {
                const t = e.clipboardData.getData("text");
                if (t.length <= 2000) return;
                e.preventDefault();
                void window.forge.savePastedText(t).then((r) => {
                  if (r.ok) setFiles((p) => [...p, { name: r.name, mime: "text/plain", kind: "text", data: t, path: r.path }]);
                  else setInput((i) => i + t);
                });
              }}
              onKeyDown={(e) => { if (e.key === "Escape") { setPrompt(null); setEditTurn(null); setPromptMenuOpen(false); } else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const first = promptMenuOpen && slashQuery === null ? settings.prompts[0] : promptMatches[0]; if (first) pickPrompt(first); else if (prompt) applyPrompt(); else send(); } }}
            />
            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-1">
              <button onClick={() => fileInput.current?.click()} title={t("Allega file", "Attach files")} className="flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-line/60">
                <Paperclip size={16} />
              </button>
              <button onClick={() => setPromptMenuOpen((o) => !o)} title={t("Prompt salvati — o scrivi /", "Saved prompts — or type /")} className={`flex size-8 items-center justify-center rounded-full transition ${promptMenuOpen ? "bg-amber-500/15 text-amber-500" : "text-muted hover:bg-line/60"}`}>
                <BookOpen size={16} />
              </button>
              {backend !== "devin" && (
                <button
                  onClick={() => setChatMode((c) => c === "agent" ? "chat" : "agent")}
                  title={chatMode === "agent" ? t("Modalità agente — tool, cartella, approvazioni", "Agent mode — tools, folder, approvals") : t("Modalità chat — solo conversazione", "Chat mode — conversation only")}
                  className={`flex h-8 items-center justify-center gap-1 rounded-full px-2 transition ${chatMode === "agent" ? "bg-amber-500/15 text-amber-500" : "text-muted hover:bg-line/60"}`}
                >
                  {chatMode === "agent" ? <Wrench size={16} /> : <MessageSquare size={16} />}
                  <span className="text-[10px] font-medium">{chatMode === "agent" ? "Agent" : "Chat"}</span>
                </button>
              )}
              {backend !== "devin" && chatMode === "agent" && mcpEnabledNames.length > 0 && (
                <div className="relative">
                  <div className={`flex h-8 items-center rounded-full transition ${mcpMenuOpen || mcpPick === null || mcpPick.length > 0 ? "bg-amber-500/15 text-amber-500" : "text-muted hover:bg-line/60"}`}>
                    <button
                      onClick={() => setMcpPick((p) => (p === null || p.length > 0 ? [] : null))}
                      title={t("Attiva/disattiva tutti i tool MCP", "Toggle all MCP tools")}
                      className="flex h-8 items-center gap-1 pl-2 pr-1"
                    >
                      <Plug size={16} />
                      <span className="text-[10px] font-medium">{mcpPick === null ? mcpEnabledNames.length : mcpPick.length}</span>
                    </button>
                    <button onClick={() => setMcpMenuOpen((o) => !o)} title={t("Scegli i server MCP", "Pick MCP servers")} className="flex h-8 items-center pr-1.5 opacity-70 hover:opacity-100">
                      <ChevronDown size={12} />
                    </button>
                  </div>
                  {mcpMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setMcpMenuOpen(false)} />
                      <div className="absolute bottom-10 left-0 z-50 w-56 rounded-xl border border-line bg-surface p-2 shadow-xl">
                        <div className="mb-1 flex items-center justify-between px-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">MCP</span>
                          <span className="flex gap-2">
                            <button className="text-[10px] text-muted transition hover:text-ink" onClick={() => setMcpPick([])}>{t("Nessuno", "None")}</button>
                            <button className="text-[10px] text-muted transition hover:text-ink" onClick={() => setMcpPick(null)}>{t("Tutti", "All")}</button>
                          </span>
                        </div>
                        {mcpEnabledNames.map((n) => {
                          const on = mcpPick === null || mcpPick.includes(n);
                          return (
                            <button
                              key={n}
                              onClick={() => setMcpPick((p) => { const cur = p === null ? [...mcpEnabledNames] : [...p]; return on ? cur.filter((x) => x !== n) : [...cur, n]; })}
                              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs text-ink transition hover:bg-line/60"
                            >
                              <span className="truncate">{n}</span>
                              <span className={`ml-2 size-2 shrink-0 rounded-full ${on ? "bg-amber-500" : "bg-line"}`} />
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
              {(backend === "devin" || chatMode === "agent") && (
                <button
                  onClick={async () => { const d = await window.forge.pickDir(); if (d) setCwd(d); }}
                  title={cwd || t("Cartella di lavoro (default: home)", "Working folder (default: home)")}
                  className={`flex h-8 items-center justify-center gap-1 rounded-full px-2 transition ${cwd ? "bg-amber-500/15 text-amber-500" : "text-muted hover:bg-line/60"}`}
                >
                  <FolderOpen size={16} />
                  {cwd && <span className="max-w-28 truncate text-[10px] font-medium">{cwd.split("/").filter(Boolean).pop()}</span>}
                </button>
              )}
              {backend !== "devin" && chatMode === "agent" && (
                <button
                  onClick={() => setMode((m) => MODE_SEQ[(MODE_SEQ.indexOf(m) + 1) % MODE_SEQ.length])}
                  title={t("Tool: {0}", "Tools: {0}", mode === "ask" ? t("Chiedi", "Ask") : MODE_LABEL[mode])}
                  className={`flex h-8 items-center justify-center gap-1 rounded-full px-2 transition ${mode === "auto" ? "bg-danger-500/15 text-danger-400" : mode === "plan" ? "bg-line/60 text-ink" : "text-muted hover:bg-line/60"}`}
                >
                  <ShieldCheck size={16} />
                  <span className="text-[10px] font-medium">{mode === "ask" ? t("Chiedi", "Ask") : MODE_LABEL[mode]}</span>
                </button>
              )}
              <button
                onClick={() => setWeb((w) => !w)}
                disabled={backend === "devin"}
                title={backend === "devin" ? t("Devin usa la sua ricerca integrata", "Devin uses its built-in search") : web ? t("Ricerca web attiva", "Web search on") : t("Ricerca web disattiva", "Web search off")}
                className={`flex size-8 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${web && backend !== "devin" ? "bg-amber-500/15 text-amber-500" : "text-muted hover:bg-line/60"}`}
              >
                <Globe size={16} />
              </button>
              {reasoningLevels.length > 0 && (
                <button
                  onClick={() => setReasoning((r) => { const seq = ["", ...reasoningLevels]; const n = seq[(seq.indexOf(r) + 1) % seq.length]; if (curEp) patchSettings({ ...settings, endpoints: settings.endpoints.map((e) => (e.id === curEp.id ? { ...e, reasoningEffort: n || undefined } : e)) }); return n; })}
                  title={t("Ragionamento: {0}", "Reasoning: {0}", reasoning || t("disattivato", "off"))}
                  className={`flex h-8 items-center justify-center gap-1 rounded-full px-2 transition ${reasoning ? "bg-amber-500/15 text-amber-500" : "text-muted hover:bg-line/60"}`}
                >
                  <Brain size={16} />
                  {reasoning !== "" && <span className="text-[10px] font-medium">{reasoning}</span>}
                </button>
              )}
              </div>
              {(usage.inTok + usage.outTok) > 0 && (() => {
                const tot = usage.inTok + usage.outTok;
                const pct = usage.ctx > 0 && curEp?.contextLen ? Math.min(usage.ctx / curEp.contextLen, 1) : 0;
                const C = 2 * Math.PI * 7;
                return (
                  <span className="group ml-auto mr-1 flex cursor-default items-center gap-1 text-[10px] font-medium text-muted">
                    {pct > 0 && (
                      <svg width="16" height="16" viewBox="0 0 18 18" className="-rotate-90">
                        <circle cx="9" cy="9" r="7" fill="none" className="stroke-line" strokeWidth="2.5" />
                        <circle cx="9" cy="9" r="7" fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} strokeWidth="2.5" className={pct > 0.85 ? "stroke-red-500" : "stroke-amber-500"} />
                      </svg>
                    )}
                    <span className="group-hover:hidden">
                      {pct > 0 ? `${(pct * 100).toFixed(1)}%` : `${tot >= 1000 ? `${(tot / 1000).toFixed(1)}k` : tot} tok`}
                    </span>
                    <span className="hidden group-hover:inline">
                      {pct > 0
                        ? `${usage.ctx >= 1000 ? `${(usage.ctx / 1000).toFixed(1)}K` : usage.ctx} / ${(curEp!.contextLen! / 1000).toFixed(1)}K ${t("contesto usato", "context used")}`
                        : `${tot >= 1000 ? `${(tot / 1000).toFixed(1)}k` : tot} tok`}
                      {usage.priced ? ` · ~$${usage.cost.toFixed(3)}` : ""}
                    </span>
                  </span>
                );
              })()}
              {running
                ? <button className="flex size-8 items-center justify-center rounded-lg bg-ink text-bg transition" onClick={cancel} title={t("Interrompi", "Stop")}><Square size={12} fill="currentColor" /></button>
                : <button className="flex size-8 items-center justify-center rounded-lg bg-ink text-bg transition disabled:bg-line disabled:text-muted" disabled={!input.trim() && !files.length} onClick={() => send()} title={t("Invia", "Send")}><ArrowUp size={16} strokeWidth={2.5} /></button>}
            </div>
          </div>
        </div>
      </main>

      {artifact && <Artifacts artifact={artifact} onClose={() => setArtifact(null)} />}
      {historyOpen && <HistoryDrawer endpoints={endpoints.map((e) => ({ id: e.id, name: e.name || "Untitled" }))} onOpen={openChat} onClose={() => setHistoryOpen(false)} />}
      {showSettings && <SettingsPanel settings={settings} mcpAvailable={mcpAvailable} mcpSpecs={mcpSpecs} braveKeySet={braveKeySet} addEndpoint={addEndpoint} onSave={saveSettings} onMcpAdded={(names) => { setMcpAvailable(names); window.forge.getSettings().then((r) => setMcpSpecs(r.mcpSpecs)); }} onClose={() => { setShowSettings(false); setAddEndpoint(false); }} />}
      {onboarding && <Onboarding settings={settings} onDone={(s) => { setSettings(s); setOnboarding(false); }} />}
    </div>
    </LangContext.Provider>
  );
}
