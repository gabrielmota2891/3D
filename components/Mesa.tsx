"use client";
import { useMemo, useState } from "react";
import { money, pretty } from "@/lib/client";
import { promptField } from "@/lib/schema";
import { TOOLS, toolById } from "@/lib/tools";
import type { Draft, Field, Job, Model, ModelDetail, Value } from "@/lib/types";
import { Control, FieldRow, Thumb } from "./Fields";
import { Popover } from "./Popover";

/** Ajustes que se leen dentro de la frase, en este orden. */
const SPOKEN = ["aspect_ratio", "resolution", "duration", "generate_audio", "quality", "upscale_factor", "style", "instrumental", "model"];

function speak(f: Field, v: Value): string {
  switch (f.name) {
    case "aspect_ratio": return `en formato ${v ?? "automático"}`;
    case "resolution": return `a ${v ?? "resolución automática"}`;
    case "duration": return v === undefined ? "de duración automática" : `de ${v} s`;
    case "generate_audio": return v === false ? "sin sonido" : "con sonido";
    case "instrumental": return v ? "solo instrumental" : "con voz";
    case "upscale_factor": return `ampliada ${v ?? 2}×`;
    case "model": return `versión ${v ?? "automática"}`;
    default: return `${f.label.toLowerCase()} ${v === undefined ? "automático" : v}`;
  }
}

export type MesaProps = {
  draft: Draft;
  model?: Model;
  detail?: ModelDetail;
  loading: boolean;
  parent?: Job;
  cost?: number;
  errors: Record<string, string>;
  sending: boolean;
  isNew: boolean;
  practice: boolean;
  hasSample: boolean;
  onLeavePractice: () => void;
  onTool: (id: string) => void;
  onPickModel: () => void;
  onValue: (name: string, v: Value) => void;
  onCount: (n: number) => void;
  onCreate: () => void;
  onNew: () => void;
  onAskAssistant: () => void;
  onFail: (e: unknown) => void;
};

