import { requireOwner } from "@/lib/auth";
import { deleteObservation, inspectionIdOfObservation } from "@/lib/store";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const inspectionId = inspectionIdOfObservation(id);
  if (!inspectionId) return Response.json({ error: "Observação não encontrada." }, { status: 404 });
  const denied = await requireOwner(inspectionId);
  if (denied) return denied;
  if (!deleteObservation(id)) return Response.json({ error: "Observação não encontrada." }, { status: 404 });
  return Response.json({ ok: true });
}
