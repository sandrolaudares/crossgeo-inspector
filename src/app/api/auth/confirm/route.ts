import { cookies } from "next/headers";
import { AccountError, consumeCode } from "@/lib/accounts";
import { userSessionCookie } from "@/lib/session-cookie";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: string; code?: string } | null;
  try {
    const token = consumeCode(body?.email ?? "", body?.code ?? "", "signup");
    const cookie = userSessionCookie(token);
    const jar = await cookies();
    jar.set(cookie.name, cookie.value, cookie.options);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof AccountError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return Response.json({ error: "Não foi possível confirmar o e-mail." }, { status: 500 });
  }
}
