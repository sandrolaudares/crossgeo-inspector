import fs from "fs";
import path from "path";
import { requireOwner } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { MODULES, type Severity } from "@/lib/modules";
import { findCampaignByClient, freeDiskBytes, maxVideoBytes, newId, reserveBytes, userQuotaBytes, userVideoBytes, videoExtension } from "@/lib/offline";
import { safeMediaPath, writeMedia } from "@/lib/paths";
import { sanitizeShape } from "@/lib/shapes";
import { getBundle } from "@/lib/store";

export const dynamic = "force-dynamic";

type FrameItem = {
  lat: number;
  lng: number;
  altitude?: number | null;
  heading?: number | null;
  capturedAt?: string | null;
  distanceM?: number;
  videoT?: number | null;
  source?: string;
};

type NoteItem = {
  frameIndex: number;
  category: string;
  severity: string;
  note: string;
  shape?: unknown;
  observedAt?: string | null;
};

const severities = new Set(["baixa", "media", "alta"]);

/**
 * Recebe a gravação feita offline: trilha com tempo, fotos/quadros das anotações e as anotações.
 * O vídeo vem depois, em partes, por /api/offline/video/<campanha>.
 * Idempotente pelo clientId da gravação.
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Envio inválido." }, { status: 400 });
  }
  const inspectionId = String(form.get("inspectionId") ?? "");
  const denied = await requireOwner(inspectionId);
  if (denied) return denied;
  const bundle = getBundle(inspectionId);
  if (!bundle) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });

  const clientId = String(form.get("clientId") ?? "").trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(clientId)) return Response.json({ error: "Identificador inválido." }, { status: 400 });
  const existing = findCampaignByClient(inspectionId, clientId);
  if (existing) return Response.json({ campaignId: existing, created: false });

  const name = String(form.get("name") ?? "").trim().slice(0, 120) || "Gravação no celular";
  const startedRaw = String(form.get("startedAt") ?? "");
  const startedAt = Number.isFinite(Date.parse(startedRaw)) ? new Date(startedRaw).toISOString() : new Date().toISOString();
  const notesText = String(form.get("notes") ?? "").slice(0, 2000);
  const durationS = Number(form.get("durationS"));
  const videoSize = Number(form.get("videoSize") ?? 0);
  const videoMimeRaw = String(form.get("videoMime") ?? "").slice(0, 80);

  let track: [number, number, number][] = [];
  try {
    const raw = JSON.parse(String(form.get("track") ?? "[]")) as unknown;
    if (Array.isArray(raw)) {
      track = raw
        .filter((item): item is number[] => Array.isArray(item) && item.length >= 3 && item.every((v) => Number.isFinite(v)))
        .filter(([lng, lat]) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180)
        .slice(0, 50_000)
        .map(([lng, lat, t]) => [Number(lng.toFixed(7)), Number(lat.toFixed(7)), Number(t.toFixed(2))]);
    }
  } catch {
    return Response.json({ error: "Trilha inválida." }, { status: 400 });
  }

  let frames: FrameItem[];
  let notes: NoteItem[];
  try {
    frames = JSON.parse(String(form.get("frames") ?? "[]")) as FrameItem[];
    notes = JSON.parse(String(form.get("observations") ?? "[]")) as NoteItem[];
  } catch {
    return Response.json({ error: "Lista de quadros ou anotações inválida." }, { status: 400 });
  }
  if (!Array.isArray(frames) || !Array.isArray(notes)) return Response.json({ error: "Envio inválido." }, { status: 400 });
  if (frames.length > 600) return Response.json({ error: "Limite de 600 fotos por gravação." }, { status: 400 });
  const files = form.getAll("files").filter((item): item is File => item instanceof File);
  if (files.length !== frames.length) {
    return Response.json({ error: "A quantidade de fotos não confere." }, { status: 400 });
  }

  const hasVideo = Number.isFinite(videoSize) && videoSize > 0;
  if (hasVideo) {
    if (videoSize > maxVideoBytes()) {
      return Response.json(
        { error: `O vídeo passa do limite de ${Math.round(maxVideoBytes() / 1048576)} MB por gravação.` },
        { status: 413 },
      );
    }
    const owner = getDb().prepare("SELECT user_id FROM inspections WHERE id = ?").get(inspectionId) as { user_id: string | null } | undefined;
    if (owner?.user_id && userVideoBytes(owner.user_id) + videoSize > userQuotaBytes()) {
      return Response.json(
        { error: `Sua conta atingiu o limite de ${Math.round(userQuotaBytes() / 1048576)} MB de vídeo no servidor. Apague vistorias antigas ou fale com o suporte.` },
        { status: 413 },
      );
    }
    if (freeDiskBytes() < videoSize + reserveBytes()) {
      return Response.json({ error: "Servidor sem espaço para este vídeo. Avise o administrador." }, { status: 507 });
    }
  }

  const campaignId = newId("cmp");
  const written: string[] = [];
  try {
    const categories = MODULES[bundle.inspection.module].categories;
    const prepared = [] as { id: string; imagePath: string; item: FrameItem }[];
    for (let index = 0; index < frames.length; index++) {
      const item = frames[index];
      const lat = Number(item.lat);
      const lng = Number(item.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        throw new Error(`Coordenada inválida na foto ${index + 1}.`);
      }
      const file = files[index];
      if (file.size > 8_000_000) throw new Error(`A foto ${index + 1} passa de 8 MB.`);
      const id = newId("frm");
      const ext = file.type.includes("png") ? "png" : file.type.includes("webp") ? "webp" : "jpg";
      const imagePath = writeMedia(inspectionId, id, ext, Buffer.from(await file.arrayBuffer()));
      written.push(imagePath);
      prepared.push({ id, imagePath, item: { ...item, lat, lng } });
    }
    const videoPath = hasVideo
      ? path.posix.join("media", inspectionId, `${campaignId}.${videoExtension(videoMimeRaw)}`)
      : null;
    const now = new Date().toISOString();
    const db = getDb();
    const lineString = track.length >= 2 ? JSON.stringify({ type: "LineString", coordinates: track.map(([lng, lat]) => [lng, lat]) }) : null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO campaigns (id, inspection_id, name, captured_at, notes, track_json, created_at, client_id,
           video_path, video_mime, video_size, video_status, video_started_at, video_duration_s, video_track_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        campaignId, inspectionId, name, startedAt, notesText, lineString, now, clientId,
        videoPath, hasVideo ? videoMimeRaw || "video/webm" : null, hasVideo ? Math.round(videoSize) : null,
        hasVideo ? "recebendo" : null, startedAt, Number.isFinite(durationS) ? durationS : null,
        track.length ? JSON.stringify(track) : null,
      );
      const insertFrame = db.prepare(
        `INSERT INTO frames (id, campaign_id, seq, lat, lng, altitude, captured_at, heading, distance_m, source, image_path, video_t)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      prepared.forEach((row, index) => {
        const when = row.item.capturedAt && Number.isFinite(Date.parse(row.item.capturedAt)) ? new Date(row.item.capturedAt).toISOString() : null;
        insertFrame.run(
          row.id, campaignId, index + 1, row.item.lat, row.item.lng,
          num(row.item.altitude), when, num(row.item.heading), num(row.item.distanceM) ?? 0,
          "video", row.imagePath, num(row.item.videoT),
        );
      });
      const insertObs = db.prepare(
        `INSERT INTO observations (id, frame_id, category, severity, note, pin_x, pin_y, shape_json, observed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const note of notes.slice(0, 1000)) {
        const frame = prepared[Number(note.frameIndex)];
        if (!frame) continue;
        const category = categories.includes(note.category) ? note.category : "Outro";
        const severity = severities.has(note.severity) ? (note.severity as Severity) : "media";
        const shape = sanitizeShape(note.shape);
        const first = shape?.points[0];
        const observed = note.observedAt && Number.isFinite(Date.parse(note.observedAt)) ? new Date(note.observedAt).toISOString() : now;
        insertObs.run(
          newId("obs"), frame.id, category, severity, String(note.note ?? "").trim().slice(0, 2000),
          first ? first[0] : null, first ? first[1] : null, shape ? JSON.stringify(shape) : null, observed, now,
        );
      }
      db.prepare("UPDATE inspections SET updated_at = ? WHERE id = ?").run(now, inspectionId);
    });
    tx();
    return Response.json({ campaignId, created: true });
  } catch (error) {
    for (const rel of written) fs.rmSync(safeMediaPath(rel), { force: true });
    const message = error instanceof Error ? error.message : "Falha ao salvar a gravação.";
    return Response.json({ error: message }, { status: 400 });
  }
}

function num(value: unknown) {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}
