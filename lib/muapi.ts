import { cookies } from "next/headers";
import { errorCode, errorText } from "./result.ts";
import { normalizeDetail } from "./schema.ts";
import { isUnfiltered } from "./tools.ts";
import type { Model, ModelDetail } from "./types.ts";

const BASE = "https://api.muapi.ai";
export const KEY_COOKIE = "muapi_key";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Convierte cualquier fallo en { error, code } para que la interfaz siempre pueda explicarlo. */
export const route = <A extends unknown[]>(fn: (...a: A) => Promise<Response>) => async (...a: A) => {
  try {
    return await fn(...a);
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ error: e.message, code: e.code }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Error interno del servidor.", code: "INTERNAL" }, { status: 500 });
  }
};

export async function requireKey(): Promise<string> {
  const key = (await cookies()).get(KEY_COOKIE)?.value;
  if (!key) throw new ApiError(401, "Conecta tu clave de MuAPI para continuar.", "NO_KEY");
  return key;
}

export async function muapi(path: string, init: RequestInit & { key?: string; timeout?: number } = {}) {
  const { key, timeout = 60_000, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (key) headers.set("x-api-key", key);
  let res: Response;
  try {
    res = await fetch(BASE + path, { ...rest, headers, cache: "no-store", signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    const late = e instanceof Error && e.name === "TimeoutError";
    throw new ApiError(late ? 504 : 502, late ? "MuAPI tarda demasiado en responder." : "No se pudo contactar con MuAPI.", "UNREACHABLE");
  }
  const text = await res.text();
  let body: any;
  try { body = JSON.parse(text); } catch { body = undefined; }
  if (!res.ok) {
    const code = errorCode(body);
    const billing = res.status === 402 || code === "INSUFFICIENT_CREDITS";
    if (billing) throw new ApiError(402, "Tu cuenta de MuAPI no tiene saldo suficiente.", "NO_CREDIT");
    if (res.status === 401 || code === "FORBIDDEN") throw new ApiError(401, "MuAPI no acepta esta clave.", "BAD_KEY");
    if (res.status === 429) throw new ApiError(429, "Demasiadas peticiones seguidas a MuAPI. Espera unos segundos.", "RATE_LIMIT");
    throw new ApiError(res.status, errorText(body) ?? `MuAPI respondió con un error (${res.status}).`, code);
  }
  if (body === undefined) throw new ApiError(502, "MuAPI devolvió una respuesta que no se entiende.", "BAD_RESPONSE");
  return body;
}

export const postJson = (path: string, data: unknown, opts: { key?: string; timeout?: number } = {}) =>
  muapi(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data), ...opts });

/** El catálogo es público e igual para todos: la red de Vercel lo guarda y evita topar con el límite de MuAPI. */
export const SHARED = { headers: { "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400" } };

type Entry = Model & { endpoint: string };
const HOUR = 3_600_000;
let catalogCache: { at: number; data: Promise<Map<string, Entry>> } | undefined;
const detailCache = new Map<string, { at: number; data: Promise<ModelDetail> }>();

async function loadCatalog() {
  const body = await muapi("/api/v1/models");
  const map = new Map<string, Entry>();
  for (const m of body.models ?? []) {
    // Fuera de «ai» hay herramientas de SEO, contactos y publicación en redes, que no generan contenido.
    if (m.domain !== "ai" || !m.is_enabled) continue;
    map.set(m.name, {
      name: m.name, description: m.description ?? "", category: m.category ?? "other", family: m.family ?? "",
      cost: m.cost ?? 0, dynamic: !!m.dynamic_pricing, soon: !!m.is_coming_soon,
      unfiltered: isUnfiltered(m.name, m.description ?? ""),
      // `endpoint` del catálogo da 404 en unos 40 modelos; la ruta que funciona es `endpoint_url`.
      endpoint: `/api/v1/${m.endpoint_url || m.name}`,
    });
  }
  if (!map.size) throw new ApiError(502, "MuAPI devolvió un catálogo vacío.", "BAD_RESPONSE");
  return map;
}

export function catalog(): Promise<Map<string, Entry>> {
  if (!catalogCache || Date.now() - catalogCache.at > HOUR) {
    const entry = { at: Date.now(), data: loadCatalog() };
    catalogCache = entry;
    entry.data.catch(() => { if (catalogCache === entry) catalogCache = undefined; });
  }
  return catalogCache.data;
}

export async function modelEntry(name: unknown): Promise<Entry> {
  const m = typeof name === "string" ? (await catalog()).get(name) : undefined;
  if (!m) throw new ApiError(404, "Ese modelo no está en el catálogo.", "UNKNOWN_MODEL");
  return m;
}

export async function modelDetail(name: string): Promise<ModelDetail> {
  await modelEntry(name);
  let entry = detailCache.get(name);
  if (!entry || Date.now() - entry.at > HOUR) {
    entry = { at: Date.now(), data: muapi(`/api/v1/models/${encodeURIComponent(name)}`).then(normalizeDetail) };
    detailCache.set(name, entry);
    entry.data.catch(() => detailCache.delete(name));
  }
  return entry.data;
}

export async function readJson(req: Request): Promise<any> {
  try {
    const body = await req.json();
    if (body && typeof body === "object") return body;
  } catch { /* se trata abajo */ }
  throw new ApiError(400, "Petición no válida.", "BAD_REQUEST");
}
