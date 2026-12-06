import { useState } from "react";
import { X } from "lucide-react";
import { Markdown } from "./Markdown";

export type Artifact = { lang: string; code: string };

const ARTIFACT_LANGS = /^(html|jsx|tsx|react|svg|mermaid|markdown|md)$/;

export function extractArtifacts(text: string): Artifact[] {
  const out: Artifact[] = [];
  const re = /```(\w+)\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) if (ARTIFACT_LANGS.test(m[1])) out.push({ lang: m[1], code: m[2] });
  return out;
}

export function Artifacts({ artifact, onClose }: { artifact: Artifact; onClose: () => void }) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const srcDoc = artifact.lang === "html" ? artifact.code
    : artifact.lang === "svg" ? `<!doctype html><html><body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh">${artifact.code}</body></html>`
    : artifact.lang === "mermaid" ? wrapMermaid(artifact.code)
    : wrapReact(artifact.code);
  const isDoc = artifact.lang === "markdown" || artifact.lang === "md";
  return (
    <aside className="flex w-[46%] shrink-0 flex-col border-l border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <div className="flex gap-1 rounded-lg bg-surface p-0.5 text-xs">
          {(["preview", "code"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1 capitalize ${tab === t ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>{t}</button>
          ))}
        </div>
        <button className="rounded-lg p-1.5 text-muted hover:bg-line/60 hover:text-ink" onClick={onClose}><X size={16} /></button>
      </div>
      {tab === "preview"
        ? isDoc
          ? <div className="md flex-1 overflow-auto bg-bg p-6"><Markdown text={artifact.code} /></div>
          : <iframe title="artifact" sandbox="allow-scripts" srcDoc={srcDoc} className="flex-1 bg-white" />
        : <pre className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-muted">{artifact.code}</pre>}
    </aside>
  );
}

function wrapMermaid(code: string) {
  return `<!doctype html><html><head><meta charset="utf-8"/>
<script type="module">
import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
mermaid.initialize({ startOnLoad: true, theme: "neutral" });
</script><style>.mermaid{width:100%}.mermaid svg{width:100%!important;height:auto!important;max-width:none!important}</style></head><body style="margin:0;display:flex;justify-content:center;padding:16px">
<pre class="mermaid">
${code.replace(/</g, "&lt;")}
</pre></body></html>`;
}

function wrapReact(code: string) {
  return `<!doctype html><html><head><meta charset="utf-8"/>
<script src="https://unpkg.com/react@18/umd/react.development.js"></script>
<script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
</head><body><div id="root"></div>
<script type="text/babel">
${code}
const __C = typeof App !== "undefined" ? App : (typeof Component !== "undefined" ? Component : null);
if (__C) ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(__C));
</script></body></html>`;
}
