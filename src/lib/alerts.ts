import { deviationOn, estimateAt, plannedPercent, PUNCH } from "./arena";

export type AlertItem = {
  id: string;
  rule: string;
  title: string;
  detail: string;
  severity: "alta" | "media";
  simulated: true;
  wouldSend: boolean;
};

const DEVIATION_LIMIT = 10;

export function demoAlerts(): AlertItem[] {
  const alerts: AlertItem[] = [];
  const critical = PUNCH.filter((item) => item.severity === "alta" && item.status !== "concluida");
  for (const item of critical) {
    alerts.push({
      id: `crit-${item.id}`,
      rule: "Pendência crítica aberta",
      title: item.title,
      detail: "Regra: pendência de severidade alta ainda aberta. Nesta demonstração o item já foi lido como concluído nas fotos seguintes, então o alerta fica como histórico simulado.",
      severity: "alta",
      simulated: true,
      wouldSend: false,
    });
  }
  alerts.push({
    id: "hist-cobertura",
    rule: "Pendência crítica aberta",
    title: "Em 7/12/2012 a cobertura ainda estava incompleta",
    detail:
      "Simulado. A regra teria marcado a pendência de cobertura, de severidade alta, enquanto as fotos de dezembro de 2012 mostravam o anel sem fechamento. Não é uma mensagem enviada a ninguém.",
    severity: "alta",
    simulated: true,
    wouldSend: false,
  });
  for (const item of PUNCH) {
    const opened = Date.parse(item.openedOn);
    const due = opened + item.slaDays * 86_400_000;
    if (item.status !== "concluida" && Date.now() > due) {
      alerts.push({
        id: `sla-${item.id}`,
        rule: "SLA vencido",
        title: item.title,
        detail: `Simulado. O prazo de exemplo de ${item.slaDays} dias, contado de ${item.openedOn}, estaria vencido.`,
        severity: "alta",
        simulated: true,
        wouldSend: false,
      });
    }
  }
  alerts.push({
    id: "sla-hist",
    rule: "SLA vencido",
    title: "Prazo de exemplo da cobertura, contado de dezembro de 2012",
    detail:
      "Simulado. Um SLA de 30 dias a partir de 07/12/2012 venceria em janeiro de 2013, antes das fotos de fechamento de abril e do jogo de 22/05/2013.",
    severity: "media",
    simulated: true,
    wouldSend: false,
  });
  const on = "2012-12-07";
  const deviation = deviationOn(on);
  const visual = estimateAt(on);
  const planned = plannedPercent(on);
  if (deviation != null && visual != null && deviation > DEVIATION_LIMIT) {
    alerts.push({
      id: "scurve-2012-12",
      rule: `Desvio da curva S acima de ${DEVIATION_LIMIT}%`,
      title: `Em 07/12/2012 o planejado da reta até o fim de 2012 era ${planned}% e a estimativa visual era ${visual}%`,
      detail: `Simulado. Desvio de ${deviation} pontos percentuais. A meta publicada é 100% no fim de 2012. O percentual visual é estimativa a partir das fotos, não medição oficial.`,
      severity: "alta",
      simulated: true,
      wouldSend: false,
    });
  }
  return alerts;
}

export function whatsAppConfigured() {
  return Boolean(
    process.env.WHATSAPP_WEBHOOK_URL ||
      (process.env.META_WHATSAPP_TOKEN && process.env.META_WHATSAPP_PHONE_ID),
  );
}
