import { requireOwner } from "@/lib/auth";
import { MODULES, type Severity } from "@/lib/modules";
import { sanitizeShape } from "@/lib/shapes";
import { addObservation, getFrameFile, getBundle, inspectionIdOfFrame } from "@/lib/store";

const severities = new Set<Severity>(["baixa", "media", "alta"]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const inspectionId = inspectionIdOfFrame(id);
  if (!inspectionId) return Response.json({ error: "Quadro não encontrado." }, { status: 404 });
  const denied = await requireOwner(inspectionId);
  if (denied) return denied;
  const file = getFrameFile(id);
  if (!file) return Response.json({ error: "Quadro não encontrado." }, { status: 404 });
  const bundle = getBundle(file.inspectionId);
  if (!bundle) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as {
    category?: string;
    severity?: string;
    note?: string;
    pinX?: number | null;
    pinY?: number | null;
    shape?: unknown;
    observedAt?: string | null;
  } | null;
  const category = body?.category?.trim() ?? "";
  if (!MODULES[bundle.inspection.module].categories.includes(category)) {
    return Response.json({ error: "Categoria inválida para este módulo." }, { status: 400 });
  }
  if (!body?.severity || !severities.has(body.severity as Severity)) {
    return Response.json({ error: "Informe a severidade." }, { status: 400 });
  }
  const shape = sanitizeShape(body.shape);
  const first = shape?.points[0];
  const pinX = normalizePin(first ? first[0] : body.pinX);
  const pinY = normalizePin(first ? first[1] : body.pinY);
  const observedAt = normalizeWhen(body.observedAt);
  const observationId = addObservation({
    frameId: id,
    category,
    severity: body.severity as Severity,
    note: (body.note ?? "").trim().slice(0, 2000),
    pinX,
    pinY,
    shape,
    observedAt,
  });
  if (!observationId) return Response.json({ error: "Quadro não encontrado." }, { status: 404 });
  return Response.json({ id: observationId });
}

function normalizePin(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.min(1, Math.max(0, value));
}

function normalizeWhen(value: string | null | undefined) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
