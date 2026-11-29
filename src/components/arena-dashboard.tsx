import Link from "next/link";
import { ARENA, ARENA_PHOTOS, ARENA_SOURCES, PHASE_GAUGES, PUNCH, sCurveSeries } from "@/lib/arena";
import { BeforeAfter } from "./before-after";

export function ArenaDashboard() {
  const series = sCurveSeries();
  const width = 640;
  const height = 260;
  const pad = 28;
  const toX = (index: number) => pad + (index / (series.length - 1)) * (width - pad * 2);
  const toY = (value: number) => height - pad - (value / 100) * (height - pad * 2);
  const planned = series.map((point, index) => `${index === 0 ? "M" : "L"}${toX(index)} ${toY(point.planned)}`).join(" ");
  const visual = series
    .map((point, index) => ({ ...point, index }))
    .filter((point) => point.visual != null);
  const visualPath = visual
    .map((point, index) => `${index === 0 ? "M" : "L"}${toX(point.index)} ${toY(point.visual ?? 0)}`)
    .join(" ");
  const before = ARENA_PHOTOS.find((photo) => photo.file.startsWith("01-"));
  const after = ARENA_PHOTOS.find((photo) => photo.file.startsWith("30-"));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">Demonstração · sempre grátis</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Arena de Pernambuco</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {ARENA.location}. Fotos de licença aberta do canteiro entre 2012 e 2014. Não é uma vistoria contratada.
            Os percentuais visuais são estimativa, não medição oficial.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/app/inspecao/demo-obra/relatorio" className="rounded-lg bg-primary px-3 py-2 text-sm text-white">Relatório</Link>
          <a href="/api/inspections/demo-obra/pdf" target="_blank" rel="noreferrer" className="rounded-lg bg-primary px-3 py-2 text-sm text-white" data-pdf-button>Gerar PDF (prévia do relatório)</a>
          <Link href="/app/inspecao/demo-obra/email" className="rounded-lg border border-border bg-white px-3 py-2 text-sm">Prévia do e-mail</Link>
          <Link href="/app/sequencia" className="rounded-lg border border-border bg-white px-3 py-2 text-sm">Sequência</Link>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi title="Custo informado em 2015" value={ARENA_SOURCES.costStated.value} source={ARENA_SOURCES.costStated.publisher} href={ARENA_SOURCES.costStated.url} />
        <Kpi title="Valor inicial informado" value={ARENA_SOURCES.costInitial.value} source={ARENA_SOURCES.costInitial.publisher} href={ARENA_SOURCES.costInitial.url} />
        <Kpi title="Contrato de PPP" value={ARENA_SOURCES.contract.detail} source={ARENA_SOURCES.contract.publisher} href={ARENA_SOURCES.contract.url} />
        <Kpi title="Primeiro jogo oficial" value={ARENA_SOURCES.firstMatch.detail} source={ARENA_SOURCES.firstMatch.publisher} href={ARENA_SOURCES.firstMatch.url} />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PHASE_GAUGES.map((gauge) => (
          <article key={gauge.id} className="flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-border">
            <Gauge percent={gauge.percent} />
            <div>
              <h2 className="font-medium">{gauge.label}</h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{gauge.caption}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 ring-1 ring-border">
        <h2 className="font-heading text-lg font-semibold">Curva S — planejado e estimativa visual</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Linha cheia: do contrato (15/06/2010) até a meta de fim de 2012. Linha tracejada: estimativa visual a partir das fotos, não é medição oficial.
        </p>
        <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
          <path d={planned} fill="none" stroke="#0B5D3B" strokeWidth="3" />
          <path d={visualPath} fill="none" stroke="#C2410C" strokeWidth="3" strokeDasharray="6 4" />
        </svg>
        <p className="text-xs text-muted-foreground">
          Meta: <a className="underline" href={ARENA_SOURCES.plannedEnd.url}>{ARENA_SOURCES.plannedEnd.publisher}</a>
          {" · "}Entrega: <a className="underline" href={ARENA_SOURCES.delivery.url}>{ARENA_SOURCES.delivery.publisher}</a>
        </p>
      </section>

      {before && after ? (
        <BeforeAfter
          beforeSrc={`/obra/${before.file}`}
          afterSrc={`/obra/${after.file}`}
          beforeLabel={`${before.capture_date} · ${before.author}`}
          afterLabel={`${after.capture_date} · ${after.author}`}
        />
      ) : null}

      <section className="rounded-2xl bg-white p-4 ring-1 ring-border">
        <h2 className="font-heading text-lg font-semibold">Pendências lidas nas fotos</h2>
        <ul className="mt-3 divide-y divide-border">
          {PUNCH.map((item) => (
            <li key={item.id} className="grid gap-2 py-3 sm:grid-cols-[140px_1fr]">
              <div>
                <p className="text-sm font-medium">{item.status === "concluida" ? "Concluída" : "Aberta"}</p>
                <p className="text-xs text-muted-foreground">SLA de exemplo: {item.slaDays} dias</p>
              </div>
              <div>
                <p className="font-medium">{item.title}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{item.note}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.phase} · {item.assignee} · prazo contado de {item.openedOn}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Kpi({ title, value, source, href }: { title: string; value: string; source: string; href: string }) {
  return (
    <article className="rounded-2xl bg-white p-4 ring-1 ring-border">
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      <a className="mt-2 block text-xs text-primary underline" href={href}>{source}</a>
    </article>
  );
}

function Gauge({ percent }: { percent: number | null }) {
  const radius = 28;
  const circ = 2 * Math.PI * radius;
  const dash = percent == null ? 0 : (percent / 100) * circ;
  return (
    <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden>
      <circle cx="36" cy="36" r={radius} fill="none" stroke="#E7EEE9" strokeWidth="8" />
      <circle
        cx="36"
        cy="36"
        r={radius}
        fill="none"
        stroke="#0B5D3B"
        strokeWidth="8"
        strokeDasharray={`${dash} ${circ - dash}`}
        strokeLinecap="round"
        transform="rotate(-90 36 36)"
      />
      <text x="36" y="40" textAnchor="middle" fontSize="12" fill="#14241C">
        {percent == null ? "—" : `${percent}%`}
      </text>
    </svg>
  );
}
