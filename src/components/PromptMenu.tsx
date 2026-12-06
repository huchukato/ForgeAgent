import type { Prompt, PromptVar } from "../shared/types";
import { useT } from "../i18n";

export function PromptMenu({ prompts, onPick }: { prompts: Prompt[]; onPick: (p: Prompt) => void }) {
  return (
    <div className="mb-2 max-h-64 overflow-y-auto rounded-xl border border-line bg-panel p-1 shadow-lg">
      {prompts.map((p) => (
        <button key={p.id} onClick={() => onPick(p)} className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-selection">
          <span className="text-sm">{p.name}</span>
          <span className="font-mono text-[11px] text-muted">/{p.id}</span>
        </button>
      ))}
    </div>
  );
}

export function VarForm({ prompt, values, onChange, onCancel, onApply }: {
  prompt: Prompt;
  values: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
  onCancel: () => void;
  onApply: () => void;
}) {
  const t = useT();
  const field = (v: PromptVar) =>
    v.type === "select" ? (
      <select
        className="flex-1 rounded-lg border border-line bg-bg px-2 py-1.5 text-sm"
        value={values[v.name] ?? v.options?.[0] ?? ""}
        onChange={(e) => onChange({ ...values, [v.name]: e.target.value })}
      >
        {(v.options ?? []).map((o) => <option key={o}>{o}</option>)}
      </select>
    ) : (
      <input
        className="flex-1 rounded-lg border border-line bg-bg px-2 py-1.5 text-sm"
        value={values[v.name] ?? ""}
        onChange={(e) => onChange({ ...values, [v.name]: e.target.value })}
      />
    );
  return (
    <div className="mb-2 rounded-xl border border-line bg-panel p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium">{prompt.name}</span>
        <button onClick={onCancel} className="text-xs text-muted hover:text-ink">esc</button>
      </div>
      <div className="flex flex-col gap-2">
        {prompt.variables.map((v) => (
          <div key={v.name} className="flex items-center gap-2">
            <span className="w-24 shrink-0 truncate font-mono text-xs text-muted">{v.name}</span>
            {field(v)}
          </div>
        ))}
      </div>
      <button onClick={onApply} className="mt-3 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-bg">{t("Applica", "Apply")}</button>
    </div>
  );
}
