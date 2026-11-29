import { requireOwner } from "@/lib/auth";
import { ensureShare, inspectionExists } from "@/lib/store";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const denied = await requireOwner(id);
  if (denied) return denied;
  if (!inspectionExists(id)) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  return Response.json({ token: ensureShare(id) });
}
