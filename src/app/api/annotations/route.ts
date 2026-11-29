import { createAnnotation } from "@/lib/annotations";
import { requireOwner, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ANNOTATION_PRESETS } from "@/lib/presets";
import { sanitizeShape } from "@/lib/shapes";

export async function POST(request: Request) {
  const body = await request.json();
  const category = String(body.category ?? "");
  if (!ANNOTATION_PRESETS.some((item) => item.id === category)) {
    return Response.json({ error: "Categoria inválida." }, { status: 400 });
  }
  const severity = body.severity === "baixa" || body.severity === "media" || body.severity === "alta" ? body.severity : null;
  const note = String(body.note ?? "").trim();
  const targets = Array.isArray(body.targets) ? body.targets : [];
  if (!severity || !note || !targets.length) {
    return Response.json({ error: "Informe a seleção, a severidade e o texto." }, { status: 400 });
  }
  const inspectionId = body.inspectionId ? String(body.inspectionId) : null;
  if (inspectionId) {
    const row = getDb().prepare("SELECT is_demo AS isDemo FROM inspections WHERE id = ?").get(inspectionId) as
      | { isDemo: number }
      | undefined;
    if (!row) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
    if (row.isDemo !== 1) {
      const denied = await requireOwner(inspectionId);
      if (denied) return denied;
    }
  } else {
    const gate = await requireUser();
    if (gate.error) return gate.error;
  }
  const id = createAnnotation({
    scope: String(body.scope ?? "foto"),
    sequenceId: body.sequenceId ? String(body.sequenceId) : null,
    inspectionId,
    category,
    severity,
    note,
    assignee: String(body.assignee ?? ""),
    dueOn: body.dueOn ? String(body.dueOn) : null,
    observedAt: normalizeWhen(body.observedAt),
    targets: targets.slice(0, 80).map((target: { id?: string; lat?: number; lng?: number; shape?: unknown }) => ({
      id: String(target.id ?? ""),
      lat: typeof target.lat === "number" ? target.lat : null,
      lng: typeof target.lng === "number" ? target.lng : null,
      shape: sanitizeShape(target.shape),
    })),
  });
  return Response.json({ id });
}

function normalizeWhen(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
