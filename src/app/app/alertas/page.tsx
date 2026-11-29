import { demoAlerts, whatsAppConfigured } from "@/lib/alerts";

export const metadata = { title: "Alertas" };

export default function AlertsPage() {
  const alerts = demoAlerts();
  const configured = whatsAppConfigured();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-primary uppercase">Simulado</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Central de alertas</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Regras: pendência crítica aberta, SLA vencido e desvio da curva S acima de 10%.
        {configured
          ? " O envio por WhatsApp está configurado neste servidor."
          : " Nenhum WhatsApp foi enviado: WHATSAPP_WEBHOOK_URL e a API da Meta estão vazios. O número de destino, quando houver envio, é o telefone validado da conta."}
      </p>
      <ul className="mt-6 space-y-3">
        {alerts.map((alert) => (
          <li key={alert.id} className="rounded-2xl bg-white p-4 ring-1 ring-border">
            <p className="text-xs font-medium text-primary">{alert.rule} · simulado</p>
            <h2 className="mt-1 font-semibold">{alert.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{alert.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
