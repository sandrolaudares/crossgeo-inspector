import { notifyInspectionCreated, publicOrigin } from "@/lib/alerts";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isModuleId } from "@/lib/modules";
import { findInspectionByClient } from "@/lib/offline";
import { createInspection, listInspections } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Vistorias da conta, para o coletor offline guardar e permitir gravar numa vistoria existente. */
export async function GET() {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  const items = listInspections(gate.user.id)
    .filter((item) => !item.isDemo)
    .slice(0, 100)
    .map((item) => ({ id: item.id, title: item.title, module: item.module, location: item.location, updatedAt: item.updatedAt }));
  return Response.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Cria a vistoria feita offline no celular. Idempotente: o mesmo clientId devolve a mesma vistoria,
 * então reenviar depois de uma queda de conexão não duplica nada.
 */
export async function POST(request: Request) {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  const body = (await request.json().catch(() => null)) as {
    clientId?: string;
    title?: string;
    module?: string;
    client?: string;
    location?: string;
    description?: string;
    lat?: number | null;
    lng?: number | null;
    createdAt?: string;
  } | null;
  const clientId = String(body?.clientId ?? "").trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(clientId)) return Response.json({ error: "Identificador inválido." }, { status: 400 });
  const existing = findInspectionByClient(gate.user.id, clientId);
  if (existing) return Response.json({ id: existing, created: false });
  const title = body?.title?.trim().slice(0, 200) ?? "";
  if (!title) return Response.json({ error: "Informe o nome da vistoria." }, { status: 400 });
  if (!body?.module || !isModuleId(body.module)) return Response.json({ error: "Escolha um módulo." }, { status: 400 });
  const lat = typeof body.lat === "number" && Math.abs(body.lat) <= 90 ? body.lat : null;
  const lng = typeof body.lng === "number" && Math.abs(body.lng) <= 180 ? body.lng : null;
  const location = body.location?.trim().slice(0, 200) ?? "";
  const id = createInspection({
    title,
    module: body.module,
    client: body.client?.trim().slice(0, 200) ?? "",
    location,
    description: body.description?.trim().slice(0, 4000) ?? "",
    userId: gate.user.id,
    lat,
    lng,
  });
  const created = Date.parse(body.createdAt ?? "");
  const when = Number.isFinite(created) && created <= Date.now() + 5 * 60_000 ? new Date(created) : new Date();
  getDb()
    .prepare("UPDATE inspections SET client_id = ?, created_at = ? WHERE id = ?")
    .run(clientId, when.toISOString(), id);
  const user = gate.user;
  void notifyInspectionCreated({
    ownerId: user.id,
    inspectionId: id,
    title,
    operator: user.name,
    operatorEmail: user.email,
    when,
    location: location ? `${location} (coletor offline)` : "coletor offline",
    lat,
    lng,
    link: `${publicOrigin(request)}/app/inspecao/${id}`,
  }).catch((error) => console.error("Falha ao enviar alertas", error));
  return Response.json({ id, created: true });
}
