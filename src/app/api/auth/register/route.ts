import { AccountError, registerAccount, sendAccountCode } from "@/lib/accounts";
import { requestOrigin } from "@/lib/live";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    company?: string;
    email?: string;
    phone?: string;
  } | null;
  try {
    const account = registerAccount({
      name: body?.name ?? "",
      company: body?.company ?? "",
      email: body?.email ?? "",
      phone: body?.phone ?? "",
    });
    const origin = await requestOrigin();
    await sendAccountCode(account.email, "signup", origin);
    return Response.json({ ok: true, email: account.email });
  } catch (error) {
    if (error instanceof AccountError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return Response.json({ error: "Não foi possível criar a conta." }, { status: 500 });
  }
}
