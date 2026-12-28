import type { Job, ModelDetail, Prefs, ChatMessage, Draft } from "./types.ts";

export class ClientError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ClientError(0, "Sin conexión con la app. Revisa tu internet.", "OFFLINE");
  }
  const body = await res.json().catch(() => undefined);
  if (!res.ok) throw new ClientError(res.status, body?.error ?? (res.status === 413 ? "El archivo es demasiado grande para subirlo. Pega un enlace." : `Error ${res.status}`), body?.code);
  return body as T;
}

export const post = <T,>(path: string, data: unknown, signal?: AbortSignal) =>
  api<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data), signal });

const details = new Map<string, Promise<ModelDetail>>();
export function getDetail(name: string): Promise<ModelDetail> {
  let d = details.get(name);
  if (!d) {
    d = api<ModelDetail>(`models/${encodeURIComponent(name)}`);
    details.set(name, d);
    d.catch(() => details.delete(name));
  }
  return d;
}

const STORE = "anvai:v1";
export type Saved = { jobs: Job[]; chat: ChatMessage[]; prefs: Partial<Prefs>; draft?: Draft };

export function loadSaved(): Saved {
  const empty: Saved = { jobs: [], chat: [], prefs: {} };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(STORE) ?? "{}") };
  } catch {
    return empty;
  }
}

export function save(s: Saved): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, "0")).join("");

export const money = (n: number) =>
  `${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.1 ? 4 : 2 })} $`;

const TASK = /-(text-to-(image|video)|image-to-video|[ti]2[vi])$/;
export const pretty = (name: string) =>
  name.replace(TASK, "").replace(/(\d)-(\d)(?!\w)/g, "$1.$2").split("-").map((w) => (/^(ai|tts|gpt|ltx|hd|3d|vip|lora|glm|[ti]2[vi])$/.test(w) ? w.toUpperCase() : /^v\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
