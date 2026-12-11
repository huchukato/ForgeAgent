import { useEffect, useState } from "react";
import { Check, ChevronRight, Globe, Languages, Key, Rocket, TerminalSquare } from "lucide-react";
import { useT } from "../i18n";
import type { Endpoint, Settings } from "../shared/types";

type Props = { settings: Settings; onDone: (s: Settings) => void };

export default function Onboarding({ settings, onDone }: Props) {
  const t = useT();
  const [step, setStep] = useState(0);
  const [s, setS] = useState<Settings>(settings);
  const [devin, setDevin] = useState<{ installed: boolean; authed: boolean } | null>(null);
  const [ep, setEp] = useState({ name: "", baseURL: "", apiKey: "", model: "" });
  const [brave, setBrave] = useState("");
  const [saving, setSaving] = useState(false);

  const check = () => { setDevin(null); void window.forge.devinStatus().then(setDevin); };
  useEffect(() => { if (step === 1 && devin === null) check(); }, [step]);

  const finish = (next: Settings) => { void window.forge.setSettings(next); onDone(next); };

  const saveEndpoint = () => {
    if (!ep.baseURL.trim() || !ep.apiKey.trim() || !ep.model.trim()) return setStep(4);
    setSaving(true);
    const endpoint: Endpoint = {
      id: crypto.randomUUID(), name: ep.name.trim() || ep.model.trim(), baseURL: ep.baseURL.trim(),
      apiKey: ep.apiKey.trim(), model: ep.model.trim(), enabled: true,
    };
    const next = { ...s, endpoints: [...s.endpoints, endpoint], onboarded: true };
    void window.forge.setSettings(next).then(() => { setSaving(false); setS(next); setStep(4); });
  };

  const steps = [
    { icon: Languages, title: t("Lingua", "Language") },
    { icon: TerminalSquare, title: "Devin CLI" },
    { icon: Globe, title: t("Ricerca web", "Web search") },
    { icon: Key, title: t("Endpoint", "Endpoint") },
    { icon: Rocket, title: t("Pronto", "Ready") },
  ];

  const nextBtn = (fn: () => void, label?: string, disabled?: boolean) => (
    <button onClick={fn} disabled={disabled} className="rounded-lg bg-amber-500 px-4 py-2 text-[13px] font-semibold text-black transition hover:brightness-110 disabled:opacity-50">
      {label ?? t("Avanti", "Next")}
    </button>
  );
  const input = "w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-amber-500/70";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-line bg-panel p-6 shadow-2xl">
        <div className="mb-5 flex items-center gap-2">
          {steps.map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                i < step ? "bg-amber-500/20 text-amber-500" : i === step ? "bg-amber-500 text-black" : "bg-surface text-muted"
              }`}>{i < step ? <Check size={12} /> : i + 1}</span>
              {i < steps.length - 1 && <span className="h-px w-4 bg-line" />}
            </div>
          ))}
        </div>

        <h2 className="mb-1 text-[15px] font-semibold text-ink">{t("Benvenuto in ForgeAgent", "Welcome to ForgeAgent")}</h2>
        <p className="mb-5 flex items-center gap-1.5 text-[13px] text-muted">
          {(() => { const I = steps[step].icon; return <I size={13} />; })()}
          {steps[step].title} — {step + 1}/{steps.length}
        </p>

        {step === 0 && (
          <div className="space-y-3">
            <div className="flex w-fit gap-1 rounded-lg bg-surface p-1 text-xs">
              {(["auto", "it", "en"] as const).map((id) => (
                <button key={id} onClick={() => setS({ ...s, language: id })}
                  className={`rounded-md px-4 py-1.5 ${(s.language ?? "auto") === id ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>
                  {id === "auto" ? t("Auto (sistema)", "Auto (system)") : id === "it" ? "Italiano" : "English"}
                </button>
              ))}
            </div>
            <div className="flex justify-end pt-2">{nextBtn(() => setStep(1))}</div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <p className="text-[13px] leading-relaxed text-muted">
              {t("Devin è il backend principale: gira tramite il CLI installato sul tuo account.", "Devin is the main backend: it runs through the CLI on your account.")}
            </p>
            <div className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[13px]">
              {devin === null && <span className="text-muted">{t("Verifica in corso…", "Checking…")}</span>}
              {devin?.installed && devin.authed && <span className="flex items-center gap-1.5 text-emerald-400"><Check size={13} /> {t("Devin CLI installato e autenticato", "Devin CLI installed and authenticated")}</span>}
              {devin && !devin.installed && (
                <span className="text-muted">{t("Non trovato — installa con", "Not found — install with")}{" "}
                  <code className="rounded bg-line/60 px-1 font-mono text-[11px]">curl -fsSL https://cli.devin.ai/install.sh | bash</code></span>
              )}
              {devin?.installed && !devin.authed && (
                <span className="text-muted">{t("Installato ma non autenticato — esegui", "Installed but not authenticated — run")}{" "}
                  <code className="rounded bg-line/60 px-1 font-mono text-[11px]">devin auth login</code></span>
              )}
            </div>
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-3">
                <button onClick={check} className="text-[11px] text-muted hover:text-ink">{t("Ricontrolla", "Recheck")}</button>
                <button onClick={() => setStep(2)} className="text-[11px] text-muted hover:text-ink">{t("Salta", "Skip")}</button>
              </div>
              {nextBtn(() => setStep(2))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="flex w-fit gap-1 rounded-lg bg-surface p-1 text-xs">
              {([true, false] as const).map((v) => (
                <button key={String(v)} onClick={() => setS({ ...s, webSearch: v })}
                  className={`rounded-md px-4 py-1.5 ${s.webSearch === v ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>
                  {v ? t("Attiva", "On") : t("Disattiva", "Off")}
                </button>
              ))}
            </div>
            {s.webSearch && (
              <>
                <div className="flex w-fit gap-1 rounded-lg bg-surface p-1 text-xs">
                  {(["google", "bing", "ddg", "wiki", "brave"] as const).map((e) => (
                    <button key={e} onClick={() => setS({ ...s, searchEngine: e })}
                      className={`rounded-md px-3 py-1.5 capitalize ${s.searchEngine === e ? "bg-bg font-medium text-ink shadow-sm" : "text-muted"}`}>
                      {e === "wiki" ? "Wikipedia" : e === "ddg" ? "DuckDuckGo" : e}
                    </button>
                  ))}
                </div>
                {s.searchEngine === "brave" ? (
                  <>
                    <input type="password" value={brave} onChange={(e) => setBrave(e.target.value)} placeholder="Brave Search API key" className={input} />
                    <p className="text-[11px] text-muted">{t("Chiave su brave.com/search/api — salvata cifrata nel Portachiavi macOS.", "Key from brave.com/search/api — stored encrypted in the macOS Keychain.")}</p>
                  </>
                ) : (
                  <p className="text-[11px] text-muted">{t("Gratis — cerca in una finestra nascosta in-app, nessuna chiave API.", "Free — searches in a hidden in-app window, no API key.")}</p>
                )}
              </>
            )}
            <div className="flex items-center justify-between pt-2">
              <button onClick={() => setStep(3)} className="text-[11px] text-muted hover:text-ink">{t("Salta", "Skip")}</button>
              {nextBtn(() => { if (s.searchEngine === "brave" && brave.trim()) void window.forge.setBraveKey(brave.trim()); setStep(3); })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-2.5">
            <p className="text-[13px] leading-relaxed text-muted">
              {t("Hai un endpoint OpenAI-compatible (RunPod, OpenRouter, vLLM…)? Aggiungilo ora — oppure salta e fallo dopo nelle Impostazioni.", "Got an OpenAI-compatible endpoint (RunPod, OpenRouter, vLLM…)? Add it now — or skip and do it later in Settings.")}
            </p>
            <input value={ep.name} onChange={(e) => setEp({ ...ep, name: e.target.value })} placeholder={t("Nome (es. RunPod Qwen)", "Name (e.g. RunPod Qwen)")} className={input} />
            <input value={ep.baseURL} onChange={(e) => setEp({ ...ep, baseURL: e.target.value })} placeholder="https://…/v1" className={input} />
            <input value={ep.apiKey} onChange={(e) => setEp({ ...ep, apiKey: e.target.value })} type="password" placeholder="API key" className={input} />
            <input value={ep.model} onChange={(e) => setEp({ ...ep, model: e.target.value })} placeholder={t("Modello (es. glm-5.3)", "Model (e.g. glm-5.3)")} className={input} />
            <div className="flex items-center justify-between pt-2">
              <button onClick={() => setStep(4)} className="text-[11px] text-muted hover:text-ink">{t("Salta", "Skip")}</button>
              {nextBtn(saveEndpoint, saving ? "…" : t("Aggiungi e continua", "Add and continue"), saving)}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <p className="text-[13px] leading-relaxed text-muted">
              {t("Sei pronto: scegli Devin o un endpoint nella barra laterale e inizia a chattare. Gli MCP si gestiscono da Impostazioni → MCP, con un catalogo a un click.", "You're set: pick Devin or an endpoint in the sidebar and start chatting. MCP servers live in Settings → MCP, with a one-click catalog.")}
            </p>
            <button onClick={() => finish({ ...s, onboarded: true })}
              className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2.5 text-[13px] font-semibold text-black transition hover:brightness-110">
              {t("Inizia", "Get started")} <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
