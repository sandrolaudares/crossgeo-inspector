import { NextRequest } from "next/server";
import { canReadInspection } from "@/lib/access";
import { exportBasename, toCsv, toGeoJSON, toKml } from "@/lib/exporters";
import { getBundle } from "@/lib/store";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const share = request.nextUrl.searchParams.get("share");
  if (!(await canReadInspection(id, share))) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  const bundle = getBundle(id);
  if (!bundle) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  const format = request.nextUrl.searchParams.get("format") ?? "geojson";
  const base = exportBasename(bundle);
  if (format === "kml") {
    return new Response(toKml(bundle), {
      headers: {
        "Content-Type": "application/vnd.google-earth.kml+xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.kml"`,
      },
    });
  }
  if (format === "csv") {
    return new Response(toCsv(bundle), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
      },
    });
  }
  if (format !== "geojson") {
    return Response.json({ error: "Formato não suportado." }, { status: 400 });
  }
  return new Response(JSON.stringify(toGeoJSON(bundle)), {
    headers: {
      "Content-Type": "application/geo+json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${base}.geojson"`,
    },
  });
}
