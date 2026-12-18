import { memo, useEffect, useRef, useState } from "react";
import { Brain, ChevronDown, Copy, FileCode2, FileText, Pencil, RotateCcw } from "lucide-react";
import { useT, type makeT } from "../i18n";
import type { Attachment, ChatEvent } from "../shared/types";
import { Markdown, type Citations } from "./Markdown";
import { extractArtifacts, type Artifact } from "./Artifacts";

type ToolEvent = Extract<ChatEvent, { type: "tool" }>;
type PermEvent = Extract<ChatEvent, { type: "permission" }>;

function artifactTitle(a: Artifact, i: number): string {
  const title = a.code.match(/<title>\s*([^<]+?)\s*<\/title>/i)?.[1]?.trim();
  if (title) return title;
  const comment = a.code.match(/(?:\/\/|#(?!!))\s*([^\n]+)|\/\*\s*([\s\S]*?)\s*\*\//);
  const c = (comment?.[1] ?? comment?.[2])?.trim();
  if (c) return c;
  return `Artifact ${i + 1}`;
}

export const Message = memo(function Message({ role, text, atts, citations, onOpenArtifact, onCopy, onEdit, onRegenerate }: { role: "user" | "assistant"; text: string; atts?: Attachment[]; citations?: Citations; onOpenArtifact?: (a: Artifact) => void; onCopy?: () => void; onEdit?: () => void; onRegenerate?: () => void }) {
  const t = useT();
  const isUser = role === "user";
  const artifacts = isUser || !onOpenArtifact ? [] : extractArtifacts(text);
  return (
    <div className={`cv fade-up group/msg my-4 flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className="max-w-[85%]">
        <div className={`text-sm leading-relaxed ${isUser ? "whitespace-pre-wrap break-words rounded-2xl border border-bubble-line bg-bubble px-4 py-2.5" : "py-1"}`}>
          {isUser && atts && atts.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {atts.map((a, i) =>
                a.kind === "image" ? <img key={i} src={`data:${a.mime};base64,${a.data}`} alt={a.name} className="max-h-48 max-w-full rounded-lg" />
                : a.kind === "video" ? <video key={i} controls src={`data:${a.mime};base64,${a.data}`} className="max-h-48 max-w-full rounded-lg" />
                : a.kind === "audio" ? <audio key={i} controls src={`data:${a.mime};base64,${a.data}`} className="h-9" />
                : <span key={i} className="flex items-center gap-1.5 rounded-lg border border-line bg-bg px-2 py-1 text-xs"><FileText size={13} className="text-muted" />{a.name}</span>
              )}
            </div>
          )}
          {isUser ? text : <div className="md"><Markdown text={text} citations={citations} /></div>}
          {artifacts.map((a, i) => (
            <button key={i} className="mt-3 flex w-full max-w-sm items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left transition hover:border-amber-500" onClick={() => onOpenArtifact!(a)}>
              <FileCode2 size={18} className="shrink-0 text-amber-500" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">{artifactTitle(a, i)}</span>
                <span className="text-[11px] text-muted">{t("Click per aprire", "Click to open")} · {a.lang}</span>
              </span>
            </button>
          ))}
        </div>
        {(onCopy || onEdit || onRegenerate) && (
          <div className={`mt-1 flex gap-0.5 opacity-0 transition group-hover/msg:opacity-100 ${isUser ? "justify-end" : ""}`}>
            {onCopy && <button className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink" onClick={onCopy} title={t("Copia", "Copy")}><Copy size={13} /></button>}
            {onEdit && <button className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink" onClick={onEdit} title={t("Modifica", "Edit")}><Pencil size={13} /></button>}
            {onRegenerate && <button className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink" onClick={onRegenerate} title={t("Rigenera", "Regenerate")}><RotateCcw size={13} /></button>}
          </div>
        )}
      </div>
    </div>
  );
}, (a, b) =>
  a.role === b.role && a.text === b.text && a.atts === b.atts && a.citations === b.citations &&
  !!a.onEdit === !!b.onEdit && !!a.onRegenerate === !!b.onRegenerate && !!a.onOpenArtifact === !!b.onOpenArtifact);

export const ThinkBlock = memo(function ThinkBlock({ text, done }: { text: string; done?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (done) setOpen(false); }, [done]);
  useEffect(() => { if (!done) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }); }, [text, done]);
  return (
    <div className="cv my-2 max-w-[85%] overflow-hidden rounded-xl border border-line">
      <button className="flex w-full items-center gap-2 px-3 py-2 text-xs text-muted transition hover:bg-line/40" onClick={() => setOpen(!open)}>
        <Brain size={13} className="text-amber-500" />
        <span className="font-medium">{t("Pensiero", "Thinking")}</span>
        <ChevronDown size={13} className={`ml-auto transition ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && <div ref={scrollRef} className="max-h-72 overflow-y-auto whitespace-pre-wrap border-t border-line px-3 py-2 text-xs leading-relaxed text-muted">{text}</div>}
    </div>
  );
}, (a, b) => a.text === b.text && a.done === b.done);

const toolName = (n: string, t: ReturnType<typeof makeT>) => {
  if (n === "web__search") return t("Ricerca web", "Web search");
  if (n === "web__fetch") return t("Lettura pagina", "Fetch page");
  if (n === "web__image_search") return t("Ricerca immagini", "Image search");
  if (n === "shell") return t("Terminale", "Shell");
  const parts = n.split("__");
  return parts.length === 2 ? `${parts[0]} · ${parts[1]}` : n;
};

const fmtArgs = (a: unknown) => {
  if (a == null) return "";
  if (typeof a !== "object") return String(a).slice(0, 140);
  const entries = Object.entries(a as Record<string, unknown>);
  if (entries.length === 1 && typeof entries[0][1] !== "object") return String(entries[0][1]).slice(0, 140);
  return entries.map(([k, v]) => `${k}=${typeof v === "string" ? v : JSON.stringify(v)}`).join(", ").slice(0, 140);
};

export const ToolCard = memo(function ToolCard({ tool }: { tool: ToolEvent }) {
  const t = useT();
  const statusLabel: Record<string, string> = { completed: t("completato", "done"), failed: t("fallito", "failed"), running: t("in corso", "running") };
  const color = tool.status === "completed" ? "text-amber-500" : tool.status === "failed" ? "text-danger-500" : "text-muted";
  const sym = tool.status === "completed" ? "✓" : tool.status === "failed" ? "✕" : "▸";
  const args = fmtArgs(tool.args);
  if (tool.name === "shell") {
    return (
      <div className="cv my-1 max-w-[85%] overflow-hidden rounded-lg border border-line bg-surface font-mono text-[12px] text-ink">
        <div className="flex items-center gap-2 border-b border-line px-3 py-1.5 text-[11px] text-muted">
          <span className={color}>{sym}</span>
          <span>{t("Terminale", "Shell")}</span>
          <span className={`ml-auto shrink-0 ${color}`}>{statusLabel[tool.status] ?? tool.status}</span>
        </div>
        <div className="max-h-64 overflow-auto bg-line/30 px-3 py-2">
          <div className="flex gap-2">
            <span className="shrink-0 select-none text-amber-500">$</span>
            <span className="whitespace-pre-wrap break-all">{args}</span>
          </div>
          {tool.result && <pre className="mt-1.5 whitespace-pre-wrap break-all text-muted">{tool.result}</pre>}
        </div>
      </div>
    );
  }
  return (
    <details className="cv my-0.5 font-mono text-[12px]">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded px-2 py-1 hover:bg-line/40">
        <span className={color}>{sym}</span>
        <span>{toolName(tool.name, t)}</span>
        <span className="truncate text-muted">{args}</span>
        <span className={`ml-auto shrink-0 ${color}`}>{statusLabel[tool.status] ?? tool.status}</span>
      </summary>
      {tool.result && <pre className="ml-6 mt-1 max-h-64 overflow-auto whitespace-pre-wrap border-l border-line pl-3 text-muted">{tool.result}</pre>}
    </details>
  );
}, (a, b) => a.tool === b.tool);

export const PermissionCard = memo(function PermissionCard({ perm, decided, onResolve }: { perm: PermEvent; decided?: boolean; onResolve: (id: string, ok: boolean) => void }) {
  const t = useT();
  return (
    <div className="cv my-3 rounded-xl border border-danger-500/40 bg-danger-500/5 p-4 text-sm">
      <div className="mb-3">{t("Consentire il tool", "Allow tool")} <span className="font-mono text-danger-400">{toolName(perm.title, t)}</span>?</div>
      {decided === undefined ? (
        <div className="flex gap-2">
          <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-amber-950" onClick={() => onResolve(perm.id, true)}>{t("Consenti", "Allow")}</button>
          <button className="rounded-lg bg-danger-500 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => onResolve(perm.id, false)}>{t("Nega", "Deny")}</button>
        </div>
      ) : (
        <div className="text-xs text-muted">{decided ? t("Consentito", "Allowed") : t("Negato", "Denied")}</div>
      )}
    </div>
  );
}, (a, b) => a.perm === b.perm && a.decided === b.decided);
