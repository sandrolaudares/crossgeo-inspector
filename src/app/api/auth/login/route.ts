import { cookies } from "next/headers";
import { AccountError, consumeCode, sendAccountCode } from "@/lib/accounts";
import { userSessionCookie } from "@/lib/session-cookie";
import { requestOrigin } from "@/lib/live";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: string; code?: string } | null;
  const email = body?.email ?? "";
  try {
    if (body?.code) {
      const token = consumeCode(email, body.code, "login");
      const cookie = userSessionCookie(token);
      const jar = await cookies();
      jar.set(cookie.name, cookie.value, cookie.options);
      return Response.json({ ok: true });
    }
    const origin = await requestOrigin();
    try {
      await sendAccountCode(email, "login", origin);
    } catch (error) {
      if (error instanceof AccountError && error.status === 409) {
        await sendAccountCode(email, "signup", origin);
        return Response.json({
          ok: true,
          pending: true,
          message: "Esta conta ainda não confirmou o e-mail. Enviamos um novo código de confirmação.",
        });
      }
      throw error;
    }
    return Response.json({ ok: true, pending: false });
  } catch (error) {
    if (error instanceof AccountError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return Response.json({ error: "Não foi possível entrar." }, { status: 500 });
  }
}
