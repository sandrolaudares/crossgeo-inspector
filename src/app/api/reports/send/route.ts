import { randomUUID } from "crypto";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { smtpConfigured, sendMail } from "@/lib/mail";

export async function POST(request: Request) {
  const gate = await requireUser();
  if (gate.error || !gate.user) return gate.error;
  const body = await request.json().catch(() => ({}));
  const inspectionId = String(body.inspectionId ?? "");
  const cadence = body.cadence === "semanal" || body.cadence === "mensal" || body.cadence === "personalizado" ? body.cadence : "mensal";
  const row = getDb().prepare("SELECT id, title, is_demo AS isDemo, user_id AS userId FROM inspections WHERE id = ?").get(inspectionId) as
    | { id: string; title: string; isDemo: number; userId: string | null }
    | undefined;
  if (!row) return Response.json({ error: "Vistoria não encontrada." }, { status: 404 });
  if (row.isDemo !== 1 && row.userId !== gate.user.id) {
    return Response.json({ error: "Esta vistoria não é da sua conta." }, { status: 403 });
  }
  const days = cadence === "semanal" ? 7 : 30;
  const next = new Date(Date.now() + days * 86_400_000).toISOString();
  getDb()
    .prepare(
      `INSERT INTO report_schedules (id, inspection_id, user_id, cadence, email, next_run, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(randomUUID(), inspectionId, gate.user.id, cadence, gate.user.email, next, new Date().toISOString());
  if (!smtpConfigured()) {
    return Response.json({
      message: "Agenda gravada. O e-mail não saiu: SMTP_HOST e SMTP_FROM não estão configurados. A prévia continua nesta página.",
    });
  }
  const origin = new URL(request.url).origin;
  await sendMail({
    to: gate.user.email,
    subject: `Relatório · ${row.title}`,
    text: `A prévia do período está em ${origin}/app/inspecao/${inspectionId}/email`,
    html: `<p>A prévia do período está em <a href="${origin}/app/inspecao/${inspectionId}/email">${row.title}</a>.</p>`,
  });
  return Response.json({ message: `Enviado para ${gate.user.email}.` });
}
