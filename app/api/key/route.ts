import { cookies } from "next/headers";
import { ApiError, KEY_COOKIE, muapi, readJson, route } from "@/lib/muapi";

export const POST = route(async (req: Request) => {
  const { key } = await readJson(req);
  const clean = typeof key === "string" ? key.trim() : "";
  if (!/^[\x21-\x7e]{8,512}$/.test(clean)) throw new ApiError(400, "Eso no parece una clave de MuAPI.", "BAD_KEY");
  const account = await muapi("/api/v1/account/balance", { key: clean });
  const https = (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol).startsWith("https");
  (await cookies()).set(KEY_COOKIE, clean, { httpOnly: true, sameSite: "strict", secure: https, path: "/", maxAge: 60 * 60 * 24 * 180 });
  return Response.json({ balance: Number(account.balance) || 0 });
});

export const DELETE = route(async () => {
  (await cookies()).delete(KEY_COOKIE);
  return Response.json({ ok: true });
});
