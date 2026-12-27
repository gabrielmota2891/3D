import { kindFromUrl } from "./schema.ts";
import type { Output, OutputKind } from "./types.ts";

export type Poll = { status: "running" | "done" | "failed"; outputs: Output[]; error?: string; cost?: number };

const FAILED = new Set(["failed", "error", "errored", "cancelled", "canceled", "rejected", "timeout", "expired"]);
const DONE = new Set(["completed", "succeeded", "success", "done", "finished"]);
const SKIP = new Set(["urls", "id", "request_id", "status", "error", "timings", "created_at", "has_nsfw_contents", "cost", "input", "logs", "message"]);
const KEY_KIND: [RegExp, OutputKind][] = [[/video/, "video"], [/audio|music|song/, "audio"], [/image|thumbnail/, "image"]];

function collect(node: unknown, key: string, out: Output[]) {
  if (typeof node === "string") {
    if (!node.trim()) return;
    if (/^https:\/\/\S+$/.test(node)) {
      let kind: OutputKind = kindFromUrl(node);
      if (kind === "file" && !/model|glb|mesh/.test(key)) kind = KEY_KIND.find(([re]) => re.test(key))?.[1] ?? "file";
      if (!out.some((o) => o.value === node)) out.push({ kind, value: node });
    } else if (/^(outputs?|text|content|result|response|transcription|caption)$/.test(key)) {
      out.push({ kind: "text", value: node });
    }
  } else if (Array.isArray(node)) {
    node.forEach((x) => collect(x, key, out));
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) if (!SKIP.has(k)) collect(v, k, out);
  }
}

/** Cada modelo de MuAPI devuelve el resultado con una forma distinta: `outputs`, `output.video`, `output.model_url`… */
export function parseResult(body: any): Poll {
  const inner = body?.output && typeof body.output === "object" && !Array.isArray(body.output) ? body.output : {};
  const status = String(body?.status ?? inner.status ?? "").toLowerCase();
  const cost = body?.cost?.amount_usd;
  const base = { outputs: [] as Output[], cost: typeof cost === "number" ? cost : undefined };
  if (FAILED.has(status)) return { ...base, status: "failed", error: errorText(body) ?? errorText(inner) ?? "El modelo no pudo completar la petición." };
  if (!DONE.has(status)) return { ...base, status: "running" };
  collect({ outputs: body.outputs, output: body.output }, "", base.outputs);
  if (!base.outputs.length) return { ...base, status: "failed", error: "El modelo terminó sin devolver ningún resultado." };
  return { ...base, status: "done" };
}

export function errorText(body: any): string | undefined {
  if (!body) return undefined;
  if (typeof body === "string") return body.trim() || undefined;
  if (Array.isArray(body)) return body.map((d) => d?.msg ? `${(d.loc ?? []).at(-1) ?? ""}: ${d.msg}` : errorText(d)).filter(Boolean).join(". ") || undefined;
  return errorText(body.message) ?? errorText(body.error) ?? errorText(body.detail);
}

export function errorCode(body: any): string | undefined {
  return body?.error?.code ?? body?.detail?.error?.code;
}
