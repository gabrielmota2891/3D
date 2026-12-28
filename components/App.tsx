"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applySuggestion, type Suggestion } from "@/lib/assistant";
import { api, ClientError, getDetail, loadSaved, money, post, save, uid } from "@/lib/client";
import type { Poll } from "@/lib/result";
import { carryOver, defaults, placeMedia, promptField, toPayload, validate } from "@/lib/schema";
import { removePiece } from "@/lib/strands";
import { toolById, toolForModel } from "@/lib/tools";
import type { ChatMessage, Draft, Field, Job, Model, ModelDetail, OutputKind, Prefs, Value, Values } from "@/lib/types";
import { Assistant } from "./Assistant";
import { ModelPicker, Settings, Viewer } from "./Dialogs";
import { Mesa } from "./Mesa";
import { Strands } from "./Strands";

const DYES = 6;
const CHAT = /^(claude|gemini|gpt|grok|deepseek|kimi|qwen|glm|hermes|llama|gemma|mistral|abliterated|venice|mimo|magnum|euryale|anubis|cydonia|nevoria|wayfarer|mythomax|stheno|aion|eva)/;
const FIRST = toolById("image");
const newDraft = (dye: number): Draft => ({ tool: FIRST.id, model: FIRST.defaultModel, values: {}, count: 1, strand: uid(), dye });
type Notice = { text: string; offerPractice?: boolean; action?: { label: string; run: () => void }; href?: string };

