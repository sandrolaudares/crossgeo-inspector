import fs from "fs";
import { randomBytes } from "crypto";
import { requireOwner } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { safeMediaPath, writeMedia } from "@/lib/paths";
import { inspectionExists } from "@/lib/store";

export const dynamic = "force-dynamic";

type ManifestItem = {
  lat: number;
  lng: number;
  altitude: number | null;
  capturedAt: string | null;
  heading: number | null;
  distanceM: number;
  seq: number;
  source: string;
};

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const denied = await requireOwner(id);
  if (denied) return denied;
  if (!inspectionExists(id)) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Envio inválido." }, { status: 400 });
  }

  const name = String(form.get("name") ?? "").trim();
  if (!name) return Response.json({ error: "Informe o nome da campanha." }, { status: 400 });
  const capturedAtRaw = String(form.get("capturedAt") ?? "");
  const capturedAt = Number.isFinite(Date.parse(capturedAtRaw)) ? new Date(capturedAtRaw).toISOString() : new Date().toISOString();
  const notes = String(form.get("notes") ?? "").slice(0, 2000);
  const trackRaw = String(form.get("track") ?? "");
  let trackJson: string | null = null;
  if (trackRaw) {
    try {
      const parsed = JSON.parse(trackRaw) as { type?: string; coordinates?: unknown };
      if (parsed.type !== "LineString" || !Array.isArray(parsed.coordinates)) {
        return Response.json({ error: "A trilha precisa ser uma LineString GeoJSON." }, { status: 400 });
      }
      trackJson = JSON.stringify(parsed);
    } catch {
      return Response.json({ error: "Trilha inválida." }, { status: 400 });
    }
  }

  let manifest: ManifestItem[];
  try {
    manifest = JSON.parse(String(form.get("manifest") ?? "[]")) as ManifestItem[];
  } catch {
    return Response.json({ error: "Manifesto de quadros inválido." }, { status: 400 });
  }
  if (!Array.isArray(manifest) || manifest.length === 0) {
    return Response.json({ error: "Nenhum quadro para salvar." }, { status: 400 });
  }
  if (manifest.length > 400) {
    return Response.json({ error: "Limite de 400 quadros por campanha." }, { status: 400 });
  }
  const files = form.getAll("files").filter((item): item is File => item instanceof File);
  if (files.length !== manifest.length) {
    return Response.json({ error: "A quantidade de arquivos não confere com os quadros." }, { status: 400 });
  }

  const written: string[] = [];
  try {
    const prepared: {
      frameId: string;
      imagePath: string;
      item: ManifestItem;
      lat: number;
      lng: number;
    }[] = [];
    for (let index = 0; index < manifest.length; index++) {
      const item = manifest[index];
      const lat = Number(item.lat);
      const lng = Number(item.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new Error(`Coordenada inválida no quadro ${index + 1}.`);
      }
      const file = files[index];
      if (file.size > 8_000_000) throw new Error(`O quadro ${index + 1} passa de 8 MB.`);
      const bytes = Buffer.from(await file.arrayBuffer());
      const ext = extensionOf(file);
      const frameId = `frm_${randomBytes(5).toString("hex")}`;
      const imagePath = writeMedia(id, frameId, ext, bytes);
      written.push(imagePath);
      prepared.push({ frameId, imagePath, item, lat, lng });
    }

    const campaignId = `cmp_${randomBytes(5).toString("hex")}`;
    const now = new Date().toISOString();
    const db = getDb();
    const insertCampaign = db.prepare(
      `INSERT INTO campaigns (id, inspection_id, name, captured_at, notes, track_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertFrame = db.prepare(
      `INSERT INTO frames
        (id, campaign_id, seq, lat, lng, altitude, captured_at, heading, distance_m, source, image_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const tx = db.transaction(() => {
      insertCampaign.run(campaignId, id, name, capturedAt, notes, trackJson, now);
      prepared.forEach((row, index) => {
        const altitude = numberOrNull(row.item.altitude);
        const heading = numberOrNull(row.item.heading);
        const distance = numberOrNull(row.item.distanceM) ?? 0;
        const when = row.item.capturedAt && Number.isFinite(Date.parse(row.item.capturedAt))
          ? new Date(row.item.capturedAt).toISOString()
          : null;
        insertFrame.run(
          row.frameId,
          campaignId,
          Number.isFinite(row.item.seq) ? row.item.seq : index + 1,
          row.lat,
          row.lng,
          altitude,
          when,
          heading,
          distance,
          ["video", "foto", "captura"].includes(row.item.source) ? row.item.source : "foto",
          row.imagePath,
        );
      });
      db.prepare("UPDATE inspections SET updated_at = ? WHERE id = ?").run(now, id);
    });
    tx();
    return Response.json({ campaignId });
  } catch (error) {
    for (const rel of written) {
      fs.rmSync(safeMediaPath(rel), { force: true });
    }
    const message = error instanceof Error ? error.message : "Falha ao salvar a campanha.";
    return Response.json({ error: message }, { status: 400 });
  }
}

function extensionOf(file: File) {
  const type = file.type.toLowerCase();
  if (type.includes("png")) return "png";
  if (type.includes("webp")) return "webp";
  if (type.includes("svg")) return "svg";
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "png";
  if (name.endsWith(".webp")) return "webp";
  return "jpg";
}

function numberOrNull(value: unknown) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}
