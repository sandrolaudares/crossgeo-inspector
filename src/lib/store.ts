import "server-only";
import { legacyToShape, parseShape, type Shape } from "./shapes";
import { randomBytes } from "crypto";
import type { GeoFeature } from "./geo";
import { featureBounds, pointInFeature } from "./geo";
import { CAMPAIGN_COLORS, type ModuleId, type Severity } from "./modules";
import { getDb } from "./db";
import { removeInspectionMedia } from "./paths";

export type CampaignVideo = {
  status: "recebendo" | "processando" | "pronto";
  mime: string;
  size: number;
  startedAt: string | null;
  durationS: number | null;
  /** Trilha com tempo: [lng, lat, segundo do vídeo]. */
  track: [number, number, number][];
};

export type LineString = { type: "LineString"; coordinates: [number, number][] };

export type Bundle = {
  inspection: {
    id: string;
    title: string;
    module: ModuleId;
    client: string;
    location: string;
    description: string;
    perimeter: GeoFeature | null;
    isDemo: boolean;
    createdAt: string;
    updatedAt: string;
  };
  campaigns: {
    id: string;
    name: string;
    capturedAt: string;
    notes: string;
    track: LineString | null;
    color: string;
    /** Sequência pública do Mapillary de onde vieram os quadros, quando houver. */
    mapillarySequenceId: string | null;
    /** Vídeo gravado no celular pelo coletor offline (null quando não há). */
    video: CampaignVideo | null;
  }[];
  frames: {
    id: string;
    campaignId: string;
    seq: number;
    lat: number;
    lng: number;
    altitude: number | null;
    capturedAt: string | null;
    heading: number | null;
    distanceM: number;
    source: string;
    inside: boolean | null;
    creditAuthor: string | null;
    creditLicense: string | null;
    creditUrl: string | null;
    /** Imagem do Mapillary que originou o quadro: abre o visor tipo Street View. */
    mapillaryImageId: string | null;
    /** Segundo do vídeo da campanha em que o quadro foi capturado. */
    videoT: number | null;
  }[];
  pendencias: {
    id: string;
    frameId: string | null;
    stage: string;
    title: string;
    severity: Severity;
    status: "aberta" | "em_andamento" | "concluida";
    note: string;
    createdAt: string;
  }[];
  observations: {
    id: string;
    frameId: string;
    category: string;
    severity: Severity;
    note: string;
    pinX: number | null;
    pinY: number | null;
    shape: Shape | null;
    observedAt: string | null;
    createdAt: string;
  }[];
  shareToken: string | null;
};

type InspectionSql = {
  id: string;
  title: string;
  module: ModuleId;
  client: string;
  location: string;
  description: string;
  perimeter_json: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
};

export type DashboardItem = {
  id: string;
  title: string;
  module: ModuleId;
  client: string;
  location: string;
  isDemo: boolean;
  updatedAt: string;
  campaigns: number;
  frames: number;
  observations: number;
};

function parseJson<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export function listInspections(userId: string | null): DashboardItem[] {
  const where = userId ? "WHERE i.is_demo = 1 OR i.user_id = ?" : "WHERE i.is_demo = 1";
  const rows = getDb()
    .prepare(
      `SELECT i.*,
        (SELECT COUNT(*) FROM campaigns c WHERE c.inspection_id = i.id) AS campaign_count,
        (SELECT COUNT(*) FROM frames f JOIN campaigns c ON c.id = f.campaign_id WHERE c.inspection_id = i.id) AS frame_count,
        (SELECT COUNT(*) FROM observations o
           JOIN frames f ON f.id = o.frame_id
           JOIN campaigns c ON c.id = f.campaign_id
          WHERE c.inspection_id = i.id) AS observation_count
       FROM inspections i
       ${where}
       ORDER BY i.is_demo ASC, i.updated_at DESC`,
    )
    .all(...(userId ? [userId] : [])) as (InspectionSql & {
    campaign_count: number;
    frame_count: number;
    observation_count: number;
  })[];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    module: row.module,
    client: row.client,
    location: row.location,
    isDemo: row.is_demo === 1,
    updatedAt: row.updated_at,
    campaigns: row.campaign_count,
    frames: row.frame_count,
    observations: row.observation_count,
  }));
}

export function getBundle(id: string): Bundle | null {
  const db = getDb();
  const inspection = db.prepare("SELECT * FROM inspections WHERE id = ?").get(id) as InspectionSql | undefined;
  if (!inspection) return null;
  return bundleFrom(inspection);
}

