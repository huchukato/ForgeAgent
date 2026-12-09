import { Children, cloneElement, isValidElement, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { PrismAsyncLight as SyntaxHighlighter } from "react-syntax-highlighter";
import { Link2 } from "lucide-react";
import { oneDark, oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Check, Code2, Copy, Play } from "lucide-react";

export type Citations = Record<number, { title: string; url: string }>;

const CITE_RE = /\[(\d{1,2})\]/g;
const INLINE_OK = new Set(["strong", "em", "del", "b", "i", "u", "s", "span"]);

function cite(children: ReactNode, citations: Citations): ReactNode[] {
  const out: ReactNode[] = [];
  Children.forEach(children, (child, i) => {
    if (typeof child === "string") {
      let last = 0;
      let m: RegExpExecArray | null;
      CITE_RE.lastIndex = 0;
      while ((m = CITE_RE.exec(child))) {
        const c = citations[Number(m[1])];
        if (!c) continue;
        if (m.index > last) out.push(child.slice(last, m.index));
        const url = c.url;
        out.push(
          <sup key={`c${i}-${m.index}`}>
            <a className="cite" href={url} title={c.title} onClick={(e) => { e.preventDefault(); window.forge.openExternal(url); }}><Link2 size={9} strokeWidth={2.5} /></a>
          </sup>
        );
        last = m.index + m[0].length;
      }
      out.push(child.slice(last));
    } else if (isValidElement<{ children?: ReactNode }>(child) && INLINE_OK.has(String(child.type)) && child.props.children) {
      out.push(cloneElement(child, { children: cite(child.props.children, citations) }));
    } else {
      out.push(child);
    }
  });
  return out;
}

const RUNNABLE: Record<string, string> = { python: "python3", python3: "python3", javascript: "node", js: "node", node: "node", bash: "bash", sh: "bash", shell: "bash", zsh: "bash" };

function CodeBlock({ children }: { children?: ReactNode }) {
  const el = isValidElement<{ className?: string; children?: ReactNode }>(children) ? children : null;
  const lang = (el?.props.className ?? "").replace(/^language-/, "");
  const code = el ? String(el.props.children ?? "").replace(/\n$/, "") : "";
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ text: string; err: boolean } | null>(null);
  const bin = RUNNABLE[lang];
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-line">
      <div className="flex items-center justify-between border-b border-line bg-surface px-3 py-1.5">
        <span className="flex items-center gap-1.5 text-xs text-muted"><Code2 size={13} />{lang || "code"}</span>
        <span className="flex items-center gap-1">
          {bin && (
            <button
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition hover:bg-line/60 hover:text-ink disabled:opacity-40"
              disabled={busy}
              title="Esegui"
              onClick={() => { setBusy(true); void window.forge.runCode(bin, code).then((r) => { setOut({ text: r.text, err: !r.ok }); setBusy(false); }); }}
            >
              <Play size={12} />{busy ? "…" : "Esegui"}
            </button>
          )}
          <button
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition hover:bg-line/60 hover:text-ink"
            title="Copia"
            onClick={() => { void navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </span>
      </div>
      <SyntaxHighlighter language={lang || "text"} style={dark ? oneDark : oneLight} customStyle={{ margin: 0, borderRadius: 0, padding: "0.75rem", fontSize: 12, background: "transparent" }}>
        {code}
      </SyntaxHighlighter>
      {out && <pre className={`max-h-48 overflow-auto whitespace-pre-wrap border-t border-line px-3 py-2 font-mono text-[11px] leading-relaxed ${out.err ? "text-danger-400" : "text-muted"}`}>{out.text}</pre>}
    </div>
  );
}

export function Markdown({ text, citations = {} }: { text: string; citations?: Citations }) {
  const components: Components = {
    a: ({ href, children }) => (
      <a href={href} className="text-amber-500 underline underline-offset-2 hover:text-amber-400" onClick={(e) => { e.preventDefault(); if (href) window.forge.openExternal(href); }}>
        {children}
      </a>
    ),
    p: ({ children }) => <p>{cite(children, citations)}</p>,
    li: ({ children }) => <li>{cite(children, citations)}</li>,
    blockquote: ({ children }) => <blockquote>{cite(children, citations)}</blockquote>,
    summary: ({ children }) => <summary>{cite(children, citations)}</summary>,
    h1: ({ children }) => <h1>{cite(children, citations)}</h1>,
    h2: ({ children }) => <h2>{cite(children, citations)}</h2>,
    h3: ({ children }) => <h3>{cite(children, citations)}</h3>,
    h4: ({ children }) => <h4>{cite(children, citations)}</h4>,
    h5: ({ children }) => <h5>{cite(children, citations)}</h5>,
    h6: ({ children }) => <h6>{cite(children, citations)}</h6>,
    table: ({ children }) => <table className="my-3 w-full border-collapse text-[13px]">{children}</table>,
    th: ({ children }) => <th className="border border-line px-2.5 py-1.5 text-left text-muted">{cite(children, citations)}</th>,
    td: ({ children }) => <td className="border border-line px-2.5 py-1.5 text-left">{cite(children, citations)}</td>,
    pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
    code: ({ className, children }) => {
      const isInline = !className && !String(children).includes("\n");
      return isInline
        ? <code className="rounded bg-line/50 px-1.5 py-0.5 font-mono text-[0.85em]">{children}</code>
        : <code className={className}>{children}</code>;
    },
  };
  return <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>;
}
