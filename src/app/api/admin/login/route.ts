import { cookies } from "next/headers";
import { ADMIN_COOKIE, checkPassword, expectedAdminSession, passwordConfigured } from "@/lib/auth";

export async function POST(request: Request) {
  if (!passwordConfigured()) {
    return Response.json(
      { error: "Defina ADMIN_PASSWORD no servidor para abrir esta área." },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as { password?: string } | null;
  if (!body?.password || !checkPassword(body.password)) {
    return Response.json({ error: "Senha incorreta." }, { status: 401 });
  }
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, expectedAdminSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return Response.json({ ok: true });
}