export function getBundleByShare(token: string): (Bundle & { token: string }) | null {
  const db = getDb();
  const share = db.prepare("SELECT token, inspection_id FROM shares WHERE token = ?").get(token) as
    | { token: string; inspection_id: string }
    | undefined;
  if (!share) return null;
  const bundle = getBundle(share.inspection_id);
  if (!bundle) return null;
  return { ...bundle, token: share.token };
}

function bundleFrom(inspection: InspectionSql): Bundle {
  const db = getDb();
  const perimeter = parseJson<GeoFeature>(inspection.perimeter_json);
  const campaigns = (
    db.prepare(
      "SELECT * FROM campaigns WHERE inspection_id = ? ORDER BY captured_at ASC, created_at ASC",
    ).all(inspection.id) as {
      id: string;
      name: string;
      captured_at: string;
      notes: string;
      track_json: string | null;
      mapillary_sequence_id: string | null;
      video_path: string | null;
      video_mime: string | null;
      video_size: number | null;
      video_status: string | null;
      video_started_at: string | null;
      video_duration_s: number | null;
      video_track_json: string | null;
    }[]
  ).map((row, index) => ({
    id: row.id,
    name: row.name,
    capturedAt: row.captured_at,
    notes: row.notes,
    track: parseJson<LineString>(row.track_json),
    color: CAMPAIGN_COLORS[index % CAMPAIGN_COLORS.length],
    mapillarySequenceId: row.mapillary_sequence_id ?? null,
    video: row.video_status
      ? {
          status: (row.video_status as CampaignVideo["status"]) ?? "recebendo",
          mime: row.video_mime ?? "video/mp4",
          size: row.video_size ?? 0,
          startedAt: row.video_started_at,
          durationS: row.video_duration_s,
          track: parseJson<[number, number, number][]>(row.video_track_json) ?? [],
        }
      : null,
  }));
  const frames = (
    db.prepare(
      `SELECT f.* FROM frames f
       JOIN campaigns c ON c.id = f.campaign_id
       WHERE c.inspection_id = ?
       ORDER BY c.captured_at ASC, f.seq ASC`,
    ).all(inspection.id) as {
      id: string;
      campaign_id: string;
      seq: number;
      lat: number;
      lng: number;
      altitude: number | null;
      captured_at: string | null;
      heading: number | null;
      distance_m: number;
      source: string;
      credit_author: string | null;
      credit_license: string | null;
      credit_url: string | null;
      mapillary_image_id: string | null;
      video_t: number | null;
    }[]
  ).map((row) => ({
    id: row.id,
    campaignId: row.campaign_id,
    seq: row.seq,
    lat: row.lat,
    lng: row.lng,
    altitude: row.altitude,
    capturedAt: row.captured_at,
    heading: row.heading,
    distanceM: row.distance_m,
    source: row.source,
    inside: pointInFeature(row.lat, row.lng, perimeter),
    creditAuthor: row.credit_author,
    creditLicense: row.credit_license,
    creditUrl: row.credit_url,
    mapillaryImageId: row.mapillary_image_id || mapillaryIdFromUrl(row.credit_url),
    videoT: row.video_t ?? null,
  }));
  const observations = (
    db.prepare(
      `SELECT o.* FROM observations o
       JOIN frames f ON f.id = o.frame_id
       JOIN campaigns c ON c.id = f.campaign_id
       WHERE c.inspection_id = ?
       ORDER BY o.created_at ASC`,
    ).all(inspection.id) as {
      id: string;
      frame_id: string;
      category: string;
      severity: Severity;
      note: string;
      pin_x: number | null;
      pin_y: number | null;
      shape_json: string | null;
      observed_at: string | null;
      created_at: string;
    }[]
  ).map((row) => ({
    id: row.id,
    frameId: row.frame_id,
    category: row.category,
    severity: row.severity,
    note: row.note,
    pinX: row.pin_x,
    pinY: row.pin_y,
    shape:
      parseShape(row.shape_json) ??
      (row.pin_x != null && row.pin_y != null ? legacyToShape(null, { x: row.pin_x, y: row.pin_y }) : null),
    observedAt: row.observed_at,
    createdAt: row.created_at,
  }));
  const share = db
    .prepare("SELECT token FROM shares WHERE inspection_id = ? ORDER BY created_at ASC LIMIT 1")
    .get(inspection.id) as { token: string } | undefined;
  const pendencias = (
    db.prepare("SELECT * FROM pendencias WHERE inspection_id = ? ORDER BY created_at ASC").all(inspection.id) as {
      id: string;
      frame_id: string | null;
      stage: string;
      title: string;
      severity: Severity;
      status: "aberta" | "em_andamento" | "concluida";
      note: string;
      created_at: string;
    }[]
  ).map((row) => ({
    id: row.id,
    frameId: row.frame_id,
    stage: row.stage,
    title: row.title,
    severity: row.severity,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
  }));
  return {
    inspection: {
      id: inspection.id,
      title: inspection.title,
      module: inspection.module,
      client: inspection.client,
      location: inspection.location,
      description: inspection.description,
      perimeter,
      isDemo: inspection.is_demo === 1,
      createdAt: inspection.created_at,
      updatedAt: inspection.updated_at,
    },
    campaigns,
    frames,
    observations,
    pendencias,
    shareToken: share?.token ?? null,
  };
}

