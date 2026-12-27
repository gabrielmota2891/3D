import type { Field, FieldKind, MediaKind, ModelDetail, Value, Values } from "./types.ts";

type Raw = Record<string, any>;

const LABELS: Record<string, string> = {
  prompt: "Prompt", negative_prompt: "Qué evitar", aspect_ratio: "Formato", resolution: "Resolución",
  duration: "Duración (s)", image_url: "Imagen", images_list: "Imágenes", last_image: "Imagen final",
  end_image_url: "Imagen final", video_url: "Vídeo", videos_list: "Vídeos", audio_url: "Audio",
  audios_list: "Audios", seed: "Semilla", generate_audio: "Generar sonido", output_format: "Tipo de archivo",
  quality: "Calidad", num_images: "Número de imágenes", width: "Ancho", height: "Alto", style: "Estilo",
  mode: "Modo", swap_url: "Cara nueva", mask_url: "Máscara", system_prompt: "Instrucciones del sistema",
  max_tokens: "Longitud máxima", high_bitrate: "Alta tasa de bits", title: "Título", language: "Idioma",
  voice_id: "Voz", speed: "Velocidad", instrumental: "Solo instrumental", custom_mode: "Modo personalizado",
  model: "Versión", strength: "Intensidad", upscale_factor: "Aumento", target_index: "Cara a cambiar",
  background: "Fondo", camera_fixed: "Cámara fija", keep_original_sound: "Mantener sonido original",
  temperature: "Creatividad", loras: "LoRAs", elements: "Elementos", texture: "Textura", fps: "Fotogramas por segundo",
  image_urls: "Imágenes", draft: "Borrador", volume: "Volumen", pitch: "Tono", vocal_gender: "Voz (género)",
};

const MEDIA: Record<string, [MediaKind, boolean]> = {
  image: ["image", false], video: ["video", false], audio: ["audio", false], zip: ["file", false],
  images_list: ["image", true], videos_list: ["video", true], audios_list: ["audio", true],
};
const LONG = /prompt|text|lyrics|script|caption|description/;
const LEAVE_UNSET = /leave (it |this )?(unset|empty|blank)|\(optional\)/i;

const bool = (v: unknown) => v === true || v === "true";

function normalizeField(name: string, p: Raw, required: boolean): Field {
  const base = {
    name,
    label: LABELS[name] ?? p.title ?? name,
    help: typeof p.description === "string" ? p.description : "",
    required,
  };
  const example = Array.isArray(p.examples) && typeof p.examples[0] === "string" ? p.examples[0] : undefined;
  const media = MEDIA[p.field];

  if (p.type === "array") {
    const items: Raw = p.items ?? {};
    const limits = { maxItems: p.maxItems, minItems: p.minItems };
    if (media) return { ...base, ...limits, kind: "mediaList", media: media[0] };
    if (items.type === "object") return { ...base, ...limits, kind: "objects", fields: normalizeFields(items) };
    return { ...base, ...limits, kind: "lines", integer: items.type === "integer" };
  }
  if (media) return { ...base, kind: media[1] ? "mediaList" : "media", media: media[0] };

  // Un valor por defecto en un campo «déjalo vacío» cambiaría el resultado sin que el usuario lo pida.
  const def: Value = !required && LEAVE_UNSET.test(base.help) ? undefined : p.default ?? undefined;

  if (p.type === "boolean") return { ...base, kind: "bool", default: def === undefined ? undefined : bool(def) };
  if (Array.isArray(p.enum)) {
    // Algún modelo usa por defecto un valor que no lista entre sus opciones.
    const options = def === undefined || p.enum.includes(def) ? p.enum : [def, ...p.enum];
    return { ...base, kind: "select", options, default: def };
  }
  if (["int", "integer", "number", "float"].includes(p.type)) {
    const min = p.minValue ?? p.minimum;
    const max = p.maxValue ?? p.maximum;
    // El catálogo marca como «int» algunos campos con decimales, y usa -1 fuera de rango para decir «al azar».
    const integer = (p.type === "int" || p.type === "integer") && [p.step, min, max, def].every((n) => n == null || Number.isInteger(Number(n)));
    const inRange = def === undefined || ((min == null || Number(def) >= min) && (max == null || Number(def) <= max));
    return { ...base, kind: "number", default: inRange ? def : undefined, integer, min, max, step: p.step };
  }
  const kind: FieldKind = LONG.test(name) ? "long" : "text";
  return { ...base, kind, default: def, example: example ?? p.placeholder, maxLength: p.maxLength };
}

export function normalizeFields(input: Raw): Field[] {
  const props: Record<string, Raw> = input.properties ?? {};
  const order: string[] = input["x-order-properties"] ?? [];
  const names = [...new Set([...order.filter((n) => n in props), ...Object.keys(props)])];
  const required = new Set<string>(input.required ?? []);
  return names
    .filter((n) => n !== "webhook_url" && n !== "idempotency_key")
    .map((n) => normalizeField(n, props[n], required.has(n)));
}

export function normalizeDetail(raw: Raw): ModelDetail {
  const schemas: Raw = raw.input_schema?.schemas ?? {};
  let sample: ModelDetail["sample"];
  for (const p of Object.values<Raw>(schemas.output_data?.properties ?? {})) {
    const url = Array.isArray(p?.examples) ? p.examples[0] : undefined;
    if (typeof url === "string" && url.startsWith("https://")) {
      const kind = kindFromUrl(url);
      if (kind !== "file" || /\.glb($|\?)/i.test(url)) sample = { url, kind };
      break;
    }
  }
  return { name: raw.name, fields: normalizeFields(schemas.input_data ?? {}), sample };
}

