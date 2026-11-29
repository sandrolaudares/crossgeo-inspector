import Link from "next/link";
import { ModuleIcon } from "@/components/module-icon";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatWhen } from "@/lib/format";
import { currentUser } from "@/lib/auth";
import { live } from "@/lib/live";
import { MODULES } from "@/lib/modules";
import { listInspections } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Painel" };

export default async function DashboardPage() {
  await live();
  const user = await currentUser();
  const items = listInspections(user?.id ?? null);
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Vistorias</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            As demonstrações são públicas. A conta para criar as suas vistorias é sempre grátis.
          </p>
        </div>
        <Link href={user ? "/app/nova" : "/cadastro"} className={`${buttonVariants()} h-10 px-4`}>
          {user ? "Nova vistoria" : "Criar conta — sempre grátis"}
        </Link>
      </div>
      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-16 text-center">
          <h2 className="text-xl font-semibold">Nenhuma vistoria ainda</h2>
          <p className="mt-2 text-sm text-muted-foreground">Crie a primeira para registrar uma campanha de campo.</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/app/inspecao/${item.id}`} className="flex h-full flex-col gap-3 rounded-xl bg-white p-5 ring-1 ring-border hover:ring-primary">
                <span className="flex flex-wrap items-center gap-2">
                  <Badge>
                    <ModuleIcon id={item.module} className="size-3.5" />
                    {MODULES[item.module].short}
                  </Badge>
                  {item.isDemo ? <Badge variant="secondary">Demonstração</Badge> : null}
                </span>
                <span className="text-lg font-semibold">{item.title}</span>
                <span className="text-sm text-muted-foreground">{item.location || item.client || "Sem local"}</span>
                <span className="mt-auto text-xs text-muted-foreground">
                  {item.campaigns} campanhas · {item.frames} quadros · {item.observations} observações · {formatWhen(item.updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
