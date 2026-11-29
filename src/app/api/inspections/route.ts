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
  } | null;
  const title = body?.title?.trim() ?? "";
  if (!title) return Response.json({ error: "Informe o nome da vistoria." }, { status: 400 });
  if (!body?.module || !isModuleId(body.module)) {
    return Response.json({ error: "Escolha um módulo." }, { status: 400 });
  }
  const id = createInspection({
    title,
    module: body.module,
    client: body.client?.trim() ?? "",
    location: body.location?.trim() ?? "",
    description: body.description?.trim() ?? "",
    userId: gate.user.id,
  });
  return Response.json({ id });
}
