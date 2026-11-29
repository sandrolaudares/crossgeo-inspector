import { requireOwner } from "@/lib/auth";
import { deleteInspection, updateInspection } from "@/lib/store";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const denied = await requireOwner(id);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as {
    title?: string;
    client?: string;
    location?: string;
    description?: string;
  } | null;
  if (!body) return Response.json({ error: "Dados inválidos." }, { status: 400 });
  const ok = updateInspection(id, {
    title: body.title?.trim(),
    client: body.client?.trim(),
    location: body.location?.trim(),
    description: body.description?.trim(),
  });
  if (!ok) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const denied = await requireOwner(id);
  if (denied) return denied;
  if (!deleteInspection(id)) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  return Response.json({ ok: true });
}
