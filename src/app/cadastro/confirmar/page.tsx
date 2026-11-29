import Link from "next/link";
import { cookies } from "next/headers";
import { AccountError, consumeToken } from "@/lib/accounts";
import { AccountShell } from "../page";
import { userSessionCookie } from "@/lib/session-cookie";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await live();
  const { token } = await searchParams;
  let message = "Link inválido ou vencido.";
  let ok = false;
  if (token) {
    try {
      const session = consumeToken(token);
      const cookie = userSessionCookie(session);
      const jar = await cookies();
      jar.set(cookie.name, cookie.value, cookie.options);
      ok = true;
      message = "E-mail confirmado. Sua conta está pronta e continua sempre grátis.";
    } catch (error) {
      if (error instanceof AccountError) message = error.message;
    }
  }
  return (
    <AccountShell>
      <div className="max-w-md rounded-xl bg-white p-6 ring-1 ring-border">
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">Sempre grátis</p>
        <h1 className="mt-1 text-2xl font-semibold">{ok ? "Conta confirmada" : "Não foi possível confirmar"}</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{message}</p>
        <Link href={ok ? "/app" : "/cadastro"} className="mt-4 inline-flex text-primary">
          {ok ? "Ir para o painel" : "Voltar ao cadastro"}
        </Link>
      </div>
    </AccountShell>
  );
}
