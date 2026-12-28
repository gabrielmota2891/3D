import { ApiError, muapi, requireKey, route } from "@/lib/muapi";
import { parseResult } from "@/lib/result";

export const GET = route(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!/^[\w-]{4,128}$/.test(id)) throw new ApiError(400, "Identificador no válido.", "BAD_REQUEST");
  return Response.json(parseResult(await muapi(`/api/v1/predictions/${id}/result`, { key: await requireKey() })));
});
