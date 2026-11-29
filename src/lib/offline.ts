import "server-only";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { randomBytes } from "crypto";
import { getDb } from "./db";
import { dataDir, safeMediaPath } from "./paths";

function envMb(name: string, fallback: number) {
  const mb = Number(process.env[name] || fallback);
  return (Number.isFinite(mb) && mb > 0 ? mb : fallback) * 1024 * 1024;
}

/** Limite do vídeo de uma gravação (MB). Padrão 150 MB (volume de 1 GB no Fly). */
export function maxVideoBytes() {
  return envMb("OFFLINE_MAX_VIDEO_MB", 150);
}

/** Espaço livre mínimo que o servidor mantém no disco ao aceitar vídeo (MB). */
export function reserveBytes() {
  return envMb("OFFLINE_DISK_RESERVE_MB", 250);
}

/** Total de vídeo guardado por conta (MB). Padrão 300 MB. */
export function userQuotaBytes() {
  return envMb("OFFLINE_USER_QUOTA_MB", 300);
}

/** Quanto de vídeo a conta já guardou no servidor. */
export function userVideoBytes(userId: string) {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(c.video_size), 0) AS total FROM campaigns c JOIN inspections i ON i.id = c.inspection_id
       WHERE i.user_id = ? AND c.video_path IS NOT NULL`,
    )
    .get(userId) as { total: number };
  return Number(row.total) || 0;
}

export function freeDiskBytes() {
  try {
    const stat = fs.statfsSync(dataDir());
    return Number(stat.bavail) * Number(stat.bsize);
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

export function videoExtension(mime: string) {
  const type = mime.toLowerCase();
  if (type.includes("mp4")) return "mp4";
  if (type.includes("quicktime")) return "mov";
  return "webm";
}

export function videoMime(rel: string, stored: string | null) {
  if (stored) return stored.split(";")[0];
  const ext = path.extname(rel).toLowerCase();
  if (ext === ".mp4") return "video/mp4";
  if (ext === ".mov") return "video/quicktime";
  return "video/webm";
}

export function findInspectionByClient(userId: string, clientId: string) {
  const row = getDb()
    .prepare("SELECT id FROM inspections WHERE user_id = ? AND client_id = ?")
    .get(userId, clientId) as { id: string } | undefined;
  return row?.id ?? null;
}

export function findCampaignByClient(inspectionId: string, clientId: string) {
  const row = getDb()
    .prepare("SELECT id FROM campaigns WHERE inspection_id = ? AND client_id = ?")
    .get(inspectionId, clientId) as { id: string } | undefined;
  return row?.id ?? null;
}

export type CampaignVideoRow = {
  id: string;
  inspectionId: string;
  userId: string | null;
  isDemo: number;
  videoPath: string | null;
  videoMime: string | null;
  videoSize: number | null;
  videoStatus: string | null;
};

export function campaignVideoRow(campaignId: string) {
  return (
    (getDb()
      .prepare(
        `SELECT c.id, c.inspection_id AS inspectionId, i.user_id AS userId, i.is_demo AS isDemo,
                c.video_path AS videoPath, c.video_mime AS videoMime, c.video_size AS videoSize, c.video_status AS videoStatus
         FROM campaigns c JOIN inspections i ON i.id = c.inspection_id WHERE c.id = ?`,
      )
      .get(campaignId) as CampaignVideoRow | undefined) ?? null
  );
}

/** Caminho relativo do arquivo parcial (enquanto chegam as partes). */
export function partPath(row: CampaignVideoRow) {
  return `${row.videoPath}.part`;
}

export function receivedBytes(row: CampaignVideoRow) {
  if (!row.videoPath) return 0;
  if (row.videoStatus !== "recebendo") return row.videoSize ?? 0;
  try {
    return fs.statSync(safeMediaPath(partPath(row))).size;
  } catch {
    return 0;
  }
}

/** Acrescenta uma parte do vídeo. Só aceita a parte que começa exatamente onde o arquivo parou. */
export function appendVideoPart(row: CampaignVideoRow, offset: number, bytes: Buffer) {
  const current = receivedBytes(row);
  const size = row.videoSize ?? 0;
  if (row.videoStatus !== "recebendo") return { ok: true as const, received: size, done: true };
  if (offset !== current) return { ok: false as const, status: 409, received: current, error: "Posição diferente da esperada." };
  if (current + bytes.length > size) {
    return { ok: false as const, status: 400, received: current, error: "A parte passa do tamanho informado." };
  }
  if (freeDiskBytes() < bytes.length + 256 * 1024 * 1024) {
    return { ok: false as const, status: 507, received: current, error: "Servidor sem espaço em disco." };
  }
  const abs = safeMediaPath(partPath(row));
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.appendFileSync(abs, bytes);
  const received = current + bytes.length;
  if (received === size) {
    fs.renameSync(abs, safeMediaPath(row.videoPath as string));
    getDb().prepare("UPDATE campaigns SET video_status = 'processando' WHERE id = ?").run(row.id);
    void finishVideo(row.id, row.videoPath as string);
    return { ok: true as const, received, done: true };
  }
  return { ok: true as const, received, done: false };
}

let ffmpegChecked: boolean | null = null;
function hasFfmpeg(): Promise<boolean> {
  if (ffmpegChecked != null) return Promise.resolve(ffmpegChecked);
  return new Promise((resolve) => {
    const child = spawn("ffmpeg", ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve((ffmpegChecked = false)));
    child.on("exit", (code) => resolve((ffmpegChecked = code === 0)));
  });
}

/**
 * O MediaRecorder grava sem índice (duração desconhecida, avanço lento no player).
 * Se o ffmpeg existir no servidor, remonta o arquivo sem recodificar (-c copy) para
 * gravar duração e índice. Sem ffmpeg o vídeo continua válido, só sem esse ajuste.
 */
async function finishVideo(campaignId: string, rel: string) {
  const db = getDb();
  try {
    if (await hasFfmpeg()) {
      const abs = safeMediaPath(rel);
      const ext = path.extname(rel);
      const tmp = abs.replace(new RegExp(`${ext}$`), `.remux${ext}`);
      const args = ["-y", "-v", "error", "-i", abs, "-map", "0", "-c", "copy"];
      if (ext === ".mp4" || ext === ".mov") args.push("-movflags", "+faststart");
      args.push(tmp);
      const ok = await new Promise<boolean>((resolve) => {
        const child = spawn("ffmpeg", args, { stdio: "ignore" });
        child.on("error", () => resolve(false));
        child.on("exit", (code) => resolve(code === 0));
      });
      if (ok && fs.existsSync(tmp) && fs.statSync(tmp).size > 0) {
        fs.renameSync(tmp, abs);
        db.prepare("UPDATE campaigns SET video_size = ? WHERE id = ?").run(fs.statSync(abs).size, campaignId);
      } else {
        fs.rmSync(tmp, { force: true });
      }
    }
  } catch (error) {
    console.error("Falha ao ajustar o vídeo", error);
  } finally {
    db.prepare("UPDATE campaigns SET video_status = 'pronto' WHERE id = ?").run(campaignId);
  }
}

export function newId(prefix: string) {
  return `${prefix}_${randomBytes(5).toString("hex")}`;
}