export function kindFromUrl(url: string): MediaKind {
  const path = url.split(/[?#]/)[0].toLowerCase();
  if (/\.(png|jpe?g|webp|gif|avif|bmp)$/.test(path)) return "image";
  if (/\.(mp4|webm|mov|m4v|mkv)$/.test(path)) return "video";
  if (/\.(mp3|wav|m4a|ogg|flac|aac)$/.test(path)) return "audio";
  return "file";
}

export function defaults(fields: Field[]): Values {
  const out: Values = {};
  for (const f of fields) if (f.default !== undefined) out[f.name] = f.default;
  return out;
}

export function isEmpty(v: Value): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.every(isEmpty);
  if (typeof v === "object") return Object.values(v).every(isEmpty);
  return false;
}

/** Lo que se envía a la API: sin campos vacíos ni campos de otro modelo. */
export function toPayload(fields: Field[], values: Values): Values {
  const out: Values = {};
  for (const f of fields) {
    const v = values[f.name];
    if (isEmpty(v)) continue;
    if (f.kind === "objects") {
      out[f.name] = (v as Values[]).filter((o) => !isEmpty(o)).map((o) => toPayload(f.fields ?? [], o));
    } else if (Array.isArray(v)) {
      const list = v.filter((x) => !isEmpty(x));
      out[f.name] = f.integer ? list.map(Number) : list;
    } else {
      out[f.name] = v;
    }
  }
  return out;
}

export function validate(fields: Field[], values: Values): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.name];
    if (isEmpty(v)) {
      if (f.required) errors[f.name] = f.kind === "media" || f.kind === "mediaList" ? "Añade un archivo" : "Falta este dato";
      continue;
    }
    if (f.kind === "number") {
      const n = Number(v);
      if (!Number.isFinite(n)) errors[f.name] = "Tiene que ser un número";
      else if (f.min !== undefined && n < f.min) errors[f.name] = `El mínimo es ${f.min}`;
      else if (f.max !== undefined && n > f.max) errors[f.name] = `El máximo es ${f.max}`;
      else if (f.integer && !Number.isInteger(n)) errors[f.name] = "Sin decimales";
    }
    if (typeof v === "string" && f.maxLength && v.length > f.maxLength) errors[f.name] = `Máximo ${f.maxLength} caracteres`;
    if (Array.isArray(v)) {
      const n = v.filter((x) => !isEmpty(x)).length;
      if (f.maxItems && n > f.maxItems) errors[f.name] = `Máximo ${f.maxItems}`;
      else if (f.minItems && n < f.minItems) errors[f.name] = `Mínimo ${f.minItems}`;
      else if (f.kind === "objects") {
        const inner = (v as Values[]).filter((o) => !isEmpty(o)).map((o) => validate(f.fields ?? [], o)).find((e) => Object.keys(e).length);
        if (inner) {
          const [key, msg] = Object.entries(inner)[0];
          errors[f.name] = `${f.fields?.find((x) => x.name === key)?.label ?? key}: ${msg.toLowerCase()}`;
        }
      }
    }
  }
  return errors;
}

/** Acepta un valor propuesto (por el asistente, por ejemplo) solo si el campo lo admite. */
export function coerce(f: Field, v: unknown): Value {
  if (f.kind === "select") return f.options?.find((o) => String(o) === String(v));
  if (f.kind === "bool") return typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : undefined;
  if (f.kind === "number") {
    if (v === null || v === "" || typeof v === "boolean") return undefined;
    const n = Number(v);
    return Object.keys(validate([f], { [f.name]: n })).length ? undefined : n;
  }
  if (f.kind === "text" || f.kind === "long") return typeof v === "string" ? v : undefined;
  return undefined;
}

export const mediaIn = (fields: Field[], values: Values, kind: MediaKind): string[] =>
  fields.filter((f) => f.media === kind).flatMap((f) => values[f.name] ?? []).filter((u): u is string => typeof u === "string" && u !== "");

export function placeMedia(fields: Field[], values: Values, kind: MediaKind, urls: string[]): Values {
  const next = { ...values };
  const left = [...urls];
  const targets = fields.filter((f) => f.media === kind);
  for (const f of [...targets.filter((x) => x.required), ...targets.filter((x) => !x.required)]) {
    if (!left.length) break;
    if (!isEmpty(next[f.name])) continue;
    next[f.name] = f.kind === "mediaList" ? left.splice(0, f.maxItems ?? left.length) : left.shift();
  }
  return next;
}

/** Al cambiar de modelo, conserva lo que el nuevo también entiende. */
export function carryOver(prev: Field[], values: Values, next: Field[]): Values {
  let out = defaults(next);
  for (const f of next) {
    if (f.media || f.kind === "objects" || f.kind === "lines") continue;
    const old = prev.find((p) => p.name === f.name);
    const v = values[f.name];
    if (!old || isEmpty(v) || v === old.default) continue;
    const ok = coerce(f, v);
    if (ok !== undefined) out[f.name] = ok;
  }
  for (const kind of ["image", "video", "audio"] as const) out = placeMedia(next, out, kind, mediaIn(prev, values, kind));
  return out;
}

export const promptField = (fields: Field[]) =>
  fields.find((f) => f.name === "prompt") ?? fields.find((f) => f.kind === "long" && f.name !== "negative_prompt");
