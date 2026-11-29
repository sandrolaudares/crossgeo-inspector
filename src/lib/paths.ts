import "server-only";
import fs from "fs";
import path from "path";

export function dataDir() {
  return process.env.DATA_DIR || path.join(process.cwd(), "data");
}

export function safeMediaPath(rel: string) {
  const root = path.resolve(/*turbopackIgnore: true*/ dataDir());
  const abs = path.resolve(/*turbopackIgnore: true*/ root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    throw new Error("Caminho de mídia inválido.");
  }
  return abs;
}

export function writeMedia(inspectionId: string, frameId: string, ext: string, bytes: Buffer) {
  const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  const rel = path.posix.join("media", inspectionId, `${frameId}.${safeExt}`);
  const abs = safeMediaPath(rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, bytes);
  return rel;
}

export function removeInspectionMedia(inspectionId: string) {
  fs.rmSync(path.join(dataDir(), "media", inspectionId), { recursive: true, force: true });
}

export function mediaType(rel: string) {
  const ext = path.extname(rel).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}
