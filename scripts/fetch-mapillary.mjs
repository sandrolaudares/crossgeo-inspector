/**
 * Preenche data/mapillary-cache.json com ids e geometria de uma sequência.
 * Uso: MAPILLARY_TOKEN=... node scripts/fetch-mapillary.mjs <sequence_id>
 * Não grava URLs de miniatura (elas expiram).
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

const token = process.env.MAPILLARY_TOKEN;
const sequenceId = process.argv[2];
if (!token || !sequenceId) {
  console.error("Informe MAPILLARY_TOKEN e o id da sequência.");
  process.exit(1);
}

const headers = { authorization: `OAuth ${token}` };
const idsResponse = await fetch(
  `https://graph.mapillary.com/image_ids?sequence_id=${encodeURIComponent(sequenceId)}`,
  { headers },
);
if (!idsResponse.ok) {
  console.error(await idsResponse.text());
  process.exit(1);
}
const idsJson = await idsResponse.json();
const ids = (idsJson.data ?? []).map((item) => item.id);
const frames = [];
for (let i = 0; i < ids.length; i += 50) {
  const chunk = ids.slice(i, i + 50);
  const url = `https://graph.mapillary.com?ids=${chunk.join(",")}&fields=id,captured_at,computed_geometry,compass_angle,is_pano`;
  const response = await fetch(url, { headers });
  if (!response.ok) continue;
  const body = await response.json();
  for (const image of Object.values(body)) {
    if (!image || typeof image !== "object") continue;
    const geometry = image.computed_geometry;
    frames.push({
      id: image.id,
      capturedAt: image.captured_at ?? null,
      lon: geometry?.coordinates?.[0] ?? null,
      lat: geometry?.coordinates?.[1] ?? null,
      heading: image.compass_angle ?? null,
      isPano: Boolean(image.is_pano),
    });
  }
}

const file = path.join(process.cwd(), "data", "mapillary-cache.json");
mkdirSync(path.dirname(file), { recursive: true });
const current = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { sequences: {} };
current.sequences[sequenceId] = { fetchedAt: new Date().toISOString(), frames };
writeFileSync(file, JSON.stringify(current));
console.log(`${sequenceId}: ${frames.length} quadros em ${file}`);
