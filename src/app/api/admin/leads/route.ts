import { isAdmin } from "@/lib/auth";
import { listLeads } from "@/lib/accounts";
import { csvCell, formatWhen } from "@/lib/format";

export async function GET() {
  if (!(await isAdmin())) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  const lines = ["nome;empresa;email;telefone;data"];
  for (const lead of listLeads()) {
    lines.push(
      [csvCell(lead.name), csvCell(lead.company), csvCell(lead.email), csvCell(lead.phone), csvCell(formatWhen(lead.createdAt))].join(";"),
    );
  }
  return new Response(`\uFEFF${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="leads-crossgeo-inspector.csv"',
    },
  });
}
