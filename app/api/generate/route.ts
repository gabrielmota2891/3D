import { ApiError, modelDetail, modelEntry, postJson, readJson, requireKey, route } from "@/lib/muapi";
import { parseResult } from "@/lib/result";
import { toPayload, validate } from "@/lib/schema";

export const maxDuration = 300;

export const POST = route(async (req: Request) => {
  const key = await requireKey();
  const { model, values } = await readJson(req);
  const entry = await modelEntry(model);
  if (entry.soon) throw new ApiError(400, "Este modelo todavía no está disponible.", "SOON");
  const { fields } = await modelDetail(entry.name);
  const payload = toPayload(fields, values ?? {});
  const problem = Object.entries(validate(fields, payload))[0];
  if (problem) throw new ApiError(400, `${fields.find((f) => f.name === problem[0])?.label}: ${problem[1]}`, "INVALID");

  const body = await postJson(entry.endpoint, payload, { key, timeout: 290_000 });
  const requestId = body.request_id ?? body.id ?? body.output?.id;
  const result = parseResult(body);
  if (result.status === "running" && !requestId) throw new ApiError(502, "MuAPI no devolvió el identificador del trabajo.", "BAD_RESPONSE");
  return Response.json({ requestId, ...result });
});
