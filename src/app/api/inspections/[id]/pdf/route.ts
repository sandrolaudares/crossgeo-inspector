import fs from "fs";
import { NextRequest } from "next/server";
import sequencesFile from "@/data/sequences.json";
import { canReadInspection } from "@/lib/access";
import { listAnnotations } from "@/lib/annotations";
import { exportBasename } from "@/lib/exporters";
import { MODULES, severityLabel } from "@/lib/modules";
import { safeMediaPath } from "@/lib/paths";
import { buildReportPdf, readPublicFile, type ReportInput, type ReportPoint } from "@/lib/report-pdf";
import { getBundle, getFrameFile } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SEVERITY_COLORS: Record<string, string> = { alta: "#9b2c2c", media: "#b45309", baixa: "#0b5d3b" };
const MAX_POINTS = 250;

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const share = request.nextUrl.searchParams.get("share");
  if (!(await canReadInspection(id, share))) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  const bundle = getBundle(id);
  if (!bundle) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  const input = id === "demo-infra" ? miningReport(bundle, request.nextUrl.searchParams.get("sequence")) : inspectionReport(bundle);
  const pdf = await buildReportPdf(input);
  const base = id === "demo-infra" ? "previa-relatorio-mineracao" : `previa-relatorio-${exportBasename(bundle)}`;
  const inline = request.nextUrl.searchParams.get("download") !== "1";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${base}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

type Bundle = NonNullable<ReturnType<typeof getBundle>>;

function inspectionReport(bundle: Bundle): ReportInput {
  const frames = bundle.frames.slice(0, MAX_POINTS);
  const points: ReportPoint[] = frames.map((frame, index) => {
    const campaign = bundle.campaigns.find((item) => item.id === frame.campaignId);
    return {
      label: String(index + 1),
      lat: frame.lat,
      lng: frame.lng,
      caption: `${campaign?.name ?? "Campanha"} · quadro ${frame.seq}${frame.capturedAt ? ` · ${new Date(frame.capturedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}` : ""}`,
      credit: frame.creditAuthor ? `Foto: ${frame.creditAuthor}${frame.creditLicense ? ` · ${frame.creditLicense}` : ""}` : null,
      loadImage: async () => {
        const file = getFrameFile(frame.id);
        if (!file) return null;
        try {
          return fs.readFileSync(safeMediaPath(file.imagePath));
        } catch {
          return null;
        }
      },
      notes: bundle.observations
        .filter((item) => item.frameId === frame.id)
        .map((item) => ({
          title: item.category,
          text: item.note,
          when: item.observedAt ?? item.createdAt,
          severity: severityLabel(item.severity),
          color: SEVERITY_COLORS[item.severity] ?? "#0b5d3b",
          shape: item.shape,
        })),
    };
  });
  return {
    title: bundle.inspection.title,
    subtitle: MODULES[bundle.inspection.module]?.title ?? "Vistoria",
    meta: [
      ["Cliente", bundle.inspection.client],
      ["Local", bundle.inspection.location],
      ["Campanhas", String(bundle.campaigns.length)],
      ["Fotos", `${bundle.frames.length}${bundle.frames.length > MAX_POINTS ? ` (as ${MAX_POINTS} primeiras no relatório)` : ""}`],
      ["Observações", String(bundle.observations.length)],
    ],
    disclaimer: bundle.inspection.description || null,
    points,
  };
}

function miningReport(bundle: Bundle, sequenceId: string | null): ReportInput {
  const sequences = sequencesFile.sequences;
  const sequence = sequences.find((item) => item.sequence === sequenceId) ?? sequences[0];
  const annotations = listAnnotations({ inspectionId: "demo-infra" }).filter((item) => item.sequenceId === sequence.sequence);
  const points: ReportPoint[] = sequence.samples.map((sample, index) => ({
    label: String(index + 1),
    lat: sample.lonlat[1],
    lng: sample.lonlat[0],
    caption: `${sequence.place} · ${sample.captured_at} · amostra ${index + 1} de ${sequence.samples.length}`,
    credit: `Mapillary · CC BY-SA 4.0 · ${sequence.creator_username}`,
    loadImage: async () => readPublicFile(sample.path),
    notes: annotations
      .filter((item) => item.targets.some((target) => target.id === sample.id))
      .map((item) => ({
        title: item.label,
        text: item.note + (item.targets.length > 1 ? ` (trecho com ${item.targets.length} imagens)` : ""),
        when: item.observedAt ?? item.createdAt,
        severity: severityLabel(item.severity),
        color: item.color,
        shape: item.targets.length === 1 ? (item.targets.find((target) => target.id === sample.id)?.shape ?? null) : null,
      })),
  }));
  return {
    title: bundle.inspection.title,
    subtitle: `Inspeção de infraestrutura — ${sequence.place} (${sequence.company_site})`,
    meta: [
      ["Sequência", sequence.sequence],
      ["Captura", sequence.date_range.join(" a ")],
      ["Autor das imagens", `${sequence.creator_username} (Mapillary, CC BY-SA 4.0)`],
      ["Anotações", String(annotations.length)],
    ],
    disclaimer: "Demonstração com imagens públicas do Mapillary. Não é uma inspeção contratada.",
    points,
  };
}
