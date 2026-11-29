import { notifyInspectionCreated, publicOrigin } from "@/lib/alerts";
import { requireUser } from "@/lib/auth";
import { isModuleId } from "@/lib/modules";
import { createInspection } from "@/lib/store";

export async function POST(request: Request) {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  const body = (await request.json().catch(() => null)) as {
    title?: string;
    module?: string;
    client?: string;
    location?: string;
    description?: string;
    lat?: number | null;
    lng?: number | null;
  } | null;
  const title = body?.title?.trim() ?? "";
  if (!title) return Response.json({ error: "Informe o nome da vistoria." }, { status: 400 });
  if (!body?.module || !isModuleId(body.module)) {
    return Response.json({ error: "Escolha um módulo." }, { status: 400 });
  }
  const lat = typeof body.lat === "number" && Math.abs(body.lat) <= 90 ? body.lat : null;
  const lng = typeof body.lng === "number" && Math.abs(body.lng) <= 180 ? body.lng : null;
  const location = body.location?.trim() ?? "";
  const id = createInspection({
    title,
    module: body.module,
    client: body.client?.trim() ?? "",
    location,
    description: body.description?.trim() ?? "",
    userId: gate.user.id,
    lat,
    lng,
  });
  // Alerta para os contatos configurados. Não atrasa a resposta ao celular do operador.
  const user = gate.user;
  void notifyInspectionCreated({
    ownerId: user.id,
    inspectionId: id,
    title,
    operator: user.name,
    operatorEmail: user.email,
    when: new Date(),
    location,
    lat,
    lng,
    link: `${publicOrigin(request)}/app/inspecao/${id}`,
  }).catch((error) => console.error("Falha ao enviar alertas", error));
  return Response.json({ id });
}
