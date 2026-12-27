import { muapi, requireKey, route } from "@/lib/muapi";

export const GET = route(async () => {
  const account = await muapi("/api/v1/account/balance", { key: await requireKey() });
  return Response.json({ balance: Number(account.balance) || 0 });
});
