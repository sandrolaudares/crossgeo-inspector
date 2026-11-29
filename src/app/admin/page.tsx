import Link from "next/link";
import { AdminLogin } from "@/components/account-forms";
import { Logo } from "@/components/logo";
import { listLeads } from "@/lib/accounts";
import { isAdmin, passwordConfigured } from "@/lib/auth";
import { formatBrMobile } from "@/lib/phone";
import { formatWhen } from "@/lib/format";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  await live();
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4">
          <Logo />
        </div>
      </header>
      <div className="mx-auto w-full max-w-5xl px-4 py-8">
        {!passwordConfigured() ? (
          <p className="max-w-lg text-sm leading-6">
            A área de leads fica fechada até existir a variável ADMIN_PASSWORD no servidor.
          </p>
        ) : (await isAdmin()) ? (
          <Leads />
        ) : (
          <AdminLogin />
        )}
      </div>
    </div>
  );
}

function Leads() {
  const leads = listLeads();
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Leads</h1>
          <p className="mt-1 text-sm text-muted-foreground">{leads.length} cadastros gravados.</p>
        </div>
        <Link href="/api/admin/leads" className="text-sm font-medium text-primary">
          Exportar CSV
        </Link>
      </div>
      <div className="mt-6 overflow-x-auto rounded-xl bg-white ring-1 ring-border">
        <table className="w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Nome</th>
              <th className="px-3 py-2 font-medium">Empresa</th>
              <th className="px-3 py-2 font-medium">E-mail</th>
              <th className="px-3 py-2 font-medium">Telefone</th>
              <th className="px-3 py-2 font-medium">Data</th>
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-muted-foreground" colSpan={5}>Nenhum cadastro ainda.</td>
              </tr>
            ) : (
              leads.map((lead) => (
                <tr key={`${lead.email}-${lead.createdAt}`} className="border-t border-border">
                  <td className="px-3 py-2">{lead.name}</td>
                  <td className="px-3 py-2">{lead.company || "—"}</td>
                  <td className="px-3 py-2">{lead.email}</td>
                  <td className="px-3 py-2">{formatBrMobile(lead.phone)}</td>
                  <td className="px-3 py-2">{formatWhen(lead.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
