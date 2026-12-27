import assert from "node:assert/strict";
import { test } from "node:test";
import { applySuggestion, parseReply } from "../lib/assistant.ts";
import { errorText, parseResult } from "../lib/result.ts";
import { carryOver, coerce, defaults, normalizeFields, toPayload, validate } from "../lib/schema.ts";
import { TOOLS, isUnfiltered, toolForModel } from "../lib/tools.ts";
import { buildStrands, removePiece } from "../lib/strands.ts";
import { uploadLimit } from "../lib/upload.ts";
import type { Job, Model } from "../lib/types.ts";

const video = normalizeFields({
  "x-order-properties": ["prompt", "image_url", "duration", "generate_audio"],
  required: ["prompt", "image_url"],
  properties: {
    generate_audio: { type: "boolean", default: true },
    duration: { type: "int", default: 5, minValue: 3, maxValue: 15, step: 1 },
    image_url: { type: "string", field: "image" },
    prompt: { type: "string" },
    webhook_url: { type: "string" },
  },
});
const edit = normalizeFields({
  required: ["prompt", "images_list"],
  properties: {
    prompt: { type: "string" },
    images_list: { type: "array", field: "images_list", items: { type: "string" }, maxItems: 2 },
    aspect_ratio: { type: "string", enum: ["1:1", "9:16"], default: "1:1" },
  },
});

test("normaliza orden, tipos y valores por defecto, sin webhook", () => {
  assert.deepEqual(video.map((f) => [f.name, f.kind]), [["prompt", "long"], ["image_url", "media"], ["duration", "number"], ["generate_audio", "bool"]]);
  assert.deepEqual(defaults(video), { duration: 5, generate_audio: true });
});

test("no rellena opcionales que deben ir vacíos", () => {
  const f = normalizeFields({ properties: { duration: { type: "int", default: 20, description: "Leave unset to let the model choose." } } });
  assert.deepEqual(defaults(f), {});
});

test("absorbe las rarezas del catálogo", () => {
  const f = normalizeFields({ properties: {
    seed: { type: "int", default: -1, minValue: 0, maxValue: 99 },
    weight: { type: "int", default: 0.65, minValue: 0, maxValue: 1, step: 0.01 },
    voice: { type: "string", enum: ["Ana"], default: "x1" },
  } });
  assert.deepEqual(defaults(f), { weight: 0.65, voice: "x1" });
  assert.deepEqual(validate(f, defaults(f)), {});
  assert.deepEqual(f[2].options, ["x1", "Ana"]);
});

test("valida obligatorios y rangos", () => {
  assert.deepEqual(Object.keys(validate(video, { duration: 99 })), ["prompt", "image_url", "duration"]);
  assert.deepEqual(validate(video, { prompt: "a", image_url: "https://x/a.png", duration: 5 }), {});
});

test("el envío descarta vacíos y campos ajenos, pero conserva false y 0", () => {
  assert.deepEqual(toPayload(video, { prompt: "a", image_url: "", generate_audio: false, otro: 1 }), { prompt: "a", generate_audio: false });
  assert.deepEqual(toPayload(edit, { images_list: ["https://x/a.png", ""] }), { images_list: ["https://x/a.png"] });
});

test("al cambiar de modelo conserva prompt e imagen aunque el campo se llame distinto", () => {
  const v = carryOver(edit, { prompt: "gato", images_list: ["https://x/a.png"], aspect_ratio: "9:16" }, video);
  assert.deepEqual(v, { prompt: "gato", image_url: "https://x/a.png", duration: 5, generate_audio: true });
  assert.deepEqual(carryOver(video, v, edit).images_list, ["https://x/a.png"]);
});

test("coerce solo acepta valores que el campo admite", () => {
  const ar = edit.find((f) => f.name === "aspect_ratio")!;
  const dur = video.find((f) => f.name === "duration")!;
  assert.equal(coerce(ar, "9:16"), "9:16");
  assert.equal(coerce(ar, "7:3"), undefined);
  assert.equal(coerce(dur, "10"), 10);
  assert.equal(coerce(dur, 60), undefined);
  assert.equal(coerce(video[1], "https://malo/x.png"), undefined);
});