export function createInspection(input: {
  title: string;
  module: ModuleId;
  client: string;
  location: string;
  description: string;
  userId: string;
  lat?: number | null;
  lng?: number | null;
}) {
  const id = `insp_${randomBytes(5).toString("hex")}`;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO inspections
        (id, title, module, client, location, description, perimeter_json, is_demo, created_at, updated_at, user_id, created_lat, created_lng)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.title,
      input.module,
      input.client,
      input.location,
      input.description,
      now,
      now,
      input.userId,
      input.lat ?? null,
      input.lng ?? null,
    );
  return id;
}

export function updateInspection(
  id: string,
  patch: Partial<{ title: string; client: string; location: string; description: string }>,
) {
  const current = getBundle(id);
  if (!current) return false;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE inspections
       SET title = ?, client = ?, location = ?, description = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      patch.title ?? current.inspection.title,
      patch.client ?? current.inspection.client,
      patch.location ?? current.inspection.location,
      patch.description ?? current.inspection.description,
      now,
      id,
    );
  return true;
}

export function deleteInspection(id: string) {
  const db = getDb();
  const exists = db.prepare("SELECT id FROM inspections WHERE id = ?").get(id);
  if (!exists) return false;
  db.prepare("DELETE FROM inspections WHERE id = ?").run(id);
  removeInspectionMedia(id);
  return true;
}

export function setPerimeter(id: string, perimeter: GeoFeature | null) {
  const now = new Date().toISOString();
  const result = getDb()
    .prepare("UPDATE inspections SET perimeter_json = ?, updated_at = ? WHERE id = ?")
    .run(perimeter ? JSON.stringify(perimeter) : null, now, id);
  return result.changes > 0;
}

export function inspectionExists(id: string) {
  return Boolean(getDb().prepare("SELECT id FROM inspections WHERE id = ?").get(id));
}

export function inspectionIdOfFrame(frameId: string) {
  const row = getDb()
    .prepare(
      `SELECT c.inspection_id AS inspectionId
       FROM frames f JOIN campaigns c ON c.id = f.campaign_id
       WHERE f.id = ?`,
    )
    .get(frameId) as { inspectionId: string } | undefined;
  return row?.inspectionId ?? null;
}

export function inspectionIdOfObservation(observationId: string) {
  const row = getDb()
    .prepare(
      `SELECT c.inspection_id AS inspectionId
       FROM observations o
       JOIN frames f ON f.id = o.frame_id
       JOIN campaigns c ON c.id = f.campaign_id
       WHERE o.id = ?`,
    )
    .get(observationId) as { inspectionId: string } | undefined;
  return row?.inspectionId ?? null;
}