export default function App() {
  const [ready, setReady] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [prefs, setPrefs] = useState<Prefs>({ llm: "claude-sonnet-5-6", unfiltered: false, practice: false, theme: "system" });
  const [draft, setDraft] = useState<Draft>(() => ({ ...newDraft(0), strand: "" }));
  const [detail, setDetail] = useState<ModelDetail>();
  const [loading, setLoading] = useState(true);
  const [models, setModels] = useState<Model[]>([]);
  const [connected, setConnected] = useState(false);
  const [balance, setBalance] = useState<number>();
  const [cost, setCost] = useState<number>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [open, setOpen] = useState<"picker" | "settings" | undefined>();
  const [viewing, setViewing] = useState<string>();
  const [notice, setNotice] = useState<Notice>();
  const [view, setView] = useState<"mesa" | "hilos">("mesa");

  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const detailRef = useRef(detail);
  detailRef.current = detail;
  const switching = useRef(0);

  const fail = useCallback((e: unknown) => {
    const code = e instanceof ClientError ? e.code : undefined;
    if (code === "NO_KEY" || code === "BAD_KEY") {
      setConnected(false);
      setBalance(undefined);
      setOpen("settings");
    }
    setNotice({ text: (e as Error).message, offerPractice: code === "NO_CREDIT", href: code === "NO_CREDIT" ? "https://muapi.ai/topup" : undefined });
  }, []);

  const refreshBalance = useCallback(async () => {
    try {
      setBalance((await api<{ balance: number }>("account")).balance);
      setConnected(true);
    } catch (e) {
      if (e instanceof ClientError && e.status === 401) setConnected(false);
    }
  }, []);

  /** Cambia de herramienta o modelo; `fill` decide los valores cuando ya se conocen los campos nuevos. */
  const switchTo = useCallback(async (next: Partial<Draft> & { model: string }, fill: (fields: Field[]) => Values) => {
    const turn = ++switching.current;
    setLoading(true);
    try {
      const d = await getDetail(next.model);
      if (turn !== switching.current) return;
      const values = fill(d.fields);
      setDetail(d);
      setErrors({});
      setDraft((old) => ({ ...old, ...next, values }));
    } catch (e) {
      if (turn === switching.current) fail(e);
    } finally {
      if (turn === switching.current) setLoading(false);
    }
  }, [fail]);

  const loadModels = useCallback(async () => {
    try {
      setModels((await api<{ models: Model[] }>("models")).models);
    } catch (e) {
      setNotice({ text: (e as Error).message, action: { label: "Reintentar", run: () => void loadModels() } });
    }
  }, []);

  useEffect(() => {
    const s = loadSaved();
    // Un envío que quedó a medias al cerrar la página no tiene identificador con el que preguntar por él.
    const restored = s.jobs.filter((j) => !(j.sample && j.status === "running")).map((j) => (j.status === "running" && !j.requestId
      ? { ...j, status: "failed" as const, error: "La página se cerró durante el envío. Mira tu historial en MuAPI por si se llegó a crear." } : j));
    setJobs(restored);
    setChat(s.chat);
    setPrefs((p) => ({ ...p, ...s.prefs }));
    const d = s.draft ?? newDraft(0);
    setDraft(d);
    setReady(true);
    void loadModels();
    void refreshBalance();
    void switchTo(d, (f) => (s.draft ? { ...d.values } : defaults(f)));
  }, [loadModels, refreshBalance, switchTo]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      if (!save({ jobs, chat, prefs, draft })) setNotice({ text: "No queda espacio en el navegador para guardar más piezas. Borra algunas." });
    }, 300);
    return () => clearTimeout(t);
  }, [ready, jobs, chat, prefs, draft]);

  useEffect(() => {
    if (!ready) return;
    if (prefs.theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = prefs.theme;
  }, [ready, prefs.theme]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(undefined), 9000);
    return () => clearTimeout(t);
  }, [notice]);

  // Precio exacto según los ajustes; si MuAPI no lo sabe calcular, la mesa muestra el precio base.
  const payload = useMemo(() => (detail ? JSON.stringify(toPayload(detail.fields, draft.values)) : ""), [detail, draft.values]);
  const dynamicPrice = models.find((m) => m.name === detail?.name)?.dynamic;
  useEffect(() => {
    setCost(undefined);
    if (!detail || !payload || !dynamicPrice) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await post<{ cost: unknown }>(`models/${encodeURIComponent(detail.name)}/cost`, JSON.parse(payload), stop.signal);
        if (!stop.signal.aborted && typeof r.cost === "number") setCost(r.cost);
      } catch { /* se queda el precio base */ }
    }, 700);
    return () => { clearTimeout(t); stop.abort(); };
  }, [detail, payload, dynamicPrice]);

  const patch = useCallback((id: string, p: Partial<Job>) => setJobs((all) => all.map((j) => (j.id === id ? { ...j, ...p } : j))), []);

  const settle = useCallback((id: string, r: Poll) => {
    if (r.status === "running") return;
    patch(id, { status: r.status, outputs: r.outputs, error: r.error, finishedAt: Date.now(), ...(r.cost !== undefined && { cost: r.cost }) });
    void refreshBalance();
  }, [patch, refreshBalance]);

  const running = jobs.some((j) => j.status === "running" && j.requestId);
  useEffect(() => {
    if (!running) return;
    const asking = new Set<string>();
    const nextAt = new Map<string, number>();
    const t = setInterval(() => {
      const now = Date.now();
      for (const j of jobsRef.current) {
        if (j.status !== "running" || !j.requestId || asking.has(j.id) || (nextAt.get(j.id) ?? 0) > now) continue;
        asking.add(j.id);
        nextAt.set(j.id, now + (now - j.createdAt > 90_000 ? 8000 : 3000));
        api<Poll>(`jobs/${j.requestId}`)
          .then((r) => settle(j.id, r))
          .catch((e: ClientError) => {
            if (e.status === 401) nextAt.set(j.id, Date.now() + 30_000);
            else if (e.status === 429 || e.status === 0 || e.status >= 500) nextAt.set(j.id, Date.now() + 10_000);
            else patch(j.id, { status: "failed", error: e.message, finishedAt: Date.now() });
          })
          .finally(() => asking.delete(j.id));
      }
    }, 1000);
    return () => clearInterval(t);
  }, [running, settle, patch]);

  async function create() {
    if (!detail || sending || loading) return;
    const found = validate(detail.fields, draft.values);
    setErrors(found);
    if (Object.keys(found).length) {
      setNotice({ text: `Revisa estos datos: ${detail.fields.filter((f) => found[f.name]).map((f) => `${f.label} (${found[f.name].toLowerCase()})`).join(", ")}.` });
      return;
    }
    if (prefs.practice) {
      if (!detail.sample) {
        setNotice({ text: "MuAPI no publica una muestra de este modelo. Elige otro para seguir probando." });
        return;
      }
    } else if (!connected) {
      setOpen("settings");
      return;
    }
    setSending(true);
    setView("hilos");
    const batch: Job[] = Array.from({ length: draft.count }, (_, i) => ({
      id: uid(), strand: draft.strand, parent: draft.parent, dye: draft.dye, model: draft.model, tool: draft.tool,
      values: draft.values, status: "running", outputs: [], createdAt: Date.now() + i, ...(prefs.practice ? { sample: true, cost: 0 } : { cost }),
    }));
    setJobs((all) => [...all, ...batch]);
    if (prefs.practice) {
      const { url, kind } = detail.sample!;
      setTimeout(() => batch.forEach((j) => patch(j.id, { status: "done", outputs: [{ kind, value: url }], finishedAt: Date.now() })), 1400);
      setSending(false);
      return;
    }
    let problem: unknown;
    for (const job of batch) {
      if (problem) break;
      try {
        const r = await post<Poll & { requestId?: string }>("generate", { model: job.model, values: job.values });
        if (r.requestId) patch(job.id, { requestId: r.requestId });
        settle(job.id, r);
      } catch (e) {
        problem = e;
        const code = (e as ClientError).code;
        // Si no llegó a cobrarse ni a crearse nada, la pieza sobra; si hay duda, se queda a la vista con su motivo.
        const certain = ["NO_KEY", "BAD_KEY", "NO_CREDIT", "INVALID", "SOON", "RATE_LIMIT", "OFFLINE"].includes(code ?? "");
        const idx = batch.indexOf(job);
        const drop = new Set(batch.slice(certain ? idx : idx + 1).map((b) => b.id));
        setJobs((all) => all.filter((j) => !drop.has(j.id)).map((j) => (j.id === job.id ? { ...j, status: "failed", error: (e as Error).message } : j)));
        fail(e);
        if (certain && idx === 0) setView("mesa");
      }
    }
    setSending(false);
  }

  function pickTool(id: string) {
    const from = detailRef.current?.fields ?? [];
    const old = draftRef.current;
    void switchTo({ tool: id, model: toolById(id).defaultModel }, (f) => carryOver(from, old.values, f));
  }

  function pickModel(m: Model) {
    setOpen(undefined);
    const from = detailRef.current?.fields ?? [];
    const old = draftRef.current;
    void switchTo({ model: m.name, tool: toolForModel(m, old.tool).id }, (f) => carryOver(from, old.values, f));
  }

  function newIdea() {
    const used = new Set(jobsRef.current.map((j) => j.strand)).size;
    const d = newDraft(used % DYES);
    void switchTo({ ...d, parent: undefined }, defaults);
  }

  function continueFrom(job: Job, toolId: string, url: string) {
    const kind = job.outputs.find((o) => o.value === url)?.kind as Exclude<OutputKind, "text">;
    setViewing(undefined);
    setView("mesa");
    void switchTo(
      { tool: toolId, model: toolById(toolId).defaultModel, strand: job.strand, dye: job.dye, parent: job.id, count: 1 },
      (f) => placeMedia(f, defaults(f), kind, [url]),
    );
  }

  function reuse(job: Job) {
    setViewing(undefined);
    setView("mesa");
    void switchTo({ tool: job.tool, model: job.model, strand: job.strand, dye: job.dye, parent: job.parent, count: 1 }, () => ({ ...job.values }));
  }

  function remove(job: Job) {
    const before = jobsRef.current;
    setViewing(undefined);
    setJobs(removePiece(before, job.id));
    if (draftRef.current.parent === job.id) setDraft((d) => ({ ...d, parent: job.parent }));
    setNotice({
      text: "Pieza borrada.",
      action: {
        label: "Deshacer",
        run: () => setJobs((now) => {
          const kids = new Set(before.filter((j) => j.parent === job.id).map((j) => j.id));
          return [...now.map((j) => (kids.has(j.id) ? { ...j, parent: job.id } : j)), job];
        }),
      },
    });
  }

  function practice(on: boolean) {
    setPrefs((p) => ({ ...p, practice: on }));
    setNotice(undefined);
    setOpen(undefined);
  }

  async function ask(text: string) {
    if (thinking) return;
    if (!connected) {
      setOpen("settings");
      return;
    }
    const next: ChatMessage[] = [...chat, { role: "user", content: text }];
    setChat(next);
    setThinking(true);
    try {
      const { content } = await post<{ content: string }>("chat", {
        messages: next.slice(-20), llm: prefs.llm, tool: draft.tool, model: draft.model, values: draft.values, unfiltered: prefs.unfiltered,
      });
      setChat((c) => (c.at(-1)?.content === text ? [...c, { role: "assistant", content }] : c));
      void refreshBalance();
    } catch (e) {
      setChat((c) => (c.at(-1)?.content === text ? c.slice(0, -1) : c));
      fail(e);
    } finally {
      setThinking(false);
    }
  }

  function apply(s: Suggestion) {
    const d = draftRef.current;
    const target = s.model && s.model !== d.model ? models.find((m) => m.name === s.model && !m.soon) : undefined;
    if (!target) {
      const fields = detailRef.current?.fields ?? [];
      setDraft((x) => ({ ...x, values: applySuggestion(fields, x.values, s) }));
      if (s.model && s.model !== d.model) setNotice({ text: `El modelo ${s.model} no está en el catálogo. He aplicado el resto.` });
    } else {
      const from = detailRef.current?.fields ?? [];
      void switchTo({ model: target.name, tool: toolForModel(target, d.tool).id }, (f) => applySuggestion(f, carryOver(from, d.values, f), s));
    }
    document.getElementById("prompt")?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function setValue(name: string, v: Value) {
    setDraft((d) => ({ ...d, values: { ...d.values, [name]: v } }));
    if (errors[name]) setErrors(({ [name]: _, ...rest }) => rest);
  }

  const model = models.find((m) => m.name === draft.model);
  const llms = useMemo(() => {
    const NOT_CHAT = /any-llm|vision|script|codex|openai$/;
    return models.filter((m) => m.category === "Text to Text" && !m.soon && !NOT_CHAT.test(m.name) && (prefs.unfiltered || !m.unfiltered) && CHAT.test(m.name));
  }, [models, prefs.unfiltered]);
  const parent = jobs.find((j) => j.id === draft.parent);
  const viewed = jobs.find((j) => j.id === viewing);
  const runningCount = jobs.filter((j) => j.status === "running").length;

  return (
    <div className="app" data-dye={0} data-view={view}>
      <header className="bar">
        <h1>An<span>Vai</span></h1>
        <nav aria-label="Vistas">
          <button type="button" aria-pressed={view === "mesa"} onClick={() => setView("mesa")}>Mesa</button>
          <button type="button" aria-pressed={view === "hilos"} onClick={() => setView("hilos")}>Hilos{runningCount > 0 && ` (${runningCount})`}</button>
        </nav>
        <div className="bar-end">
          {connected && balance !== undefined && (balance > 0
            ? <span className="balance">{money(balance)}</span>
            : <a className="balance empty" href="https://muapi.ai/topup" target="_blank" rel="noreferrer" aria-label="Sin saldo: recargar">Sin saldo<span className="long">: recargar</span></a>)}
          <button type="button" className={connected ? "quiet" : "solid"} onClick={() => setOpen("settings")}>{connected || !ready ? "Ajustes" : <>Conectar<span className="long"> MuAPI</span></>}</button>
        </div>
      </header>

      <main>
        <div className="work">
          <Mesa
            draft={draft} model={model} detail={detail} loading={loading} parent={parent} cost={cost} errors={errors} sending={sending}
            practice={prefs.practice} hasSample={!!detail?.sample} onLeavePractice={() => practice(false)}
            isNew={!jobs.some((j) => j.strand === draft.strand)}
            onTool={pickTool} onPickModel={() => setOpen("picker")} onValue={setValue} onCount={(count) => setDraft((d) => ({ ...d, count }))}
            onCreate={() => void create()} onNew={newIdea} onFail={fail}
            onAskAssistant={() => {
              const f = detail && promptField(detail.fields);
              const current = f ? draft.values[f.name] : "";
              void ask(typeof current === "string" && current.trim() ? `Mejora este prompt para el modelo que tengo elegido:\n${current.trim()}` : "Aún no tengo prompt. Proponme uno para esta herramienta y este modelo.");
            }}
          />
          <Assistant messages={chat} busy={thinking} llm={prefs.llm} llms={llms} onLlm={(llm) => setPrefs((p) => ({ ...p, llm }))} onSend={(t) => void ask(t)} onApply={apply} onClear={() => setChat([])} />
        </div>
        <Strands
          jobs={jobs} active={draft.parent} sample={detail?.sample && { model: detail.name, data: detail.sample }}
          practice={prefs.practice} onPractice={() => practice(true)}
          onOpen={(j) => setViewing(j.id)} onContinue={(j) => setViewing(j.id)}
        />
      </main>

      {open === "picker" && <ModelPicker models={models} tool={draft.tool} current={draft.model} unfiltered={prefs.unfiltered} onPick={pickModel} onClose={() => setOpen(undefined)} />}
      {open === "settings" && (
        <Settings connected={connected} prefs={prefs} onPrefs={(p) => setPrefs((x) => ({ ...x, ...p }))} onClose={() => setOpen(undefined)}
          onConnected={(b) => { setConnected(b !== undefined); setBalance(b); setNotice({ text: b === undefined ? "Clave desconectada." : "MuAPI conectada." }); }} />
      )}
      {viewed && (
        <Viewer key={viewed.id} job={viewed} onClose={() => setViewing(undefined)} onContinue={(t, url) => continueFrom(viewed, t, url)}
          onReuse={() => reuse(viewed)} onFavorite={() => patch(viewed.id, { favorite: !viewed.favorite })} onDelete={() => remove(viewed)} />
      )}
      {notice && (
        <div className="notice" role="status">
          <span>{notice.text}</span>
          {notice.href && <a href={notice.href} target="_blank" rel="noreferrer">Recargar saldo</a>}
          {notice.offerPractice && !prefs.practice && <button type="button" onClick={() => practice(true)}>Probar con muestras</button>}
          {notice.action && <button type="button" onClick={() => { notice.action!.run(); setNotice(undefined); }}>{notice.action.label}</button>}
          <button type="button" onClick={() => setNotice(undefined)}>Cerrar</button>
        </div>
      )}
    </div>
  );
}