test("lee las distintas formas de resultado", () => {
  assert.deepEqual(parseResult({ status: "completed", outputs: ["https://c/a.png?x=1"], urls: { get: "https://api/x" } }).outputs, [{ kind: "image", value: "https://c/a.png?x=1" }]);
  assert.deepEqual(parseResult({ status: "completed", output: { video: "https://c/abc" } }).outputs, [{ kind: "video", value: "https://c/abc" }]);
  assert.deepEqual(parseResult({ status: "completed", output: { model_url: "https://c/m.glb" } }).outputs, [{ kind: "file", value: "https://c/m.glb" }]);
  assert.deepEqual(parseResult({ status: "completed", outputs: ["hola"] }).outputs, [{ kind: "text", value: "hola" }]);
  assert.equal(parseResult({ request_id: "x", status: "processing" }).status, "running");
  assert.equal(parseResult({ status: "failed", error: "nsfw" }).error, "nsfw");
  assert.equal(parseResult({ status: "completed", outputs: [] }).status, "failed");
});

test("saca un mensaje legible de los errores de MuAPI", () => {
  assert.equal(errorText({ detail: { error: { code: "X", message: "Sin saldo" } } }), "Sin saldo");
  assert.equal(errorText({ detail: [{ loc: ["body", "prompt"], msg: "field required" }] }), "prompt: field required");
});

test("convierte la respuesta del asistente en propuestas aplicables", () => {
  const parts = parseReply('Aquí va:\n```prompt\na red fox\n```\n```ajustes\n{"model":"m","params":{"aspect_ratio":"9:16","images_list":["https://malo"]}}\n```\n¿Te sirve?');
  assert.deepEqual(parts.map((p) => p.type), ["text", "suggestion", "text"]);
  const s = parts[1].type === "suggestion" ? parts[1].suggestion : {};
  assert.equal(s.model, "m");
  assert.deepEqual(applySuggestion(edit, {}, s), { prompt: "a red fox", aspect_ratio: "9:16" });
  assert.equal(parseReply("```ajustes\n{roto\n```")[0].type, "text");
  assert.equal(parseReply("```prompt\na\n```\n```prompt\nb\n```").length, 2);
});

test("cada modelo cae en alguna herramienta", () => {
  const m = (name: string, category: string): Model => ({ name, category, description: "", family: "", cost: 0, dynamic: false, soon: false, unfiltered: false });
  assert.equal(toolForModel(m("x", "Categoría nueva")).id, "text");
  assert.equal(toolForModel(m("topaz-image-upscale", "Image to Image"), "upscale").id, "upscale");
  assert.equal(new Set(TOOLS.map((t) => t.id)).size, TOOLS.length);
  assert.ok(isUnfiltered("seedance-2-spicy-text-to-video", ""));
});

test("arma los hilos como árboles y no pierde piezas al borrar", () => {
  const j = (id: string, strand: string, createdAt: number, parent?: string): Job =>
    ({ id, strand, parent, createdAt, dye: 0, model: "m", tool: "image", values: {}, status: "done", outputs: [] });
  const jobs = [j("a", "s1", 1), j("b", "s1", 2, "a"), j("c", "s1", 5, "b"), j("d", "s2", 3)];
  const s = buildStrands(jobs);
  assert.deepEqual(s.map((x) => x.id), ["s1", "s2"]);
  assert.equal(s[0].roots[0].children[0].children[0].job.id, "c");
  const after = buildStrands(removePiece(jobs, "b"));
  assert.equal(after[0].roots[0].children[0].job.id, "c");
  assert.equal(buildStrands([j("z", "s", 1, "ausente")])[0].roots.length, 1);
});

test("el límite de subida respeta el de Vercel", () => {
  const mb = 1024 * 1024;
  assert.ok(uploadLimit({ VERCEL: "1" }) < 4.5 * mb);
  assert.ok(uploadLimit({ VERCEL: "1", VERCEL_SUPPORT_LARGE_REQUEST_BODY: "1" }) < 20 * mb);
  assert.equal(uploadLimit({}), 100 * mb);
});
