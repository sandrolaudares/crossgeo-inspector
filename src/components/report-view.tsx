import { PrintButton } from "./print-button";
import { Logo } from "./logo";
import { formatCoord, formatDay, formatMeters, formatWhen } from "@/lib/format";
import { mapSnapshotSvg } from "@/lib/exporters";
import { GEOLAUDO_URL, MODULES, severityLabel } from "@/lib/modules";
import type { Bundle } from "@/lib/store";

export function ReportView({ bundle, shareToken }: { bundle: Bundle; shareToken?: string | null }) {
  const moduleInfo = MODULES[bundle.inspection.module];
  const rural = bundle.inspection.module === "rural";
  const inside = bundle.frames.filter((frame) => frame.inside === true).length;
  const outside = bundle.frames.filter((frame) => frame.inside === false).length;
  const imageSrc = (id: string) =>
    shareToken ? `/api/frames/${id}/image?share=${encodeURIComponent(shareToken)}` : `/api/frames/${id}/image`;

  return (
    <article className="report-sheet mx-auto w-full max-w-4xl bg-white px-4 py-8 sm:px-8">
      {bundle.inspection.module === "obra" ? (
        <section className="report-block mb-8 overflow-hidden rounded-xl bg-ink text-white">
          <img src="/fotos/cidade-admin-2009-estrutura.jpg" alt="" className="h-64 w-full object-cover opacity-90" />
          <div className="px-6 py-6">
            <p className="text-xs tracking-wide text-white/70 uppercase">CROSSGEO LTDA · Demonstração</p>
            <h1 className="mt-2 text-3xl font-semibold">Relatório de acompanhamento de obra</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/80">{bundle.inspection.title}. Fotografias públicas do mesmo conjunto, em datas diferentes.</p>
          </div>
        </section>
      ) : null}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <Logo />
          <p className="mt-3 text-xs tracking-wide text-muted-foreground uppercase">CROSSGEO LTDA · Belo Horizonte, MG</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            {rural ? "Anexo de vistoria de campo" : "Relatório de vistoria"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{moduleInfo.title}</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <a
            href={`/api/inspections/${bundle.inspection.id}/pdf${shareToken ? `?share=${encodeURIComponent(shareToken)}` : ""}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center rounded-lg border border-input bg-white px-3 text-sm font-medium"
            data-pdf-button
          >
            Gerar PDF (prévia do relatório)
          </a>
          <PrintButton />
        </div>
      </header>

      <section className="mt-6 grid gap-2 text-sm sm:grid-cols-2">
        <p><span className="text-muted-foreground">Vistoria. </span>{bundle.inspection.title}</p>
        <p><span className="text-muted-foreground">Cliente. </span>{bundle.inspection.client || "—"}</p>
        <p><span className="text-muted-foreground">Local. </span>{bundle.inspection.location || "—"}</p>
        <p><span className="text-muted-foreground">Emitido em. </span>{formatDay(new Date().toISOString())}</p>
      </section>
      {bundle.inspection.description ? (
        <p className="mt-4 text-sm leading-6">{bundle.inspection.description}</p>
      ) : null}
      {bundle.inspection.isDemo ? (
        <p className="mt-4 rounded-lg bg-sand px-3 py-2 text-sm">
          Demonstração com fotografias de licença aberta. Não é evidência contratada de uma obra, via ou imóvel.
        </p>
      ) : null}
      {rural ? (
        <section className="mt-5 rounded-lg border border-border p-4 text-sm leading-6">
          <p>
            {bundle.inspection.perimeter
              ? `${inside} foto(s) dentro do perímetro e ${outside} fora.`
              : "Perímetro do imóvel ainda não informado."}
          </p>
          <p className="mt-2">
            Documento complementar ao GeoLaudo Rural. Não substitui o laudo de crédito.{" "}
            <a href={GEOLAUDO_URL}>Abrir o GeoLaudo Rural</a>.
          </p>
        </section>
      ) : null}

      <h2 className="mt-8 text-xl font-semibold">Mapa esquemático</h2>
      <div
        className="report-block mt-3 overflow-hidden rounded-lg border border-border"
        dangerouslySetInnerHTML={{ __html: mapSnapshotSvg(bundle) }}
      />

      {bundle.inspection.module === "obra" ? (
        <>
          <h2 className="mt-8 text-xl font-semibold">Checklist de pendências</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Etapa</th>
                  <th className="py-2 pr-3 font-medium">Pendência</th>
                  <th className="py-2 pr-3 font-medium">Severidade</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Leitura</th>
                </tr>
              </thead>
              <tbody>
                {bundle.pendencias.map((item) => (
                  <tr key={item.id} className="border-b border-border align-top">
                    <td className="py-2 pr-3">{item.stage}</td>
                    <td className="py-2 pr-3">{item.title}</td>
                    <td className="py-2 pr-3">{severityLabel(item.severity)}</td>
                    <td className="py-2 pr-3">{item.status === "concluida" ? "Concluída" : item.status === "em_andamento" ? "Em andamento" : "Aberta"}</td>
                    <td className="py-2">{item.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Fundação e alvenaria não têm fotografia neste conjunto. O painel de avanço da tela é um exemplo de leitura, não uma medição.
          </p>
        </>
      ) : null}

      <h2 className="mt-8 text-xl font-semibold">Observações</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Campanha</th>
              <th className="py-2 pr-3 font-medium">Quadro</th>
              <th className="py-2 pr-3 font-medium">Categoria</th>
              <th className="py-2 pr-3 font-medium">Severidade</th>
              <th className="py-2 font-medium">Nota</th>
            </tr>
          </thead>
          <tbody>
            {bundle.observations.length === 0 ? (
              <tr>
                <td className="py-3 text-muted-foreground" colSpan={5}>Nenhuma observação registrada.</td>
              </tr>
            ) : (
              bundle.observations.map((item) => {
                const frame = bundle.frames.find((candidate) => candidate.id === item.frameId);
                const campaign = bundle.campaigns.find((candidate) => candidate.id === frame?.campaignId);
                return (
                  <tr key={item.id} className="border-b border-border align-top">
                    <td className="py-2 pr-3">{campaign?.name}</td>
                    <td className="py-2 pr-3">{frame?.seq}</td>
                    <td className="py-2 pr-3">{item.category}</td>
                    <td className="py-2 pr-3">{severityLabel(item.severity)}</td>
                    <td className="py-2">{item.note || "—"}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {bundle.campaigns.map((campaign) => {
        const frames = bundle.frames.filter((frame) => frame.campaignId === campaign.id);
        return (
          <section key={campaign.id} className="mt-8">
            <h2 className="text-xl font-semibold">{campaign.name}</h2>
            <p className="text-sm text-muted-foreground">{formatDay(campaign.capturedAt)} · {frames.length} quadros</p>
            <div className="mt-4 grid gap-4">
              {frames.map((frame) => {
                const notes = bundle.observations.filter((item) => item.frameId === frame.id);
                return (
                  <figure key={frame.id} className="report-block overflow-hidden rounded-lg border border-border">
                    <img src={imageSrc(frame.id)} alt={`Quadro ${frame.seq}`} className="max-h-80 w-full object-contain bg-muted" />
                    <figcaption className="space-y-1 px-3 py-3 text-sm">
                      <p className="font-medium">Quadro {frame.seq} · {formatWhen(frame.capturedAt)} · {formatMeters(frame.distanceM)}</p>
                      <p>{formatCoord(frame.lat, frame.lng)}{frame.altitude != null ? ` · ${frame.altitude.toFixed(0)} m` : ""}</p>
                      {frame.inside == null ? null : (
                        <p>{frame.inside ? "Dentro do perímetro." : "Fora do perímetro."}</p>
                      )}
                      {frame.creditAuthor ? (
                        <p>Foto: {frame.creditAuthor} · {frame.creditLicense}{frame.creditUrl ? ` · ${frame.creditUrl}` : ""}</p>
                      ) : null}
                      {notes.length ? (
                        <ul className="list-disc pl-4">
                          {notes.map((note) => (
                            <li key={note.id}>
                              {note.category} ({severityLabel(note.severity)}){note.note ? ` — ${note.note}` : ""}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </section>
        );
      })}

      <footer className="mt-10 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        CrossGeo Inspector · CROSSGEO LTDA · Belo Horizonte, MG · suporte@crossgeo.com.br
      </footer>
    </article>
  );
}
