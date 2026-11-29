import "server-only";
import { randomUUID } from "crypto";
import { getDb } from "./db";
import { presetById } from "./presets";
import { legacyToShape, parseShape, type Shape } from "./shapes";

export type StoredAnnotation = {
  id: string;
  scope: string;
  sequenceId: string | null;
  inspectionId: string | null;
  category: string;
  label: string;
  color: string;
  severity: "baixa" | "media" | "alta";
  note: string;
  assignee: string;
  dueOn: string | null;
  observedAt: string | null;
  createdAt: string;
  targets: {
    id: string;
    lat: number | null;
    lng: number | null;
    shape: Shape | null;
  }[];
};

type Row = {
  id: string;
  scope: string;
  sequence_id: string | null;
  inspection_id: string | null;
  category: string;
  severity: "baixa" | "media" | "alta";
  note: string;
  assignee: string;
  due_on: string | null;
  observed_at: string | null;
  created_at: string;
};

export function listAnnotations(filter: { inspectionId?: string; sequenceId?: string }) {
  const db = getDb();
  const rows = filter.sequenceId
    ? (db.prepare("SELECT * FROM annotations WHERE sequence_id = ? ORDER BY created_at DESC").all(filter.sequenceId) as Row[])
    : filter.inspectionId
      ? (db.prepare("SELECT * FROM annotations WHERE inspection_id = ? ORDER BY created_at DESC").all(filter.inspectionId) as Row[])
      : [];
  return rows.map(hydrate);
}

function hydrate(row: Row): StoredAnnotation {
  const db = getDb();
  const targets = db
    .prepare(
      "SELECT target_id, lat, lng, mark_kind, mark_json FROM annotation_targets WHERE annotation_id = ?",
    )
    .all(row.id) as {
    target_id: string;
    lat: number | null;
    lng: number | null;
    mark_kind: string | null;
    mark_json: string | null;
  }[];
  const preset = presetById(row.category);
  return {
    id: row.id,
    scope: row.scope,
    sequenceId: row.sequence_id,
    inspectionId: row.inspection_id,
    category: row.category,
    label: preset.label,
    color: preset.color,
    severity: row.severity,
    note: row.note,
    assignee: row.assignee,
    dueOn: row.due_on,
    observedAt: row.observed_at ?? row.created_at,
    createdAt: row.created_at,
    targets: targets.map((target) => ({
      id: target.target_id,
      lat: target.lat,
      lng: target.lng,
      shape: readShape(target.mark_kind, target.mark_json),
    })),
  };
}

export function createAnnotation(input: {
  scope: string;
  sequenceId?: string | null;
  inspectionId?: string | null;
  category: string;
  severity: "baixa" | "media" | "alta";
  note: string;
  assignee?: string;
  dueOn?: string | null;
  observedAt?: string | null;
  targets: {
    id: string;
    lat?: number | null;
    lng?: number | null;
    shape?: Shape | null;
  }[];
}) {
  const db = getDb();
  const id = `ann_${randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO annotations
      (id, scope, sequence_id, inspection_id, category, severity, note, assignee, due_on, observed_at, created_at, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
  ).run(
    id,
    input.scope,
    input.sequenceId ?? null,
    input.inspectionId ?? null,
    input.category,
    input.severity,
    input.note,
    input.assignee ?? "",
    input.dueOn ?? null,
    input.observedAt ?? now,
    now,
  );
  const insert = db.prepare(
    `INSERT INTO annotation_targets (annotation_id, target_id, lat, lng, mark_kind, mark_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const target of input.targets) {
    insert.run(
      id,
      target.id,
      target.lat ?? null,
      target.lng ?? null,
      target.shape ? target.shape.kind : null,
      target.shape ? JSON.stringify(target.shape) : null,
    );
  }
  return id;
}

function readShape(kind: string | null, json: string | null): Shape | null {
  if (!kind || !json) return null;
  if (kind === "point" || kind === "line" || kind === "polygon") return parseShape(json);
  try {
    return legacyToShape(kind, JSON.parse(json));
  } catch {
    return null;
  }
}
