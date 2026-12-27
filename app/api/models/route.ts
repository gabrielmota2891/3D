import { SHARED, catalog, route } from "@/lib/muapi";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const models = [...(await catalog()).values()].map(({ endpoint: _, ...m }) => m);
  return Response.json({ models }, SHARED);
});
