import "server-only";
import fs from "fs";
import path from "path";
import type Database from "better-sqlite3";
import obra from "@/data/obra.json";
import { removeInspectionMedia, writeMedia } from "./paths";

const DEMO_VERSION = "5";

export function seedIfEmpty(db: Database.Database) {
  const current = db.prepare("SELECT value FROM app_meta WHERE key = 'demo'").get() as { value: string } | undefined;
  if (current?.value === DEMO_VERSION) return;
  const demos = db.prepare("SELECT id FROM inspections WHERE is_demo = 1").all() as { id: string }[];
  for (const demo of demos) {
    db.prepare("DELETE FROM inspections WHERE id = ?").run(demo.id);
    removeInspectionMedia(demo.id);
  }
  db.prepare(
    "DELETE FROM annotation_targets WHERE annotation_id IN (SELECT id FROM annotations WHERE is_demo = 1)",
  ).run();
  db.prepare("DELETE FROM annotations WHERE is_demo = 1").run();
  const tx = db.transaction(() => {
    seedArena(db);
    seedInfra(db);
    seedAnnotation(db);
    db.prepare(
      `INSERT INTO app_meta (key, value) VALUES ('demo', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(DEMO_VERSION);
  });
  tx();
}

function seedArena(db: Database.Database) {
  const created = "2012-03-07T15:00:00.000Z";
  db.prepare(
    `INSERT INTO inspections
      (id, title, module, client, location, description, perimeter_json, is_demo, created_at, updated_at, user_id)
     VALUES ('demo-obra', ?, 'obra', '', ?, ?, NULL, 1, ?, ?, NULL)`,
  ).run(
    "Demonstração — Arena de Pernambuco",
    "São Lourenço da Mata, Região Metropolitana do Recife",
    "Demonstração pública com fotos de licença aberta da construção da Arena de Pernambuco. Não é vistoria contratada nem medição oficial da concessionária.",
    created,
    created,
  );
  db.prepare("INSERT INTO shares (token, inspection_id, created_at) VALUES ('demo-obra', 'demo-obra', ?)").run(created);
  const groups = new Map<string, typeof obra.photos>();
  for (const photo of obra.photos) {
    const key = photo.capture_date.slice(0, 7);
    const list = groups.get(key) ?? [];
    list.push(photo);
    groups.set(key, list);
  }
  let seq = 0;
  for (const [key, photos] of groups) {
    const campaignId = `demo-obra-${key}`;
    const at = `${photos[0].capture_date}T12:00:00.000Z`;
    db.prepare(
      `INSERT INTO campaigns (id, inspection_id, name, captured_at, notes, track_json, created_at)
       VALUES (?, 'demo-obra', ?, ?, ?, ?, ?)`,
    ).run(
      campaignId,
      `${key} — ${photos[0].phase}`,
      at,
      photos[0].title,
      JSON.stringify({
        type: "LineString",
        coordinates: [[obra.project.lng, obra.project.lat]],
      }),
      at,
    );
    for (const photo of photos) {
      seq += 1;
      const id = `arena-${String(seq).padStart(2, "0")}`;
      const bytes = fs.readFileSync(path.join(process.cwd(), "public", "obra", photo.file));
      const image = writeMedia("demo-obra", id, "jpg", bytes);
      db.prepare(
        `INSERT INTO frames
          (id, campaign_id, seq, lat, lng, altitude, captured_at, heading, distance_m, source, image_path, credit_author, credit_license, credit_url)
         VALUES (?, ?, ?, ?, ?, NULL, ?, NULL, 0, 'foto', ?, ?, ?, ?)`,
      ).run(
        id,
        campaignId,
        seq,
        photo.lat,
        photo.lng,
        `${photo.capture_date}T12:00:00.000Z`,
        image,
        photo.author,
        photo.license,
        photo.source_url,
      );
    }
  }
}

function seedInfra(db: Database.Database) {
  const at = "2021-09-10T15:00:00.000Z";
  db.prepare(
    `INSERT INTO inspections
      (id, title, module, client, location, description, perimeter_json, is_demo, created_at, updated_at, user_id)
     VALUES ('demo-infra', ?, 'infraestrutura', '', ?, ?, NULL, 1, ?, ?, NULL)`,
  ).run(
    "Demonstração — Inspeção de infraestrutura em mineração",
    "Minas Gerais e Pará",
    "Sequências públicas do Mapillary (CC BY-SA 4.0). Demonstração, sem vínculo com Vale ou Samarco e sem ser uma inspeção contratada.",
    at,
    at,
  );
  db.prepare("INSERT INTO shares (token, inspection_id, created_at) VALUES ('demo-infra', 'demo-infra', ?)").run(at);
}

function seedAnnotation(db: Database.Database) {
  db.prepare(
    `INSERT INTO annotations
      (id, scope, sequence_id, inspection_id, category, severity, note, assignee, due_on, created_at, is_demo)
     VALUES ('ann-demo-brucutu', 'mapillary', 'Y1JewjzkoiLGan67sr0B5Z', 'demo-infra', 'talude', 'alta', ?, 'Leitura da demonstração', '2021-10-10', '2021-09-10T15:00:00.000Z', 1)`,
  ).run(
    "Trecho de acesso à planta de Brucutu com talude terraplenado ao lado da via. Leitura da prévia pública, não um laudo.",
  );
  for (const target of [
    { id: "275316997600742", lat: -19.876447837502, lng: -43.406259393611 },
    { id: "308734121019594", lat: -19.877353728235, lng: -43.391376517487 },
  ]) {
    db.prepare(
      `INSERT INTO annotation_targets (annotation_id, target_id, lat, lng, mark_kind, mark_json)
       VALUES ('ann-demo-brucutu', ?, ?, ?, NULL, NULL)`,
    ).run(target.id, target.lat, target.lng);
  }
  db.prepare(
    `INSERT INTO annotations
      (id, scope, sequence_id, inspection_id, category, severity, note, assignee, due_on, created_at, is_demo)
     VALUES ('ann-demo-erosao', 'mapillary', 'Y1JewjzkoiLGan67sr0B5Z', 'demo-infra', 'erosao', 'media', ?, '', '2021-10-01', '2021-09-10T15:10:00.000Z', 1)`,
  ).run("Sulco visível na lateral da via de acesso. Recorte de exemplo na imagem, não um laudo.");
  db.prepare(
    `INSERT INTO annotation_targets (annotation_id, target_id, lat, lng, mark_kind, mark_json)
     VALUES ('ann-demo-erosao', '294496668748708', -19.872977777778, -43.375955555556, 'box', ?)`,
  ).run(JSON.stringify({ x: 0.58, y: 0.42, w: 0.18, h: 0.22 }));
  db.prepare(
    `INSERT INTO annotations
      (id, scope, sequence_id, inspection_id, category, severity, note, assignee, due_on, created_at, is_demo)
     VALUES ('ann-demo-arena', 'foto', 'demo-obra', 'demo-obra', 'outro', 'alta', ?, 'Leitura da demonstração', '2013-02-28', '2012-12-07T12:00:00.000Z', 1)`,
  ).run("Cobertura ainda incompleta nas fotos de dezembro de 2012, depois da meta publicada de fim de 2012. Estimativa visual, não medição oficial.");
  const december = db
    .prepare(
      `SELECT id, lat, lng FROM frames WHERE campaign_id = 'demo-obra-2012-12' ORDER BY seq LIMIT 2`,
    )
    .all() as { id: string; lat: number; lng: number }[];
  for (const frame of december) {
    db.prepare(
      `INSERT INTO annotation_targets (annotation_id, target_id, lat, lng, mark_kind, mark_json)
       VALUES ('ann-demo-arena', ?, ?, ?, NULL, NULL)`,
    ).run(frame.id, frame.lat, frame.lng);
  }
}
