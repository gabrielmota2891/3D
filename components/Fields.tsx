"use client";
import { useRef, useState } from "react";
import { api } from "@/lib/client";
import { defaults } from "@/lib/schema";
import { fit } from "@/lib/upload";
import type { Field, MediaKind, Value, Values } from "@/lib/types";

const ACCEPT: Record<MediaKind, string> = { image: "image/*", video: "video/*", audio: "audio/*", file: ".zip,application/zip" };
const NOUN: Record<MediaKind, string> = { image: "imagen", video: "vídeo", audio: "audio", file: "archivo ZIP" };

type Props = { field: Field; value: Value; error?: string; onChange: (v: Value) => void; onFail: (e: unknown) => void };

export function Thumb({ kind, url }: { kind: MediaKind; url: string }) {
  if (kind === "image") return <img src={url} alt="" />;
  if (kind === "video") return <video src={url} muted playsInline preload="metadata" />;
  return <span className="thumb-text">{kind === "audio" ? "Audio" : "ZIP"}</span>;
}

export function MediaInput({ field, value, error, onChange, onFail }: Props) {
  const kind = field.media!;
  const list = (Array.isArray(value) ? value : value ? [value] : []) as string[];
  const max = field.kind === "media" ? 1 : field.maxItems ?? 20;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [over, setOver] = useState(false);
  const [paste, setPaste] = useState(false);

  const put = (next: string[]) => onChange(field.kind === "media" ? next[0] : next);

  async function upload(files: FileList | null) {
    const room = Math.max(field.kind === "media" ? 1 : 0, max - list.length);
    const chosen = [...(files ?? [])].slice(0, room);
    if (!chosen.length) return;
    setBusy(chosen.length);
    let next = field.kind === "media" ? [] : list;
    try {
      for (const file of chosen) {
        const form = new FormData();
        form.set("file", await fit(file, kind));
        const { url } = await api<{ url: string }>("upload", { method: "POST", body: form });
        next = [...next, url];
        put(next);
        setBusy((n) => n - 1);
      }
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(0);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="media" data-error={!!error || undefined}>
      <span className="label">{field.label}{!field.required && <small> opcional</small>}</span>
      <div className="slots">
        {list.map((url, i) => (
          <div className="slot filled" key={url + i}>
            <Thumb kind={kind} url={url} />
            <button type="button" aria-label={`Quitar ${NOUN[kind]} ${i + 1}`} onClick={() => put(list.filter((_, x) => x !== i))}>Quitar</button>
          </div>
        ))}
        {list.length < max && (
          <button
            type="button" className="slot empty" data-over={over || undefined} disabled={busy > 0}
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }}
          >
            {busy ? "Subiendo…" : `Añadir ${NOUN[kind]}`}
          </button>
        )}
      </div>
      <input ref={input} type="file" hidden accept={ACCEPT[kind]} multiple={field.kind === "mediaList"} onChange={(e) => void upload(e.target.files)} />
      {list.length < max && (paste ? (
        <input
          className="input" type="url" autoFocus placeholder="https://…" aria-label={`Dirección de ${NOUN[kind]}`}
          onBlur={() => setPaste(false)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const v = e.currentTarget.value.trim();
            if (!/^https:\/\/\S+$/.test(v)) return onFail(new Error("La dirección tiene que empezar por https://"));
            put([...list, v]);
            setPaste(false);
          }}
        />
      ) : (
        <button type="button" className="quiet small" onClick={() => setPaste(true)}>o pega un enlace</button>
      ))}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** Control sin etiqueta: lo comparten la frase (en su panel flotante) y la lista de ajustes. */
