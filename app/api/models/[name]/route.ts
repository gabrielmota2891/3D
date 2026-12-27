import { SHARED, modelDetail, route } from "@/lib/muapi";

export const GET = route(async (_: Request, { params }: { params: Promise<{ name: string }> }) =>
  Response.json(await modelDetail((await params).name), SHARED));
