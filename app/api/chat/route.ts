import { systemPrompt } from "@/lib/assistant";
import { ApiError, catalog, modelDetail, modelEntry, postJson, readJson, requireKey, route } from "@/lib/muapi";
import { toolById } from "@/lib/tools";
import type { ChatMessage } from "@/lib/types";

export const maxDuration = 120;

export const POST = route(async (req: Request) => {
  const key = await requireKey();
  const { messages, llm, tool, model, values, unfiltered } = await readJson(req);
  const history: ChatMessage[] = (Array.isArray(messages) ? messages : [])
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 12_000) }));
  while (history.length && history[0].role !== "user") history.shift();
  if (history.at(-1)?.role !== "user") throw new ApiError(400, "Escribe un mensaje.", "BAD_REQUEST");

  const [brain, target] = await Promise.all([modelEntry(llm), modelEntry(model)]);
  const { fields } = await modelDetail(target.name);
  const t = toolById(tool);
  const alternatives = [...(await catalog()).values()].filter((m) => t.match(m) && !m.soon && (unfiltered || !m.unfiltered));
  const system = systemPrompt({ toolLabel: t.label, model: target, fields, values: values ?? {}, alternatives });

  const body = await postJson("/v1/chat/completions", {
    model: brain.name, max_tokens: 2000, messages: [{ role: "system", content: system }, ...history],
  }, { key, timeout: 115_000 });
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new ApiError(502, "El asistente no devolvió texto. Prueba otra vez o cambia de modelo de chat.", "EMPTY");
  return Response.json({ content });
});