export function Control({ field, value, onChange, id }: { field: Field; value: Value; onChange: (v: Value) => void; id?: string }) {
  if (field.kind === "select" && (field.options?.length ?? 0) <= 14) {
    return (
      <div className="options" role="group" aria-label={field.label}>
        {field.options!.map((o) => (
          <button type="button" key={String(o)} aria-pressed={value === o} onClick={() => onChange(value === o && !field.required && field.default === undefined ? undefined : o)}>
            {field.name === "aspect_ratio" && <Ratio value={String(o)} />}
            {String(o)}
          </button>
        ))}
      </div>
    );
  }
  if (field.kind === "select") {
    return (
      <select id={id} className="input" aria-label={field.label} value={value === undefined ? "" : String(value)} onChange={(e) => onChange(field.options!.find((o) => String(o) === e.target.value))}>
        <option value="">Automático</option>
        {field.options!.map((o) => <option key={String(o)} value={String(o)}>{String(o)}</option>)}
      </select>
    );
  }
  if (field.kind === "bool") {
    return (
      <div className="options" role="group" aria-label={field.label}>
        <button type="button" aria-pressed={value === true} onClick={() => onChange(true)}>Sí</button>
        <button type="button" aria-pressed={value === false} onClick={() => onChange(false)}>No</button>
      </div>
    );
  }
  if (field.kind === "number") {
    const ranged = field.min !== undefined && field.max !== undefined && field.max - field.min <= 1000;
    const step = field.step ?? (field.integer ? 1 : "any");
    const set = (s: string) => onChange(s === "" ? undefined : Number(s));
    return (
      <div className="number">
        {ranged && <input type="range" aria-label={field.label} min={field.min} max={field.max} step={step} value={Number(value ?? field.default ?? field.min)} onChange={(e) => set(e.target.value)} />}
        <input id={id} className="input" type="number" aria-label={field.label} placeholder="Auto" min={field.min} max={field.max} step={step} value={value === undefined ? "" : String(value)} onChange={(e) => set(e.target.value)} />
      </div>
    );
  }
  if (field.kind === "lines") {
    return (
      <textarea
        id={id} className="input" rows={3} placeholder="Uno por línea" aria-label={field.label}
        value={((value as string[]) ?? []).join("\n")} onChange={(e) => onChange(e.target.value ? e.target.value.split("\n") : undefined)}
      />
    );
  }
  if (field.kind === "long") {
    return <textarea id={id} className="input" rows={3} aria-label={field.label} placeholder={field.example} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
  }
  return <input id={id} className="input" aria-label={field.label} placeholder={field.example} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
}

function Ratio({ value }: { value: string }) {
  const [w, h] = value.split(":").map(Number);
  if (!w || !h) return null;
  const k = 16 / Math.max(w, h);
  return <i className="ratio" style={{ width: w * k, height: h * k }} aria-hidden />;
}

export function FieldRow(props: Props) {
  const { field, value, error, onChange, onFail } = props;
  if (field.media) return <MediaInput {...props} />;
  if (field.kind === "objects") {
    const items = (value as Values[]) ?? [];
    return (
      <fieldset className="objects">
        <legend>{field.label}{!field.required && <small> opcional</small>}</legend>
        {field.help && <p className="help">{field.help}</p>}
        {items.map((item, i) => (
          <div className="object" key={i}>
            {field.fields!.map((f) => (
              <FieldRow key={f.name} field={f} value={item[f.name]} onFail={onFail}
                onChange={(v) => onChange(items.map((o, x) => (x === i ? { ...o, [f.name]: v } : o)))} />
            ))}
            <button type="button" className="quiet small" onClick={() => onChange(items.filter((_, x) => x !== i))}>Quitar</button>
          </div>
        ))}
        {items.length < (field.maxItems ?? 20) && (
          <button type="button" className="quiet" onClick={() => onChange([...items, defaults(field.fields!)])}>Añadir</button>
        )}
        {error && <p className="error">{error}</p>}
      </fieldset>
    );
  }
  return (
    <div className="row" data-error={!!error || undefined}>
      <span className="label">{field.label}{!field.required && <small> opcional</small>}</span>
      <Control field={field} value={value} onChange={onChange} />
      {field.help && <p className="help">{field.help}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
