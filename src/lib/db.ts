import "server-only";
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { dataDir } from "./paths";
import { seedIfEmpty } from "./seed";

const globalForDb = globalThis as unknown as { __cgiDb?: Database.Database };

export function getDb() {
  if (!globalForDb.__cgiDb) {
    const dir = dataDir();
    fs.mkdirSync(dir, { recursive: true });
    const db = new Database(path.join(dir, "inspector.db"));
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    migrate(db);
    seedIfEmpty(db);
    globalForDb.__cgiDb = db;
  }
  return globalForDb.__cgiDb;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS inspections (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      module TEXT NOT NULL,
      client TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      perimeter_json TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      inspection_id TEXT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      captured_at TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      track_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS frames (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      altitude REAL,
      captured_at TEXT,
      heading REAL,
      distance_m REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL,
      image_path TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS observations (
      id TEXT PRIMARY KEY,
      frame_id TEXT NOT NULL REFERENCES frames(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      pin_x REAL,
      pin_y REAL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shares (
      token TEXT PRIMARY KEY,
      inspection_id TEXT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_campaigns_inspection ON campaigns(inspection_id);
    CREATE INDEX IF NOT EXISTS idx_frames_campaign ON frames(campaign_id, seq);
    CREATE INDEX IF NOT EXISTS idx_observations_frame ON observations(frame_id);
    CREATE INDEX IF NOT EXISTS idx_shares_inspection ON shares(inspection_id);
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      email_verified_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      created_at TEXT NOT NULL,
      user_id TEXT
    );
    CREATE TABLE IF NOT EXISTS email_codes (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT
    );
    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pendencias (
      id TEXT PRIMARY KEY,
      inspection_id TEXT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
      frame_id TEXT,
      stage TEXT NOT NULL,
      title TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pendencias_inspection ON pendencias(inspection_id);
    CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);
    CREATE TABLE IF NOT EXISTS annotations (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      sequence_id TEXT,
      inspection_id TEXT,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      assignee TEXT NOT NULL DEFAULT '',
      due_on TEXT,
      created_at TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS annotation_targets (
      annotation_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      lat REAL,
      lng REAL,
      mark_kind TEXT,
      mark_json TEXT
    );
    CREATE TABLE IF NOT EXISTS video_sequences (
      id TEXT PRIMARY KEY,
      inspection_id TEXT,
      user_id TEXT,
      name TEXT NOT NULL,
      is_pano INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS video_frames (
      id TEXT PRIMARY KEY,
      sequence_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      lat REAL,
      lng REAL,
      heading REAL,
      captured_at TEXT,
      image_path TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS report_schedules (
      id TEXT PRIMARY KEY,
      inspection_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      cadence TEXT NOT NULL,
      email TEXT NOT NULL,
      next_run TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  ensureColumn(db, "inspections", "user_id", "TEXT");
  ensureColumn(db, "frames", "credit_author", "TEXT");
  ensureColumn(db, "frames", "credit_license", "TEXT");
  ensureColumn(db, "frames", "credit_url", "TEXT");
  ensureColumn(db, "frames", "mapillary_image_id", "TEXT");
  ensureColumn(db, "campaigns", "mapillary_sequence_id", "TEXT");
  // Desenho (ponto, linha ou polígono) e data/hora informada da observação.
  ensureColumn(db, "observations", "shape_json", "TEXT");
  ensureColumn(db, "observations", "observed_at", "TEXT");
  ensureColumn(db, "annotations", "observed_at", "TEXT");
  // Quem criou a vistoria e onde (coordenada do celular no momento da criação).
  ensureColumn(db, "inspections", "created_lat", "REAL");
  ensureColumn(db, "inspections", "created_lng", "REAL");
  // Coletor offline (PWA): idempotência pelo id gerado no celular e vídeo gravado no aparelho.
  ensureColumn(db, "inspections", "client_id", "TEXT");
  ensureColumn(db, "campaigns", "client_id", "TEXT");
  ensureColumn(db, "campaigns", "video_path", "TEXT");
  ensureColumn(db, "campaigns", "video_mime", "TEXT");
  ensureColumn(db, "campaigns", "video_size", "INTEGER");
  ensureColumn(db, "campaigns", "video_status", "TEXT");
  ensureColumn(db, "campaigns", "video_started_at", "TEXT");
  ensureColumn(db, "campaigns", "video_duration_s", "REAL");
  ensureColumn(db, "campaigns", "video_track_json", "TEXT");
  ensureColumn(db, "frames", "video_t", "REAL");
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_inspections_client ON inspections(user_id, client_id) WHERE client_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_campaigns_client ON campaigns(inspection_id, client_id) WHERE client_id IS NOT NULL;
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS alert_contacts (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      created_by TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(owner_id, kind, value)
    );
    CREATE TABLE IF NOT EXISTS alert_log (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      inspection_id TEXT,
      kind TEXT NOT NULL,
      target TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_alert_log_owner ON alert_log(owner_id, created_at);
  `);
}

function ensureColumn(db: Database.Database, table: string, column: string, type: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}
