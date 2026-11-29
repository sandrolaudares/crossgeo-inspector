import { canManageAlerts, notifyInspectionCreated, publicOrigin, testsLeft } from "@/lib/alerts";
import { requireUser } from "@/lib/auth";

/** Envia um alerta de teste para os contatos da conta logada (no máximo 3 por hora). */
export async function POST(request: Request) {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  if (!canManageAlerts(gate.user)) return Response.json({ error: "Sem permissão para enviar testes." }, { status: 403 });
  if (testsLeft(gate.user.id) <= 0) return Response.json({ error: "Limite de 3 testes por hora. Tente mais tarde." }, { status: 429 });
  const origin = publicOrigin(request);
  const result = await notifyInspectionCreated({
    ownerId: gate.user.id,
    inspectionId: null,
    title: "Vistoria de teste",
    operator: gate.user.name,
    operatorEmail: gate.user.email,
    when: new Date(),
    location: "Teste da configuração de alertas",
    link: `${origin}/app`,
    test: true,
  });
  return Response.json(result);
}
