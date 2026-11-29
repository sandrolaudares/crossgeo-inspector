import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Quem está logado. Usado pelo coletor offline para guardar a sessão no aparelho. */
export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ user: null }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return Response.json(
    { user: { id: user.id, name: user.name, email: user.email, company: user.company } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
