import { getDb } from "@/lib/db";
import { sendMail, smtpConfigured } from "@/lib/mail";

async function run(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : new URL(request.url).searchParams.get("secret");
  if (!secret || given !== secret) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!smtpConfigured()) {
    return Response.json({ sent: 0, message: "SMTP não configurado. Nada foi enviado." });
  }
  const now = new Date().toISOString();
  const due = getDb()
    .prepare(
      `SELECT id, inspection_id AS inspectionId, email, cadence FROM report_schedules WHERE next_run <= ?`,
    )
    .all(now) as { id: string; inspectionId: string; email: string; cadence: string }[];
  const origin = new URL(request.url).origin;
  for (const item of due) {
    await sendMail({
      to: item.email,
      subject: "Relatório periódico · CrossGeo Inspector",
      text: `Relatório ${item.cadence}: ${origin}/app/inspecao/${item.inspectionId}/email`,
      html: `<p>Relatório ${item.cadence}: <a href="${origin}/app/inspecao/${item.inspectionId}/email">abrir</a>.</p>`,
    });
    const days = item.cadence === "semanal" ? 7 : 30;
    const next = new Date(Date.now() + days * 86_400_000).toISOString();
    getDb().prepare("UPDATE report_schedules SET next_run = ? WHERE id = ?").run(next, item.id);
  }
  return Response.json({ sent: due.length });
}

export function GET(request: Request) {
  return run(request);
}

export function POST(request: Request) {
  return run(request);
}
