import { useEffect, useState, type ReactNode } from "react";
import { Lock, Search, X } from "lucide-react";
import { useT, type makeT } from "../i18n";
import type { ChatDeleteArg, ChatOpenArg, DevinSessionInfo, LocalChatInfo } from "../shared/types";

const rel = (ts: number | string, t: ReturnType<typeof makeT>) => {
  const ms = typeof ts === "string" ? Date.parse(ts) : ts;
  if (isNaN(ms)) return "";
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return t("adesso", "just now");
  if (s < 3600) return t("{0}m fa", "{0}m ago", Math.floor(s / 60));
  if (s < 86400) return t("{0}h fa", "{0}h ago", Math.floor(s / 3600));
  if (s < 172800) return t("ieri", "yesterday");
  return t("{0}g fa", "{0}d ago", Math.floor(s / 86400));
};

export function HistoryDrawer({ endpoints, onOpen, onClose }: {
  endpoints: { id: string; name: string }[];
  onOpen: (arg: ChatOpenArg) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [devin, setDevin] = useState<DevinSessionInfo[]>([]);
  const [local, setLocal] = useState<LocalChatInfo[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    window.forge.listChats().then((r) => { setDevin(r.devin); setLocal(r.local); });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const fDevin = q ? devin.filter((s) => s.title.toLowerCase().includes(q)) : devin;
  const fLocal = q ? local.filter((c) => c.title.toLowerCase().includes(q)) : local;

  const del = async (arg: ChatDeleteArg) => {
    const r = await window.forge.deleteChat(arg);
    if (r.ok) {
      if (arg.kind === "devin") setDevin((p) => p.filter((s) => s.sessionId !== arg.id));
      else setLocal((p) => p.filter((c) => c.id !== arg.id));
    }
  };

  const epName = (id: string) => endpoints.find((e) => e.id === id)?.name ?? id;

  const row = (key: string, title: string, sub: ReactNode, onClick: () => void, onDelete: () => void) => (
    <div key={key} className="group relative mb-0.5">
      <button onClick={onClick} className="flex w-full flex-col rounded-lg px-3 py-2 pr-8 text-left transition hover:bg-line/40">
        <span className="truncate text-sm">{title}</span>
        <span className="flex items-center gap-1.5 truncate text-[11px] text-muted">{sub}</span>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
        title={t("Elimina", "Delete")}
        className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded p-1 text-muted hover:bg-line/60 hover:text-danger-500 group-hover:block"
      >
        <X size={13} />
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div className="absolute left-0 top-0 flex h-full w-72 flex-col border-r border-line bg-panel shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">{t("Cronologia", "History")}</span>
          <button className="rounded-lg p-1.5 text-muted transition hover:bg-line/60 hover:text-ink" onClick={onClose} title={t("Chiudi", "Close")}><X size={15} /></button>
        </div>
        <div className="border-b border-line p-2">
          <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5">
            <Search size={13} className="shrink-0 text-muted" />
            <input
              className="w-full bg-transparent text-xs outline-none placeholder:text-muted"
              placeholder={t("Cerca conversazioni", "Search conversations")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {fDevin.length === 0 && fLocal.length === 0 && (
            <div className="mt-16 text-center text-xs text-muted">{t("Nessuna conversazione", "No conversations")}</div>
          )}
          {fDevin.length > 0 && (
            <div className="mb-4">
              <div className="mb-2 flex items-center gap-2 px-2">
                <span className="h-3 w-[3px] rounded-full bg-amber-500" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">Devin</span>
                <span className="ml-auto rounded-md bg-line px-1.5 text-[10px] text-muted">{fDevin.length}</span>
              </div>
              {fDevin.map((s) => row(
                s.sessionId,
                s.title,
                <>
                  {s.locked && <span title={t("Aperta in un altro processo", "Open in another process")}><Lock size={10} className="shrink-0" /></span>}
                  <span className="shrink-0">{rel(s.updatedAt, t)}</span>
                  {s.cwd && <span className="truncate">· {s.cwd.split("/").filter(Boolean).pop()}</span>}
                </>,
                () => onOpen({ kind: "devin", sessionId: s.sessionId, cwd: s.cwd }),
                () => del({ kind: "devin", id: s.sessionId }),
              ))}
            </div>
          )}
          {fLocal.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-2 px-2">
                <span className="h-3 w-[3px] rounded-full bg-amber-500" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">Endpoints</span>
                <span className="ml-auto rounded-md bg-line px-1.5 text-[10px] text-muted">{fLocal.length}</span>
              </div>
              {fLocal.map((c) => row(
                c.id,
                c.title,
                <>
                  <span className="shrink-0">{rel(c.updatedAt, t)}</span>
                  <span className="shrink-0 rounded bg-line px-1 text-[10px]">{epName(c.endpointId)}</span>
                </>,
                () => onOpen({ kind: "local", id: c.id }),
                () => del({ kind: "local", id: c.id }),
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
