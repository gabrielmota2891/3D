"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseReply, type Suggestion } from "@/lib/assistant";
import { money, pretty } from "@/lib/client";
import type { ChatMessage, Model } from "@/lib/types";

const STARTERS = ["Dame tres ideas para empezar", "¿Qué modelo me conviene para esto?", "Escribe tres variantes de mi prompt"];

export function Assistant({ messages, busy, llm, llms, onLlm, onSend, onApply, onClear }: {
  messages: ChatMessage[];
  busy: boolean;
  llm: string;
  llms: Model[];
  onLlm: (name: string) => void;
  onSend: (text: string) => void;
  onApply: (s: Suggestion) => void;
  onClear: () => void;
}) {
  const [text, setText] = useState("");
  const [applied, setApplied] = useState<string>();
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages.length, busy]);

  const send = () => {
    if (!text.trim() || busy) return;
    onSend(text.trim());
    setText("");
  };

  return (
    <section className="assistant" aria-label="Asistente de prompts">
      <header>
        <h2>Asistente</h2>
        <select aria-label="Modelo del asistente" value={llm} onChange={(e) => onLlm(e.target.value)}>
          {llms.map((m) => <option key={m.name} value={m.name}>{pretty(m.name)}, desde {money(m.cost)}</option>)}
        </select>
        {messages.length > 0 && <button type="button" className="quiet small" onClick={onClear}>Vaciar</button>}
      </header>
      <div className="log" ref={log} role="log" aria-live="polite">
        {!messages.length && (
          <div className="starters">
            <p>Cuéntame la idea con tus palabras. Yo escribo el prompt, ajusto el formato y tú lo coses con un toque.</p>
            {STARTERS.map((s) => <button type="button" key={s} onClick={() => onSend(s)}>{s}</button>)}
          </div>
        )}
        {messages.map((m, i) => m.role === "user"
          ? <p className="said" key={i}>{m.content}</p>
          : <Reply key={i} content={m.content} applied={applied} id={`${i}`} onApply={(s, k) => { onApply(s); setApplied(k); }} />)}
        {busy && <p className="thinking">Pensando…</p>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea
          rows={1} aria-label="Mensaje para el asistente" placeholder="Quiero un vídeo de…" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
        />
        <button type="submit" disabled={!text.trim() || busy}>Enviar</button>
      </form>
    </section>
  );
}

function Reply({ content, id, applied, onApply }: { content: string; id: string; applied?: string; onApply: (s: Suggestion, key: string) => void }) {
  const parts = useMemo(() => parseReply(content), [content]);
  return (
    <div className="reply">
      {parts.map((p, i) => {
        if (p.type === "text") return <p key={i}>{p.text.split(/(\*\*[^*]+\*\*)/).map((t, x) => (t.startsWith("**") && t.endsWith("**") ? <b key={x}>{t.slice(2, -2)}</b> : t))}</p>;
        const key = `${id}.${i}`;
        const { prompt, model, params } = p.suggestion;
        return (
          <div className="suggestion" key={i}>
            {prompt && <p>{prompt}</p>}
            {(model || params) && (
              <ul>
                {model && <li>{pretty(model)}</li>}
                {Object.entries(params ?? {}).map(([k, v]) => <li key={k}>{k.replaceAll("_", " ")}: {String(v)}</li>)}
              </ul>
            )}
            <button type="button" onClick={() => onApply(p.suggestion, key)}>{applied === key ? "Puesto en la mesa" : "Usar"}</button>
          </div>
        );
      })}
    </div>
  );
}
