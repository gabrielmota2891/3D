"use client";
import { useEffect, useMemo, useState } from "react";
import { pretty } from "@/lib/client";
import { buildStrands, type Node, type Strand } from "@/lib/strands";
import { toolById } from "@/lib/tools";
import type { Job, ModelDetail } from "@/lib/types";

const words = (j: Job) => (typeof j.values.prompt === "string" && j.values.prompt.trim()) || pretty(j.model);
const matches = (n: Node, q: string, fav: boolean): boolean =>
  ((!fav || !!n.job.favorite) && `${words(n.job)} ${n.job.model} ${toolById(n.job.tool).label}`.toLowerCase().includes(q)) || n.children.some((c) => matches(c, q, fav));

export function Strands({ jobs, active, sample, practice, onPractice, onOpen, onContinue }: {
  jobs: Job[];
  active?: string;
  sample?: { model: string; data: NonNullable<ModelDetail["sample"]> };
  practice: boolean;
  onPractice: () => void;
  onOpen: (j: Job) => void;
  onContinue: (j: Job) => void;
}) {
  const [q, setQ] = useState("");
  const [fav, setFav] = useState(false);
  const all = useMemo(() => buildStrands(jobs), [jobs]);
  const shown = all.filter((s) => s.roots.some((r) => matches(r, q.trim().toLowerCase(), fav)));

  if (!jobs.length) return <Empty sample={sample} practice={practice} onPractice={onPractice} />;
  return (
    <section className="strands" aria-label="Tus hilos">
      <header>
        <h2>{all.length === 1 ? "1 hilo" : `${all.length} hilos`}</h2>
        <input className="input" type="search" placeholder="Buscar en tus hilos" aria-label="Buscar en tus hilos" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="quiet" aria-pressed={fav} onClick={() => setFav(!fav)}>Favoritas</button>
      </header>
      {shown.map((s) => <StrandRow key={s.id} strand={s} active={active} onOpen={onOpen} onContinue={onContinue} />)}
      {!shown.length && <p className="none">{fav && !q ? "Aún no has marcado ninguna pieza como favorita." : "Ningún hilo coincide con la búsqueda."}</p>}
    </section>
  );
}

function StrandRow({ strand, ...rest }: { strand: Strand; active?: string; onOpen: (j: Job) => void; onContinue: (j: Job) => void }) {
  return (
    <article className="strand" data-dye={strand.dye}>
      <h3>{words(strand.roots[0].job)}</h3>
      <div className="loom" tabIndex={0} role="group" aria-label="Pasos del hilo">
        <div className="kids roots">{strand.roots.map((n) => <Branch key={n.job.id} node={n} {...rest} />)}</div>
      </div>
    </article>
  );
}

function Branch({ node, active, onOpen, onContinue }: { node: Node; active?: string; onOpen: (j: Job) => void; onContinue: (j: Job) => void }) {
  const { job, children } = node;
  return (
    <div className="branch" data-status={job.status}>
      <span className="stitch"><span>{toolById(job.tool).label}</span></span>
      <Piece job={job} active={active === job.id} onOpen={onOpen} />
      {children.length > 0 ? (
        <div className="kids">{children.map((c) => <Branch key={c.job.id} node={c} active={active} onOpen={onOpen} onContinue={onContinue} />)}</div>
      ) : job.status === "done" && job.outputs.some((o) => ["image", "video", "audio"].includes(o.kind)) && (
        <button type="button" className="tail" onClick={() => onContinue(job)}>Seguir</button>
      )}
    </div>
  );
}

function Piece({ job, active, onOpen }: { job: Job; active: boolean; onOpen: (j: Job) => void }) {
  const out = job.outputs[0];
  const label = `${toolById(job.tool).label} con ${pretty(job.model)}: ${words(job).slice(0, 80)}`;
  return (
    <button type="button" className="piece" data-kind={job.status === "done" ? out?.kind : job.status} data-active={active || undefined} onClick={() => onOpen(job)} aria-label={label}>
      {job.status === "running" && <><b>Cosiendo</b><Elapsed since={job.createdAt} /></>}
      {job.status === "failed" && <><b>Se rompió el hilo</b><span>{job.error}</span></>}
      {job.status === "done" && out?.kind === "image" && <img src={out.value} alt="" loading="lazy" />}
      {job.status === "done" && out?.kind === "video" && (
        <video src={out.value} muted loop playsInline preload="metadata" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} />
      )}
      {job.status === "done" && out?.kind === "audio" && <><b>Audio</b><span>{words(job)}</span></>}
      {job.status === "done" && out?.kind === "text" && <span className="excerpt">{out.value}</span>}
      {job.status === "done" && out?.kind === "file" && <><b>Archivo 3D o ZIP</b><span>{words(job)}</span></>}
      {job.sample && job.status === "done" && <em>Muestra</em>}
      {job.outputs.length > 1 && <em>{job.outputs.length}</em>}
      {job.favorite && <i aria-label="Favorita">★</i>}
    </button>
  );
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.round((now - since) / 1000));
  return <span>{s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`}</span>;
}

function Empty({ sample, practice, onPractice }: { practice: boolean; onPractice: () => void; sample?: { model: string; data: NonNullable<ModelDetail["sample"]> } }) {
  const [broken, setBroken] = useState<string>();
  const ok = sample && broken !== sample.data.url ? sample : undefined;
  return (
    <section className="strands blank" aria-label="Tus hilos">
      <h2>Una idea, un hilo.</h2>
      <p>Lo que crees aparecerá aquí. Desde cada pieza puedes seguir cosiendo: anímala, mejórala o cámbiala sin perder lo anterior.</p>
      {!practice && <button type="button" className="quiet" onClick={onPractice}>Probar con muestras, sin clave ni saldo</button>}
      <div className="branch demo" aria-hidden>
        <div className="piece" data-kind={ok ? ok.data.kind : "ghost"}>
          {ok?.data.kind === "image" && <img src={ok.data.url} alt="" onError={() => setBroken(ok.data.url)} />}
          {ok?.data.kind === "video" && <video src={ok.data.url} muted loop autoPlay playsInline onError={() => setBroken(ok.data.url)} />}
          {(!ok || !["image", "video"].includes(ok.data.kind)) && <b>Crear</b>}
        </div>
        <div className="kids">
          <div className="branch"><span className="stitch"><span>Animar imagen</span></span><div className="piece" data-kind="ghost"><b>Vídeo</b></div></div>
          <div className="branch"><span className="stitch"><span>Mejorar calidad</span></span><div className="piece" data-kind="ghost"><b>Más detalle</b></div></div>
        </div>
      </div>
      {ok && <small>La pieza de muestra es de {pretty(ok.model)}, publicada por MuAPI.</small>}
    </section>
  );
}