export function Mesa(p: MesaProps) {
  const { draft, detail, model } = p;
  const [more, setMore] = useState(false);
  const tool = toolById(draft.tool);
  const fields = detail?.fields ?? [];
  const prompt = promptField(fields);
  const spoken = useMemo(
    () => SPOKEN.map((n) => fields.find((f) => f.name === n && !["objects", "lines", "long"].includes(f.kind))).filter((f): f is Field => !!f).slice(0, 5),
    [fields],
  );
  const rest = fields.filter((f) => f !== prompt && !spoken.includes(f));
  const front = rest.filter((f) => f.required || (f.media && f.kind !== "objects"));
  const extra = rest.filter((f) => !front.includes(f));
  const hiddenError = extra.some((f) => p.errors[f.name]);
  const total = (p.cost ?? model?.cost ?? 0) * draft.count;
  const parentOut = p.parent?.outputs[0];

  return (
    <section className="mesa" aria-label="Mesa de trabajo">
      {p.practice && (
        <p className="practice"><span><b>Modo de prueba.</b> Verás la muestra que publica cada modelo, no el resultado de tu prompt.</span> <button type="button" className="quiet" onClick={p.onLeavePractice}>Salir</button></p>
      )}
      <div className="mesa-top">
        {p.parent ? (
          <span className="from" data-dye={draft.dye}>
            {parentOut && parentOut.kind !== "text" && <Thumb kind={parentOut.kind} url={parentOut.value} />}
            Sigue el hilo de {pretty(p.parent.model)}
          </span>
        ) : <span className="from" data-dye={draft.dye}>{p.isNew ? "Hilo nuevo" : "Otra versión en este hilo"}</span>}
        {(!p.isNew || p.parent) && <button type="button" className="quiet" onClick={p.onNew}>Empezar otra idea</button>}
      </div>

      <div className="phrase">
        <Popover label={`Herramienta: ${tool.label}`} className="token verb" trigger={tool.label}>
          {(close) => (
            <div className="verbs">
              {TOOLS.map((t) => (
                <button type="button" key={t.id} aria-pressed={t.id === tool.id} onClick={() => { close(); p.onTool(t.id); }}>
                  <b>{t.label}</b><span>{t.hint}</span>
                </button>
              ))}
            </div>
          )}
        </Popover>{" "}con{" "}
        <button type="button" className="token" onClick={p.onPickModel} aria-label={`Modelo: ${draft.model}. Cambiar`}>
          {pretty(draft.model)}
        </button>
        {p.loading ? <span className="muted">, enhebrando…</span> : <>
          {spoken.map((f) => (
            <span key={f.name}>,{" "}
              {f.kind === "bool" ? (
                <button type="button" className="token" aria-label={`${f.label}: ${draft.values[f.name] ? "sí" : "no"}. Cambiar`} onClick={() => p.onValue(f.name, !(draft.values[f.name] ?? f.name === "generate_audio"))}>
                  {speak(f, draft.values[f.name])}
                </button>
              ) : (
                <Popover label={f.label} className={`token${p.errors[f.name] ? " bad" : ""}`} trigger={speak(f, draft.values[f.name])}>
                  {(close) => (
                    <div className="pop-field">
                      <span className="label">{f.label}</span>
                      <Control field={f} value={draft.values[f.name]} onChange={(v) => { p.onValue(f.name, v); if (f.kind === "select") close(); }} />
                      {f.help && <p className="help">{f.help}</p>}
                    </div>
                  )}
                </Popover>
              )}
            </span>
          ))}
          ,{" "}
          <Popover label="Cuántas versiones" className="token" trigger={draft.count === 1 ? "una vez" : `${draft.count} veces`}>
            {(close) => (
              <div className="options">
                {[1, 2, 3, 4].map((n) => (
                  <button type="button" key={n} aria-pressed={n === draft.count} onClick={() => { p.onCount(n); close(); }}>{n}</button>
                ))}
              </div>
            )}
          </Popover>.
        </>}
      </div>

      {front.length > 0 && (
        <div className="front">
          {front.map((f) => <FieldRow key={f.name} field={f} value={draft.values[f.name]} error={p.errors[f.name]} onChange={(v) => p.onValue(f.name, v)} onFail={p.onFail} />)}
        </div>
      )}

      {prompt && (
        <div className="prompt" data-error={!!p.errors[prompt.name] || undefined}>
          <textarea
            id="prompt" aria-label={prompt.label} placeholder="Describe lo que imaginas…" value={(draft.values[prompt.name] as string) ?? ""}
            onChange={(e) => p.onValue(prompt.name, e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); p.onCreate(); } }}
          />
          {p.errors[prompt.name] && <p className="error">{p.errors[prompt.name]}</p>}
        </div>
      )}

      {extra.length > 0 && (
        <details className="more" open={more || hiddenError} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary>{extra.length === 1 ? "1 ajuste más" : `${extra.length} ajustes más`}</summary>
          {extra.map((f) => <FieldRow key={f.name} field={f} value={draft.values[f.name]} error={p.errors[f.name]} onChange={(v) => p.onValue(f.name, v)} onFail={p.onFail} />)}
        </details>
      )}

      <div className="go">
        <button type="button" className="create" onClick={p.onCreate} disabled={p.sending || p.loading || !detail || model?.soon}>
          {p.sending ? "Enviando…" : model?.soon ? "Próximamente" : "Crear"}
          <span>{p.practice ? (p.hasSample || p.loading ? "muestra gratis" : "sin muestra") : total === 0 ? "gratis" : `${p.cost === undefined && model?.dynamic ? "desde " : ""}${money(total)}`}</span>
        </button>
        {prompt && <button type="button" className="quiet" onClick={p.onAskAssistant}>Pulir el prompt con el asistente</button>}
      </div>
    </section>
  );
}
