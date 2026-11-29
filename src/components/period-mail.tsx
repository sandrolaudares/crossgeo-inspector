import { listAnnotations } from "@/lib/annotations";
import { ARENA_SOURCES, PUNCH } from "@/lib/arena";
import { SendReportButton } from "./send-report-button";

export function PeriodMail({
  inspectionId,
  title,
  showPunch,
}: {
  inspectionId: string;
  title: string;
  showPunch?: boolean;
}) {
  const notes = listAnnotations({ inspectionId });
  return (
    <article className="mx-auto w-full max-w-3xl bg-white px-6 py-8">
      <p className="text-xs font-semibold tracking-wide text-primary uppercase">Prévia do e-mail · período de demonstração</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Este é o HTML que o envio periódico usaria. Os percentuais visuais são estimativa. Nada aqui foi enviado: o SMTP deste ambiente não está configurado até você clicar em enviar e o servidor ter SMTP_HOST.
      </p>
      {showPunch ? (
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-accent px-3 py-1">{ARENA_SOURCES.costStated.value} informados em 2015</span>
          <span className="rounded-full bg-accent px-3 py-1">Jogo em {ARENA_SOURCES.firstMatch.detail}</span>
        </div>
      ) : null}
      {showPunch ? (
        <>
      <h2 className="mt-8 text-xl font-semibold">Pendências</h2>
      <ul className="mt-3 space-y-3">
        {PUNCH.map((item) => (
          <li key={item.id} className="rounded-xl border border-border p-3 text-sm">
            <p className="font-medium">{item.title}</p>
            <p className="mt-1 text-muted-foreground">{item.note}</p>
            <p className="mt-1 text-xs">{item.assignee} · {item.status} · SLA de exemplo {item.slaDays} dias</p>
          </li>
        ))}
      </ul>
        </>
      ) : null}
      <h2 className="mt-8 text-xl font-semibold">Anotações do período</h2>
      <ul className="mt-3 space-y-3">
        {notes.map((item) => (
          <li key={item.id} className="rounded-xl border border-border p-3 text-sm">
            <span className="rounded-full px-2 py-0.5 text-xs text-white" style={{ background: item.color }}>{item.label}</span>
            <p className="mt-2">{item.note}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {item.targets.length} imagens · {item.assignee || "sem responsável"} · prazo {item.dueOn ?? "sem prazo"}
            </p>
          </li>
        ))}
        {!notes.length ? <li className="text-sm text-muted-foreground">Nenhuma anotação neste período.</li> : null}
      </ul>
      <SendReportButton inspectionId={inspectionId} />
    </article>
  );
}
