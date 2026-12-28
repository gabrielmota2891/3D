import { coerce, promptField } from "./schema.ts";
import type { Field, Model, Values } from "./types.ts";

export type Suggestion = { prompt?: string; model?: string; params?: Record<string, unknown> };
export type Part = { type: "text"; text: string } | { type: "suggestion"; suggestion: Suggestion };

const BLOCK = /```(prompt|ajustes)[^\S\n]*\n([\s\S]*?)```/g;

/** Separa la respuesta en texto y propuestas aplicables con un clic. */
export function parseReply(content: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  const text = (s: string) => { if (s.trim()) parts.push({ type: "text", text: s.trim() }); };
  for (const m of content.matchAll(BLOCK)) {
    const gap = content.slice(last, m.index);
    text(gap);
    last = m.index + m[0].length;
    if (m[1] === "prompt") {
      parts.push({ type: "suggestion", suggestion: { prompt: m[2].trim() } });
      continue;
    }
    let raw: any;
    try { raw = JSON.parse(m[2]); } catch { text(m[2]); continue; }
    const settings: Suggestion = {
      model: typeof raw?.model === "string" ? raw.model : undefined,
      params: raw?.params && typeof raw.params === "object" && !Array.isArray(raw.params) ? raw.params : undefined,
    };
    if (!settings.model && !settings.params) continue;
    const prev = parts.at(-1);
    // Un bloque de ajustes justo detrás de un prompt forma parte de la misma propuesta.
    if (prev?.type === "suggestion" && !gap.trim() && !prev.suggestion.params && !prev.suggestion.model) Object.assign(prev.suggestion, settings);
    else parts.push({ type: "suggestion", suggestion: settings });
  }
  text(content.slice(last));
  return parts;
}

export function applySuggestion(fields: Field[], values: Values, s: Suggestion): Values {
  const next = { ...values };
  for (const [k, v] of Object.entries(s.params ?? {})) {
    const f = fields.find((x) => x.name === k);
    const ok = f && coerce(f, v);
    if (ok !== undefined) next[k] = ok;
  }
  const p = promptField(fields);
  if (s.prompt && p) next[p.name] = s.prompt;
  return next;
}

export type AssistantContext = { toolLabel: string; model: Model; fields: Field[]; values: Values; alternatives: Model[] };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

export function systemPrompt(c: AssistantContext): string {
  const fields = c.fields.map((f) => {
    const extra = f.options ? ` opciones: ${f.options.join(", ")}` : f.min !== undefined || f.max !== undefined ? ` rango: ${f.min ?? "…"}–${f.max ?? "…"}` : "";
    const v = c.values[f.name];
    const now = f.media ? (v && (!Array.isArray(v) || v.length) ? " (archivo ya añadido)" : " (sin archivo)")
      : f.kind !== "objects" && v !== undefined && v !== "" ? ` valor actual: ${JSON.stringify(v)}` : "";
    return `- ${f.name} [${f.kind}${f.required ? ", obligatorio" : ""}] ${clip(f.help, 180)}${extra}${now}`;
  }).join("\n");
  const others = c.alternatives.slice(0, 80).map((m) => `${m.name} (${m.cost} $)`).join(", ");
  return `Eres el asistente de prompts de un estudio de generación de imagen, vídeo, audio y 3D. Ayudas a convertir ideas en prompts que funcionan y a elegir modelo y ajustes.

Situación actual
Herramienta: ${c.toolLabel}
Modelo: ${c.model.name} — ${clip(c.model.description, 400)}
Campos del modelo:
${fields}
Otros modelos de esta herramienta: ${others}

Cómo respondes
- Habla en el idioma del usuario, breve y directo. Escribe los prompts en inglés salvo que pidan otro idioma o que el texto vaya cantado, hablado o escrito en la imagen.
- Adapta el prompt al modelo. Imagen: sujeto, acción, entorno, encuadre, luz, estilo. Vídeo: además movimiento del sujeto y de la cámara; si parte de una imagen, describe lo que cambia y no lo que ya se ve. Edición: di qué cambia y qué se conserva.
- Si la idea es vaga, propón una versión con decisiones razonables y haz como mucho una pregunta.
- Pon cada prompt listo para usar en su propio bloque:
\`\`\`prompt
texto del prompt
\`\`\`
- Si conviene cambiar ajustes o modelo, añade justo detrás del prompt, solo con campos y valores de la lista de arriba:
\`\`\`ajustes
{"model": "nombre-del-modelo", "params": {"aspect_ratio": "9:16"}}
\`\`\`
Omite "model" si sirve el actual. El usuario aplica cada bloque con un botón.
- No ves las imágenes ni los vídeos del usuario; si necesitas saber qué muestran, pregúntalo. No inventes funciones del modelo.
- No ayudes con contenido sexual de personas reales ni de menores, ni a suplantar a nadie sin su permiso.`;
}
