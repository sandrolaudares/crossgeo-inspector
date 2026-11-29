import Link from "next/link";
import { AlertSettings } from "@/components/alert-settings";
import { buttonVariants } from "@/components/ui/button";
import {
  demoAlerts,
  listContacts,
  MAX_CONTACTS,
  recentLog,
  smtpConfigured,
  whatsAppAlertsEnabled,
  whatsAppAllowedFor,
} from "@/lib/alerts";
import { currentUser } from "@/lib/auth";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";
export const metadata = { title: "Alertas" };

export default async function AlertsPage() {
  await live();
  const user = await currentUser();
  const alerts = demoAlerts();
  const whatsOn = whatsAppAllowedFor(user);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Configuração de alertas</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Quando você (ou o coletor offline da sua conta) cria uma vistoria em campo, os contatos abaixo recebem um aviso com o
        nome da vistoria, o operador, a data e hora, o local e o link. Cada conta configura os próprios contatos.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <StatusCard
          title="E-mail"
          ok={smtpConfigured()}
          okText={`Enviado por ${process.env.SMTP_FROM ?? "suporte@crossgeo.com.br"}`}
          offText="SMTP não configurado neste servidor."
        />
        <StatusCard
          title="WhatsApp"
          ok={whatsOn}
          okText="Enviado pelo WhatsApp oficial da CrossGeo."
          offText={
            whatsAppAlertsEnabled()
              ? "Disponível sob liberação. Fale com o suporte para ativar na sua conta."
              : "Em ativação: aguardando a aprovação do modelo de mensagem na Meta."
          }
        />
      </div>
      {user ? (
        <AlertSettings
          initial={listContacts(user.id)}
          log={recentLog(user.id, 15)}
          whatsAppOn={whatsOn}
          maxContacts={MAX_CONTACTS}
        />
      ) : (
        <div className="mt-6 rounded-xl bg-white p-4 ring-1 ring-border">
          <p className="text-sm text-muted-foreground">Entre na sua conta para configurar quem recebe os alertas.</p>
          <Link href="/entrar?next=/app/alertas" className={`${buttonVariants()} mt-3 h-10`}>
            Entrar
          </Link>
        </div>
      )}

      <p className="mt-10 text-xs font-semibold tracking-wide text-primary uppercase">Simulado</p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight">Central de alertas da demonstração</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Regras de exemplo da obra da Arena: pendência crítica aberta, SLA vencido e desvio da curva S acima de 10%. Nenhuma
        mensagem desta lista foi enviada.
      </p>
      <ul className="mt-6 space-y-3">
        {alerts.map((alert) => (
          <li key={alert.id} className="rounded-2xl bg-white p-4 ring-1 ring-border">
            <p className="text-xs font-medium text-primary">{alert.rule} · simulado</p>
            <h3 className="mt-1 font-semibold">{alert.title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{alert.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusCard({ title, ok, okText, offText }: { title: string; ok: boolean; okText: string; offText: string }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-border" data-channel-status={title}>
      <p className="flex items-center gap-2 font-semibold">
        <span className={`size-2.5 rounded-full ${ok ? "bg-emerald-600" : "bg-amber-500"}`} />
        {title}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{ok ? okText : offText}</p>
    </div>
  );
}
