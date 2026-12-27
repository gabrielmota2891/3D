import { modelEntry, postJson, readJson, route } from "@/lib/muapi";

export const POST = route(async (req: Request, { params }: { params: Promise<{ name: string }> }) => {
  const m = await modelEntry((await params).name);
  const body = await postJson(`/api/v1/models/${encodeURIComponent(m.name)}/estimate-cost`, await readJson(req));
  return Response.json({ cost: body.cost });
});
