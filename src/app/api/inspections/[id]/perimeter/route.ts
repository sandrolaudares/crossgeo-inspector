import { requireOwner } from "@/lib/auth";
import { geometryFromPerimeterFile, type GeoFeature } from "@/lib/geo";
import { inspectionExists, setPerimeter } from "@/lib/store";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const denied = await requireOwner(id);
  if (denied) return denied;
  if (!inspectionExists(id)) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { geometry?: GeoFeature | null } | null;
  if (!body || !("geometry" in body)) {
    return Response.json({ error: "Envie o perímetro em GeoJSON." }, { status: 400 });
  }
  if (body.geometry == null) {
    setPerimeter(id, null);
    return Response.json({ ok: true });
  }
  try {
    const normalized = geometryFromPerimeterFile(
      "perimetro.geojson",
      new TextEncoder().encode(JSON.stringify(body.geometry)),
    );
    setPerimeter(id, normalized);
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Perímetro inválido.";
    return Response.json({ error: message }, { status: 400 });
  }
}
