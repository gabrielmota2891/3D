"use client";
import { useMemo, useState } from "react";
import { api, money, post, pretty } from "@/lib/client";
import { TOOLS, toolById } from "@/lib/tools";
import type { Job, Model, Prefs } from "@/lib/types";
import { Dialog } from "./Dialog";

export function ModelPicker({ models, tool, current, unfiltered, onPick, onClose }: {
  models: Model[]; tool: string; current: string; unfiltered: boolean; onPick: (m: Model) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [everything, setEverything] = useState(false);
  const [brand, setBrand] = useState<string>();
  const t = toolById(tool);
  const pool = useMemo(() => models.filter((m) => (unfiltered || !m.unfiltered) && (everything || t.match(m))), [models, unfiltered, everything, t]);
  const brandOf = (m: Model) => m.name.match(/^[a-z]+/)?.[0] ?? "otros";
  const brands = useMemo(() => {
    const n = new Map<string, number>();
    for (const m of pool) n.set(brandOf(m), (n.get(brandOf(m)) ?? 0) + 1);
    return [...n].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([b]) => b);
  }, [pool]);
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = pool.filter((m) => (!brand || brandOf(m) === brand) && terms.every((w) => `${m.name} ${pretty(m.name)} ${m.description} ${m.category}`.toLowerCase().includes(w)));
  return (
    <Dialog title={everything ? "Todos los modelos" : `Modelos para ${t.label.toLowerCase()}`} className="picker" onClose={onClose}>
      <div className="picker-bar">
        <input className="input" type="search" autoFocus placeholder={`Buscar entre ${pool.length} modelos`} aria-label="Buscar modelo" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="quiet" aria-pressed={everything} onClick={() => { setEverything(!everything); setBrand(undefined); }}>Ver todos</button>
      </div>
      <div className="options brands">
        {brands.map((b) => <button type="button" key={b} aria-pressed={brand === b} onClick={() => setBrand(brand === b ? undefined : b)}>{pretty(b)}</button>)}
      </div>
      <ul className="models">
        {shown.map((m) => (
          <li key={m.name}>
            <button type="button" aria-pressed={m.name === current} disabled={m.soon} onClick={() => onPick(m)}>
              <b>{pretty(m.name)}</b>
              <span className="price">{m.soon ? "Próximamente" : m.cost === 0 ? "Gratis" : `${m.dynamic ? "desde " : ""}${money(m.cost)}`}</span>
              <span className="desc">{m.description}</span>
              <code>{m.name}</code>
            </button>
          </li>
        ))}
        {!shown.length && <li className="none">Ningún modelo coincide. Prueba con «Ver todos» o con otra palabra.</li>}
      </ul>
    </Dialog>
  );
}

