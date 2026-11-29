import { requireOwner } from "@/lib/auth";
import { appendVideoPart, campaignVideoRow, receivedBytes } from "@/lib/offline";

export const dynamic = "force-dynamic";

const MAX_PART = 8 * 1024 * 1024;

/** Quanto do vídeo o servidor já recebeu (para retomar o envio de onde parou). */
export async function GET(_request: Request, context: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await context.params;
  const row = campaignVideoRow(campaignId);
  if (!row) return Response.json({ error: "Gravação não encontrada." }, { status: 404 });
  const denied = await requireOwner(row.inspectionId);
  if (denied) return denied;
  return Response.json(
    { received: receivedBytes(row), size: row.videoSize ?? 0, status: row.videoStatus },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Recebe uma parte do vídeo: PUT ?offset=<byte inicial>, corpo binário de até 8 MB. */
export async function PUT(request: Request, context: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await context.params;
  const row = campaignVideoRow(campaignId);
  if (!row || !row.videoPath) return Response.json({ error: "Gravação sem vídeo." }, { status: 404 });
  const denied = await requireOwner(row.inspectionId);
  if (denied) return denied;
  const offset = Number(new URL(request.url).searchParams.get("offset"));
  if (!Number.isInteger(offset) || offset < 0) return Response.json({ error: "Posição inválida." }, { status: 400 });
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_PART) return Response.json({ error: "Parte maior que 8 MB." }, { status: 413 });
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_PART) return Response.json({ error: "Parte vazia ou grande demais." }, { status: 400 });
  const result = appendVideoPart(row, offset, bytes);
  if (!result.ok) return Response.json({ error: result.error, received: result.received }, { status: result.status });
  return Response.json({ received: result.received, done: result.done });
}
