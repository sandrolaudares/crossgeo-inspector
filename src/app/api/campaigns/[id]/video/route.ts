import fs from "fs";
import { Readable } from "stream";
import { NextRequest } from "next/server";
import { canReadInspection } from "@/lib/access";
import { campaignVideoRow, videoMime } from "@/lib/offline";
import { safeMediaPath } from "@/lib/paths";

export const dynamic = "force-dynamic";

/** Vídeo da gravação feita no celular, com suporte a Range (avançar e voltar no player). */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const row = campaignVideoRow(id);
  if (!row || !row.videoPath) return new Response("Não encontrado", { status: 404 });
  const share = request.nextUrl.searchParams.get("share");
  if (!(await canReadInspection(row.inspectionId, share))) return new Response("Não autorizado", { status: 401 });
  if (row.videoStatus === "recebendo") return new Response("O vídeo ainda está chegando do celular.", { status: 409 });
  let abs: string;
  let size: number;
  try {
    abs = safeMediaPath(row.videoPath);
    size = fs.statSync(abs).size;
  } catch {
    return new Response("Arquivo ausente", { status: 404 });
  }
  const type = videoMime(row.videoPath, row.videoMime);
  const range = request.headers.get("range");
  const base = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" };
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    let start = match?.[1] ? Number(match[1]) : NaN;
    let end = match?.[2] ? Number(match[2]) : NaN;
    if (Number.isNaN(start) && !Number.isNaN(end)) {
      start = Math.max(0, size - end);
      end = size - 1;
    }
    if (Number.isNaN(start)) start = 0;
    if (Number.isNaN(end) || end >= size) end = Math.min(size - 1, start + 4 * 1024 * 1024 - 1);
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
    }
    const stream = Readable.toWeb(fs.createReadStream(abs, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const stream = Readable.toWeb(fs.createReadStream(abs)) as ReadableStream;
  return new Response(stream, { headers: { ...base, "Content-Length": String(size) } });
}
