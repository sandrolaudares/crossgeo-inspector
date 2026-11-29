import { addContact, canManageAlerts, listContacts, normalizeContact, removeContact, whatsAppAllowedFor } from "@/lib/alerts";
import { requireUser } from "@/lib/auth";

/** Contatos de alerta da conta logada. Cada conta só vê e altera os próprios contatos. */
export async function GET() {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  return Response.json({ contacts: listContacts(gate.user.id) });
}

export async function POST(request: Request) {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  if (!canManageAlerts(gate.user)) return Response.json({ error: "Sem permissão para alterar os alertas." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { kind?: string; value?: string; label?: string } | null;
  const kind = body?.kind === "whatsapp" ? "whatsapp" : body?.kind === "email" ? "email" : null;
  if (!kind) return Response.json({ error: "Informe um e-mail ou WhatsApp." }, { status: 400 });
  if (kind === "whatsapp" && !whatsAppAllowedFor(gate.user)) {
    return Response.json({ error: "O envio por WhatsApp ainda não está liberado para esta conta." }, { status: 403 });
  }
  const normalized = normalizeContact(kind, String(body?.value ?? ""));
  if (!normalized.ok) return Response.json({ error: normalized.error }, { status: 400 });
  const result = addContact({ ownerId: gate.user.id, kind, value: normalized.value, label: String(body?.label ?? "").trim() });
  if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
  return Response.json({ contacts: listContacts(gate.user.id) });
}

export async function DELETE(request: Request) {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  removeContact(gate.user.id, id);
  return Response.json({ contacts: listContacts(gate.user.id) });
}