export function Settings({ connected, prefs, onPrefs, onConnected, onClose }: {
  connected: boolean; prefs: Prefs; onPrefs: (p: Partial<Prefs>) => void; onConnected: (balance?: number) => void; onClose: () => void;
}) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onConnected((await post<{ balance: number }>("key", { key })).balance);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function disconnect() {
    try {
      await api("key", { method: "DELETE" });
      onConnected(undefined);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Dialog title="Ajustes" onClose={onClose}>
      <h3>Clave de MuAPI</h3>
      {connected ? (
        <p>Conectada. <button type="button" className="quiet" onClick={() => void disconnect()}>Desconectar</button></p>
      ) : (
        <form onSubmit={connect} className="key">
          <p>Créala en <a href="https://muapi.ai/access-keys" target="_blank" rel="noreferrer">muapi.ai/access-keys</a> y pégala aquí. Se guarda en este navegador, en una cookie que el código de la página no puede leer, y solo se usa para hablar con MuAPI.</p>
          <input className="input" type="password" autoComplete="off" autoFocus required placeholder="Tu clave" aria-label="Clave de MuAPI" value={key} onChange={(e) => setKey(e.target.value)} />
          <button type="submit" className="solid" disabled={busy || !key.trim()}>{busy ? "Comprobando…" : "Conectar"}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <h3>Aspecto</h3>
      <div className="options" role="group" aria-label="Aspecto">
        {([["system", "Como el sistema"], ["light", "Claro"], ["dark", "Oscuro"]] as const).map(([v, l]) => (
          <button type="button" key={v} aria-pressed={prefs.theme === v} onClick={() => onPrefs({ theme: v })}>{l}</button>
        ))}
      </div>
      <h3>Modo de prueba</h3>
      <label className="check">
        <input type="checkbox" checked={prefs.practice} onChange={(e) => onPrefs({ practice: e.target.checked })} />
        <span>Crear con las muestras públicas de cada modelo. No gasta saldo ni usa tu prompt.</span>
      </label>
      <h3>Modelos sin filtro</h3>
      <label className="check">
        <input type="checkbox" checked={prefs.unfiltered} onChange={(e) => onPrefs({ unfiltered: e.target.checked })} />
        <span>Mostrar también los modelos sin moderación o para adultos. Soy mayor de 18 años.</span>
      </label>
    </Dialog>
  );
}

export function Viewer({ job, onClose, onContinue, onReuse, onFavorite, onDelete }: {
  job: Job; onClose: () => void; onContinue: (tool: string, url: string) => void; onReuse: () => void; onFavorite: () => void; onDelete: () => void;
}) {
  const [i, setI] = useState(0);
  const out = job.outputs[i];
  const prompt = typeof job.values.prompt === "string" ? job.values.prompt : "";
  const next = out ? TOOLS.filter((t) => t.accepts === out.kind) : [];
  return (
    <Dialog title={`${toolById(job.tool).label} con ${pretty(job.model)}`} className="viewer" onClose={onClose}>
      <div className="viewer-in" data-dye={job.dye}>
        <div className="stage">
          {!out && <p>{job.status === "running" ? "Esta pieza todavía se está cosiendo." : job.error}</p>}
          {out?.kind === "image" && <img src={out.value} alt={prompt.slice(0, 200)} />}
          {out?.kind === "video" && <video src={out.value} controls autoPlay loop playsInline />}
          {out?.kind === "audio" && <audio src={out.value} controls />}
          {out?.kind === "text" && <p className="full">{out.value}</p>}
          {out?.kind === "file" && <p>Este archivo no tiene vista previa. Ábrelo o descárgalo para verlo.</p>}
          {job.outputs.length > 1 && (
            <div className="options">{job.outputs.map((_, x) => <button type="button" key={x} aria-pressed={x === i} onClick={() => setI(x)}>{x + 1}</button>)}</div>
          )}
        </div>
        <div className="side">
          {next.length > 0 && <>
            <h3>Seguir el hilo</h3>
            <div className="next">{next.map((t) => <button type="button" key={t.id} onClick={() => onContinue(t.id, out!.value)}>{t.label}</button>)}</div>
          </>}
          {prompt && <><h3>Prompt</h3><p className="full">{prompt}</p></>}
          <div className="acts">
            <button type="button" className="quiet" onClick={onReuse}>Repetir con estos ajustes</button>
            {out && out.kind !== "text" && <a className="quiet" href={out.value} target="_blank" rel="noreferrer">Abrir original</a>}
            {out?.kind === "text" && <button type="button" className="quiet" onClick={() => void navigator.clipboard.writeText(out.value)}>Copiar texto</button>}
            <button type="button" className="quiet" onClick={onFavorite}>{job.favorite ? "Quitar de favoritas" : "Marcar favorita"}</button>
            <button type="button" className="quiet" onClick={onDelete}>Borrar</button>
          </div>
          <small>{new Date(job.createdAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })}{job.sample ? " · Muestra de MuAPI, no creada con tu prompt" : job.cost !== undefined && ` · ${money(job.cost)}`}</small>
        </div>
      </div>
    </Dialog>
  );
}