export function createCampaign(input: {
  inspectionId: string;
  name: string;
  capturedAt: string;
  notes: string;
  trackJson: string | null;
}) {
  const id = `cmp_${randomBytes(5).toString("hex")}`;
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(
    `INSERT INTO campaigns (id, inspection_id, name, captured_at, notes, track_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, input.inspectionId, input.name, input.capturedAt, input.notes, input.trackJson, now);
  db.prepare("UPDATE inspections SET updated_at = ? WHERE id = ?").run(now, input.inspectionId);
  return id;
}

export function deleteCampaign(id: string) {
  const db = getDb();
  const row = db.prepare("SELECT inspection_id FROM campaigns WHERE id = ?").get(id) as
    | { inspection_id: string }
    | undefined;
  if (!row) return null;
  const frames = db.prepare("SELECT image_path FROM frames WHERE campaign_id = ?").all(id) as {
    image_path: string;
  }[];
  db.prepare("DELETE FROM campaigns WHERE id = ?").run(id);
  db.prepare("UPDATE inspections SET updated_at = ? WHERE id = ?").run(new Date().toISOString(), row.inspection_id);
  return { inspectionId: row.inspection_id, images: frames.map((frame) => frame.image_path) };
}

export function insertFrame(input: {
  id: string;
  campaignId: string;
  seq: number;
  lat: number;
  lng: number;
  altitude: number | null;
  capturedAt: string | null;
  heading: number | null;
  distanceM: number;
  source: string;
  imagePath: string;
}) {
  getDb()
    .prepare(
      `INSERT INTO frames
        (id, campaign_id, seq, lat, lng, altitude, captured_at, heading, distance_m, source, image_path)
       VALUES (@id, @campaignId, @seq, @lat, @lng, @altitude, @capturedAt, @heading, @distanceM, @source, @imagePath)`,
    )
    .run(input);
}

export function getFrameFile(id: string) {
  const row = getDb()
    .prepare(
      `SELECT f.image_path AS imagePath, c.inspection_id AS inspectionId
       FROM frames f JOIN campaigns c ON c.id = f.campaign_id
       WHERE f.id = ?`,
    )
    .get(id) as { imagePath: string; inspectionId: string } | undefined;
  return row ?? null;
}

export function shareMatches(token: string, inspectionId: string) {
  const row = getDb().prepare("SELECT inspection_id FROM shares WHERE token = ?").get(token) as
    | { inspection_id: string }
    | undefined;
  return row?.inspection_id === inspectionId;
}

export function addObservation(input: {
  frameId: string;
  category: string;
  severity: Severity;
  note: string;
  pinX: number | null;
  pinY: number | null;
  shape?: Shape | null;
  observedAt?: string | null;
}) {
  const db = getDb();
  const owner = db
    .prepare(
      `SELECT c.inspection_id AS inspectionId
       FROM frames f JOIN campaigns c ON c.id = f.campaign_id
       WHERE f.id = ?`,
    )
    .get(input.frameId) as { inspectionId: string } | undefined;
  if (!owner) return null;
  const id = `obs_${randomBytes(5).toString("hex")}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO observations (id, frame_id, category, severity, note, pin_x, pin_y, shape_json, observed_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.frameId,
    input.category,
    input.severity,
    input.note,
    input.pinX,
    input.pinY,
    input.shape ? JSON.stringify(input.shape) : null,
    input.observedAt ?? now,
    now,
  );
  db.prepare("UPDATE inspections SET updated_at = ? WHERE id = ?").run(now, owner.inspectionId);
  return id;
}

export function deleteObservation(id: string) {
  const db = getDb();
  const owner = db
    .prepare(
      `SELECT c.inspection_id AS inspectionId
       FROM observations o
       JOIN frames f ON f.id = o.frame_id
       JOIN campaigns c ON c.id = f.campaign_id
       WHERE o.id = ?`,
    )
    .get(id) as { inspectionId: string } | undefined;
  if (!owner) return null;
  db.prepare("DELETE FROM observations WHERE id = ?").run(id);
  db.prepare("UPDATE inspections SET updated_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    owner.inspectionId,
  );
  return owner.inspectionId;
}

export function ensureShare(inspectionId: string) {
  const db = getDb();
  const existing = db
    .prepare("SELECT token FROM shares WHERE inspection_id = ? ORDER BY created_at ASC LIMIT 1")
    .get(inspectionId) as { token: string } | undefined;
  if (existing) return existing.token;
  const token = randomBytes(9).toString("base64url");
  const now = new Date().toISOString();
  db.prepare("INSERT INTO shares (token, inspection_id, created_at) VALUES (?, ?, ?)").run(
    token,
    inspectionId,
    now,
  );
  return token;
}

export function frameBelongsTo(frameId: string, inspectionId: string) {
  const row = getDb()
    .prepare(
      `SELECT c.inspection_id AS inspectionId
       FROM frames f JOIN campaigns c ON c.id = f.campaign_id
       WHERE f.id = ?`,
    )
    .get(frameId) as { inspectionId: string } | undefined;
  return row?.inspectionId === inspectionId;
}

export function perimeterVertexCount(perimeter: GeoFeature | null) {
  return featureBounds(perimeter).length;
}

/** Quadros importados do Mapillary guardam o link de origem (…?pKey=<id>); dele sai o id da imagem. */
function mapillaryIdFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!/(^|\.)mapillary\.com$/.test(parsed.hostname)) return null;
    const key = parsed.searchParams.get("pKey") ?? parsed.searchParams.get("image_key");
    return key && /^\d{6,20}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}
