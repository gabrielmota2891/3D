import { ApiError, muapi, requireKey, route } from "@/lib/muapi";

export const maxDuration = 300;
const MAX = 100 * 1024 * 1024;

export const POST = route(async (req: Request) => {
  const key = await requireKey();
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 10_000) throw new ApiError(413, "El archivo supera los 100 MB.", "TOO_BIG");
  const file = (await req.formData().catch(() => undefined))?.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "No llegó ningún archivo.", "BAD_REQUEST");
  if (file.size > MAX) throw new ApiError(413, "El archivo supera los 100 MB.", "TOO_BIG");
  const form = new FormData();
  form.set("file", file, file.name);
  const body = await muapi("/api/v1/upload_file", { method: "POST", body: form, key, timeout: 290_000 });
  const url = [body.url, body.file_url, body.output?.url, body.data?.url].find((u) => typeof u === "string" && u.startsWith("https://"));
  if (!url) throw new ApiError(502, "MuAPI no devolvió la dirección del archivo.", "BAD_RESPONSE");
  return Response.json({ url });
});
