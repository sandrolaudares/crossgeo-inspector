import fs from "fs";
import { NextRequest } from "next/server";
import { canReadInspection } from "@/lib/access";
import { mediaType, safeMediaPath } from "@/lib/paths";
import { getFrameFile } from "@/lib/store";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const file = getFrameFile(id);
  if (!file) return new Response("Não encontrado", { status: 404 });
  const share = request.nextUrl.searchParams.get("share");
  if (!(await canReadInspection(file.inspectionId, share))) {
    return new Response("Não autorizado", { status: 401 });
  }
  try {
    const bytes = fs.readFileSync(safeMediaPath(file.imagePath));
    return new Response(bytes, {
      headers: {
        "Content-Type": mediaType(file.imagePath),
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return new Response("Arquivo ausente", { status: 404 });
  }
}
