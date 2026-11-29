"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapillaryView } from "./mapillary-view";
import { ObraSuite } from "./obra-suite";
import { PhotoMap } from "./photo-map";
import { VideoSync } from "./video-sync";
import { SketchImage, SketchToolbar } from "./photo-sketch";
import { ModuleIcon } from "./module-icon";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatCoord, formatMeters, formatWhen } from "@/lib/format";
import { geometryFromPerimeterFile, type GeoFeature } from "@/lib/geo";
import { GEOLAUDO_URL, MODULES, SEVERITIES, severityLabel, type Severity } from "@/lib/modules";
import type { Bundle } from "@/lib/store";
import { dateTimeValueToIso, localDateTimeValue, shapeComplete, SHAPE_LABELS, type Shape, type ShapeKind } from "@/lib/shapes";

const field =
  "h-10 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function Workspace({
  bundle,
  readOnly,
  origin,
  shareToken,
}: {
  bundle: Bundle;
  readOnly: boolean;
  origin: string;
  shareToken?: string | null;
}) {
  const router = useRouter();
  const token = shareToken ?? (readOnly ? bundle.shareToken : null);
  const [activeId, setActiveId] = useState(bundle.frames[0]?.id ?? "");
  const [campaignFilter, setCampaignFilter] = useState("all");
  const [category, setCategory] = useState(MODULES[bundle.inspection.module].categories[0]);
  const [severity, setSeverity] = useState<Severity>("media");
  const [note, setNote] = useState("");
  const [shape, setShape] = useState<Shape | null>(null);
  const [tool, setTool] = useState<ShapeKind | null>(null);
  const [observedAt, setObservedAt] = useState(() => localDateTimeValue());
  const setPin = (value: null) => {
    setShape(value);
  };
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState(bundle.shareToken ? `${origin}/s/${bundle.shareToken}` : "");
  const [drawing, setDrawing] = useState(false);
  const [vertices, setVertices] = useState<{ lat: number; lng: number }[]>([]);
  const [compareAt, setCompareAt] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [view, setView] = useState<"street" | "foto">("street");
  const [between, setBetween] = useState<string | null>(null);

  const moduleInfo = MODULES[bundle.inspection.module];
  const filtered = useMemo(
    () => bundle.frames.filter((frame) => campaignFilter === "all" || frame.campaignId === campaignFilter),
    [bundle.frames, campaignFilter],
  );
  const active = filtered.find((frame) => frame.id === activeId) ?? filtered[0] ?? null;
  const activeIndex = active ? filtered.findIndex((frame) => frame.id === active.id) : -1;
  const observations = active
    ? bundle.observations.filter((item) => item.frameId === active.id)
    : [];
  const streetId = active?.mapillaryImageId ?? null;
  const street = view === "street" && Boolean(streetId);
  const onStreetMove = useCallback(
    (imageId: string) => {
      const frame = filtered.find((item) => item.mapillaryImageId === imageId);
      if (frame) {
        setBetween(null);
        setActiveId(frame.id);
        setPin(null);
      } else {
        setBetween(imageId);
      }
    },
    [filtered],
  );
  const maxDistance = Math.max(1, ...bundle.frames.map((frame) => frame.distanceM));

  function imageUrl(id: string) {
    return token ? `/api/frames/${id}/image?share=${encodeURIComponent(token)}` : `/api/frames/${id}/image`;
  }

  function go(step: number) {
    if (!filtered.length || activeIndex < 0) return;
    const next = filtered[(activeIndex + step + filtered.length) % filtered.length];
    setActiveId(next.id);
    setBetween(null);
    setPin(null);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      // Dentro do visor Street View as setas do teclado andam pela sequência do próprio visor.
      if (target?.closest?.("[data-street-view]")) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(-1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const colorOf = (campaignId: string) =>
    bundle.campaigns.find((campaign) => campaign.id === campaignId)?.color ?? "#0B5D3B";

  async function saveObservation() {
    if (!active || readOnly) return;
    setBusy(true);
    setError("");
    const response = await fetch(`/api/frames/${active.id}/observations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category,
        severity,
        note,
        shape: shapeComplete(shape) ? shape : null,
        observedAt: dateTimeValueToIso(observedAt),
      }),
    });
    setBusy(false);
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Não foi possível salvar a observação.");
      return;
    }
    setNote("");
    setShape(null);
    setTool(null);
    setObservedAt(localDateTimeValue());
    setMessage("Observação registrada.");
    router.refresh();
  }

  async function removeObservation(id: string) {
    if (readOnly) return;
    const response = await fetch(`/api/observations/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Não foi possível apagar a observação.");
      return;
    }
    router.refresh();
  }

  async function openShare() {
    setShareOpen(true);
    if (shareUrl) return;
    const response = await fetch(`/api/inspections/${bundle.inspection.id}/share`, { method: "POST" });
    const body = (await response.json()) as { token?: string; error?: string };
    if (!response.ok || !body.token) {
      setError(body.error ?? "Não foi possível gerar o link.");
      return;
    }
    setShareUrl(`${window.location.origin}/s/${body.token}`);
    router.refresh();
  }

  async function savePerimeter(feature: GeoFeature | null) {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/inspections/${bundle.inspection.id}/perimeter`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ geometry: feature }),
    });
    setBusy(false);
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Não foi possível salvar o perímetro.");
      return;
    }
    setDrawing(false);
    setVertices([]);
    setMessage(feature ? "Perímetro atualizado." : "Perímetro removido.");
    router.refresh();
  }

  async function onPerimeterFile(file: File) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const feature = geometryFromPerimeterFile(file.name, bytes);
      await savePerimeter(feature);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Arquivo de perímetro inválido.");
    }
  }

  const inside = bundle.frames.filter((frame) => frame.inside === true).length;
  const outside = bundle.frames.filter((frame) => frame.inside === false).length;
  const reportHref = readOnly
    ? `/s/${token}/relatorio`
    : `/app/inspecao/${bundle.inspection.id}/relatorio`;
  const exportBase = `/api/inspections/${bundle.inspection.id}/export`;
  const shareQuery = token ? `&share=${encodeURIComponent(token)}` : "";

  const [campaignA, campaignB] = bundle.campaigns;
  const nearest = (campaignId: string | undefined) => {
    const list = bundle.frames.filter((frame) => frame.campaignId === campaignId);
    if (!list.length) return null;
    return list.reduce((best, frame) =>
      Math.abs(frame.distanceM - compareAt) < Math.abs(best.distanceM - compareAt) ? frame : best,
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge>
              <ModuleIcon id={bundle.inspection.module} className="size-3.5" />
              {moduleInfo.title}
            </Badge>
            {bundle.inspection.isDemo ? <Badge variant="secondary">Demonstração</Badge> : null}
            {readOnly ? <Badge variant="outline">Somente leitura</Badge> : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{bundle.inspection.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[bundle.inspection.client, bundle.inspection.location].filter(Boolean).join(" · ") || "Sem cliente informado"}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {readOnly ? null : (
            <Link href={`/app/inspecao/${bundle.inspection.id}/captura`} className={buttonVariants({ className: "h-10 px-3" })}>
              Nova campanha
            </Link>
          )}
          <a
            href={`/api/inspections/${bundle.inspection.id}/pdf${token ? `?share=${encodeURIComponent(token)}` : ""}`}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ className: "h-10 px-3" })}
            data-pdf-button
          >
            Gerar PDF (prévia do relatório)
          </a>
          <Link href={reportHref} className={buttonVariants({ variant: "outline", className: "h-10" })}>
            Relatório
          </Link>
          <Button variant="outline" className="h-10" onClick={() => void openShare()}>
            Compartilhar
          </Button>
        </div>
      </div>

      {bundle.inspection.isDemo ? (
        <p className="rounded-lg border border-amber-200 bg-sand px-3 py-2 text-sm text-amber-950">
          Demonstração com fotografias de licença aberta. Não é uma vistoria contratada. O crédito de cada foto aparece no visor.
        </p>
      ) : null}
      {bundle.inspection.description ? (
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">{bundle.inspection.description}</p>
      ) : null}
      {message ? <p className="text-sm text-primary">{message}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {bundle.inspection.module === "obra" && bundle.frames.length > 0 ? (
        <ObraSuite bundle={bundle} imageUrl={imageUrl} />
      ) : null}

      {bundle.inspection.module === "rural" ? (
        <section className="grid gap-3 rounded-xl border border-border bg-white p-4 md:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="font-heading text-lg font-semibold">Perímetro do imóvel</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {bundle.inspection.perimeter
                ? `${inside} ${inside === 1 ? "foto dentro" : "fotos dentro"} e ${outside} fora do perímetro.`
                : "Envie o perímetro do CAR em KML, KMZ, GeoJSON ou ZIP de shapefile, ou desenhe no mapa."}
            </p>
            <p className="mt-2 text-sm">
              <a className="font-medium text-primary underline-offset-2 hover:underline" href={GEOLAUDO_URL} target="_blank" rel="noreferrer">
                Abrir o GeoLaudo Rural
              </a>
              <span className="text-muted-foreground"> para o laudo de crédito. Este anexo não substitui o laudo.</span>
            </p>
          </div>
          {readOnly ? null : (
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              <label className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-input bg-white px-3 text-sm">
                Enviar perímetro
                <input
                  className="sr-only"
                  type="file"
                  accept=".kml,.kmz,.geojson,.json,.zip,.shp"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void onPerimeterFile(file);
                    event.target.value = "";
                  }}
                />
              </label>
              <Button
                variant={drawing ? "secondary" : "outline"}
                className="h-10"
                onClick={() => {
                  setDrawing((value) => !value);
                  setVertices([]);
                }}
              >
                {drawing ? "Cancelar desenho" : "Desenhar"}
              </Button>
              {drawing ? (
                <Button
                  className="h-10"
                  disabled={vertices.length < 3 || busy}
                  onClick={() => {
                    const ring: [number, number][] = vertices.map((vertex) => [vertex.lng, vertex.lat]);
                    ring.push([vertices[0].lng, vertices[0].lat]);
                    void savePerimeter({
                      type: "Feature",
                      properties: {},
                      geometry: { type: "Polygon", coordinates: [ring] },
                    });
                  }}
                >
                  Fechar perímetro
                </Button>
              ) : null}
              {bundle.inspection.perimeter ? (
                <Button variant="ghost" className="h-10" onClick={() => void savePerimeter(null)}>
                  Limpar
                </Button>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {bundle.campaigns.some((campaign) => campaign.video) ? (
        <VideoSync
          bundle={bundle}
          token={token}
          activeFrameId={active?.id ?? null}
          onFrame={(id) => {
            setActiveId(id);
            setBetween(null);
            setPin(null);
            if (campaignFilter !== "all") setCampaignFilter("all");
          }}
        />
      ) : null}

      {bundle.frames.length === 0 && !bundle.campaigns.some((campaign) => campaign.track) ? (
        <section className="rounded-xl border border-dashed border-border bg-white px-6 py-16 text-center">
          <h2 className="text-xl font-semibold">Nenhum quadro ainda</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            Envie um vídeo com a trilha GPS, fotos com EXIF ou capture direto no celular.
          </p>
          {readOnly ? null : (
            <Link href={`/app/inspecao/${bundle.inspection.id}/captura`} className={`${buttonVariants({ className: "mt-5 h-10" })}`}>
              Ir para a captura
            </Link>
          )}
        </section>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)]">
            <div className="relative z-0 h-[min(62vh,560px)] min-h-72 overflow-hidden rounded-xl border border-border bg-muted">
              <PhotoMap
                frames={bundle.frames.map((frame) => ({
                  id: frame.id,
                  lat: frame.lat,
                  lng: frame.lng,
                  color: colorOf(frame.campaignId),
                  highlighted: frame.id === active?.id,
                  dimmed: campaignFilter !== "all" && frame.campaignId !== campaignFilter,
                  severity: maxSeverity(bundle.observations.filter((item) => item.frameId === frame.id).map((item) => item.severity)),
                }))}
                tracks={bundle.campaigns
                  .filter((campaign) => campaign.track)
                  .map((campaign) => ({
                    id: campaign.id,
                    color: campaign.color,
                    coordinates: campaign.track?.coordinates ?? [],
                  }))}
                perimeter={bundle.inspection.perimeter}
                drawVertices={drawing ? vertices : []}
                onSelect={(id) => {
                  setActiveId(id);
                  setPin(null);
                  const frame = bundle.frames.find((item) => item.id === id);
                  if (frame && campaignFilter !== "all" && frame.campaignId !== campaignFilter) {
                    setCampaignFilter("all");
                  }
                }}
                onMapClick={
                  drawing
                    ? (lat, lng) => setVertices((current) => [...current, { lat, lng }])
                    : undefined
                }
              />
            </div>
            <section className="flex min-w-0 flex-col gap-3">
              {active ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">
                        Quadro {active.seq} de {filtered.length}
                        <span className="text-muted-foreground"> · {formatMeters(active.distanceM)}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {bundle.campaigns.find((item) => item.id === active.campaignId)?.name} · {formatWhen(active.capturedAt)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" className="h-10" onClick={() => go(-1)} aria-label="Quadro anterior">
                        Anterior
                      </Button>
                      <Button variant="outline" className="h-10" onClick={() => go(1)} aria-label="Próximo quadro">
                        Próximo
                      </Button>
                      <Button variant="outline" className="h-10" onClick={() => setFullscreen(true)}>
                        Tela cheia
                      </Button>
                    </div>
                  </div>
                  {streetId ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <div className="inline-flex rounded-lg border border-border p-0.5">
                        <button
                          type="button"
                          onClick={() => setView("street")}
                          className={`rounded-md px-3 py-1.5 ${street ? "bg-primary text-white" : ""}`}
                        >
                          Street View
                        </button>
                        <button
                          type="button"
                          onClick={() => setView("foto")}
                          className={`rounded-md px-3 py-1.5 ${!street ? "bg-primary text-white" : ""}`}
                        >
                          Foto
                        </button>
                      </div>
                      <span className="text-muted-foreground">
                        {street
                          ? "Arraste a foto e use as setas dentro dela para andar pela rua."
                          : "Foto guardada na vistoria; desenhe nela pela nova observação."}
                      </span>
                    </div>
                  ) : null}
                  {street && streetId ? (
                    <MapillaryView
                      imageId={streetId}
                      onMove={onStreetMove}
                      className="h-[min(58vh,520px)] min-h-72 w-full overflow-hidden rounded-xl border border-border bg-ink"
                      fallback={
                        <div className="overflow-hidden rounded-xl border border-border bg-ink">
                          <img src={imageUrl(active.id)} alt={`Quadro ${active.seq}`} className="mx-auto max-h-[58vh] w-full object-contain" />
                        </div>
                      }
                    />
                  ) : null}
                  {street && between ? (
                    <p className="text-xs text-muted-foreground">
                      Imagem intermediária da sequência no Mapillary (entre os quadros guardados).{" "}
                      <a className="underline" href={`https://www.mapillary.com/app/?pKey=${between}`} target="_blank" rel="noreferrer">
                        ver no Mapillary
                      </a>
                    </p>
                  ) : null}
                  <div className={`relative overflow-hidden rounded-xl border border-border bg-ink ${street ? "hidden" : ""}`}>
                    <SketchImage
                      src={imageUrl(active.id)}
                      alt={`Quadro ${active.seq}`}
                      className="h-[min(58vh,520px)] min-h-64 w-full"
                      items={observations
                        .filter((item) => item.shape)
                        .map((item) => ({
                          id: item.id,
                          shape: item.shape as Shape,
                          color: item.severity === "alta" ? "#9b2c2c" : item.severity === "media" ? "#b45309" : "#0b5d3b",
                          title: `${item.category}: ${item.note}`,
                        }))}
                      draft={shape}
                      tool={readOnly ? null : tool}
                      onDraftChange={setShape}
                    />
                  </div>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {formatCoord(active.lat, active.lng)}
                    {active.altitude != null ? ` · altitude ${active.altitude.toFixed(0)} m` : ""}
                    {active.heading != null ? ` · direção ${Math.round(active.heading)}°` : ""}
                    {active.inside == null ? "" : active.inside ? " · dentro do perímetro" : " · fora do perímetro"}
                    {readOnly ? "" : " · use Ponto, Linha ou Polígono na nova observação para desenhar na foto."}
                    {" "}Setas do teclado mudam o quadro.
                  </p>
                  {active.creditAuthor ? (
                    <p className="text-xs leading-5 text-muted-foreground">
                      Foto: {active.creditAuthor} · {active.creditLicense}
                      {active.creditUrl ? (
                        <>
                          {" "}
                          · <a className="underline" href={active.creditUrl} target="_blank" rel="noreferrer">origem</a>
                        </>
                      ) : null}
                      {(() => {
                        const sequence = bundle.campaigns.find((item) => item.id === active.campaignId)?.mapillarySequenceId;
                        return sequence ? (
                          <>
                            {" "}
                            · sequência{" "}
                            <a className="underline" href={`https://www.mapillary.com/app/?pKey=${active.mapillaryImageId ?? ""}&focus=photo`} target="_blank" rel="noreferrer">
                              {sequence}
                            </a>
                          </>
                        ) : null;
                      })()}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhum quadro neste filtro.</p>
              )}
            </section>
          </div>

          <div className="no-print flex min-w-0 gap-2 overflow-x-auto pb-1">
            <FilterChip active={campaignFilter === "all"} onClick={() => setCampaignFilter("all")}>
              Todas as campanhas
            </FilterChip>
            {bundle.campaigns.map((campaign) => (
              <FilterChip
                key={campaign.id}
                active={campaignFilter === campaign.id}
                onClick={() => setCampaignFilter(campaign.id)}
              >
                <span className="size-2 rounded-full" style={{ background: campaign.color }} />
                {campaign.name}
              </FilterChip>
            ))}
          </div>
          <div className="no-print flex min-w-0 gap-2 overflow-x-auto pb-1">
            {filtered.map((frame) => (
              <button
                key={frame.id}
                type="button"
                onClick={() => {
                  setActiveId(frame.id);
                  setPin(null);
                }}
                className={`shrink-0 overflow-hidden rounded-lg border ${frame.id === active?.id ? "border-primary" : "border-border"}`}
              >
                <img src={imageUrl(frame.id)} alt="" className="h-16 w-24 object-cover" />
              </button>
            ))}
          </div>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="rounded-xl border border-border bg-white p-4">
              <h2 className="font-heading text-lg font-semibold">Observações</h2>
              <ul className="mt-3 divide-y divide-border">
                {bundle.observations.length === 0 ? (
                  <li className="py-6 text-sm text-muted-foreground">Nenhuma observação ainda.</li>
                ) : (
                  bundle.observations.map((item) => {
                    const frame = bundle.frames.find((candidate) => candidate.id === item.frameId);
                    const campaign = bundle.campaigns.find((candidate) => candidate.id === frame?.campaignId);
                    return (
                      <li key={item.id} className="flex items-start gap-3 py-3">
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => frame && setActiveId(frame.id)}>
                          <span className="flex flex-wrap items-center gap-2">
                            <SeverityBadge severity={item.severity} />
                            <span className="font-medium">{item.category}</span>
                          </span>
                          <span className="mt-1 block text-sm leading-6">{item.note || "Sem nota."}</span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {campaign?.name} · quadro {frame?.seq} · {formatWhen(item.observedAt ?? item.createdAt)}
                            {item.shape ? ` · ${SHAPE_LABELS[item.shape.kind].toLowerCase()} na foto` : ""}
                          </span>
                        </button>
                        {readOnly ? null : (
                          <Button variant="ghost" size="sm" onClick={() => void removeObservation(item.id)}>
                            Apagar
                          </Button>
                        )}
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
            {readOnly ? (
              <aside className="rounded-xl border border-border bg-sand p-4 text-sm leading-6">
                Este link é somente leitura. Observações e campanhas novas ficam com quem opera a vistoria.
              </aside>
            ) : (
              <form
                className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveObservation();
                }}
              >
                <h2 className="font-heading text-lg font-semibold">Nova observação</h2>
                <label className="text-sm font-medium" htmlFor="categoria">Categoria</label>
                <select id="categoria" className={field} value={category} onChange={(event) => setCategory(event.target.value)}>
                  {moduleInfo.categories.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
                <div className="flex gap-2">
                  {SEVERITIES.map((item) => (
                    <Button
                      key={item.id}
                      type="button"
                      variant={severity === item.id ? "default" : "outline"}
                      className="h-10 flex-1"
                      onClick={() => setSeverity(item.id)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
                <div className="rounded-lg border border-dashed border-border p-3">
                  <p className="mb-2 text-sm font-medium">Marcar na foto</p>
                  <SketchToolbar
                    tool={tool}
                    onTool={(next) => {
                      setTool(next);
                      if (next) setView("foto");
                    }}
                    draft={shape}
                    onDraftChange={setShape}
                  />
                </div>
                <label className="text-sm font-medium" htmlFor="observado-em">Data e hora</label>
                <input
                  id="observado-em"
                  type="datetime-local"
                  className={field}
                  value={observedAt}
                  onChange={(event) => setObservedAt(event.target.value)}
                  data-observed-at
                />
                <Textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="O que foi visto neste quadro"
                  maxLength={2000}
                />
                <Button type="submit" className="h-10" disabled={!active || busy}>
                  Salvar observação
                </Button>
              </form>
            )}
          </section>

          {bundle.campaigns.length >= 2 && campaignA && campaignB ? (
            <section className="rounded-xl border border-border bg-white p-4">
              <h2 className="font-heading text-lg font-semibold">Comparar campanhas</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                O mesmo ponto da trilha, em datas diferentes. Arraste para caminhar os dois registros juntos.
              </p>
              <input
                className="mt-4 w-full accent-primary"
                type="range"
                min={0}
                max={Math.round(maxDistance)}
                value={Math.round(compareAt)}
                onChange={(event) => setCompareAt(Number(event.target.value))}
                aria-label="Distância ao longo da trilha"
              />
              <p className="mt-1 text-xs text-muted-foreground">{formatMeters(compareAt)} ao longo da trilha</p>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {[campaignA, campaignB].map((campaign) => {
                  const frame = nearest(campaign.id);
                  return (
                    <figure key={campaign.id} className="overflow-hidden rounded-lg border border-border">
                      {frame ? (
                        <button type="button" className="block w-full" onClick={() => setActiveId(frame.id)}>
                          <img src={imageUrl(frame.id)} alt="" className="aspect-video w-full object-cover" />
                        </button>
                      ) : (
                        <div className="grid aspect-video place-items-center text-sm text-muted-foreground">Sem quadro</div>
                      )}
                      <figcaption className="px-3 py-2 text-sm">
                        <span className="font-medium">{campaign.name}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{formatWhen(campaign.capturedAt)}</span>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </section>
          ) : null}
        </>
      )}

      <section className="no-print flex flex-wrap gap-2 text-sm">
        <a className={linkClass} href={`${exportBase}?format=geojson${shareQuery}`}>GeoJSON</a>
        <a className={linkClass} href={`${exportBase}?format=kml${shareQuery}`}>KML</a>
        <a className={linkClass} href={`${exportBase}?format=csv${shareQuery}`}>CSV</a>
        <Link className={linkClass} href={reportHref}>Relatório para impressão</Link>
      </section>

      {readOnly ? null : (
        <details className="rounded-xl border border-border bg-white p-4">
          <summary className="cursor-pointer font-medium">Dados da vistoria</summary>
          <InspectionEditor bundle={bundle} />
        </details>
      )}

      {fullscreen && active ? (
        <div className="fixed inset-0 z-[80] flex flex-col bg-ink text-white">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm">Quadro {active.seq} · {bundle.campaigns.find((item) => item.id === active.campaignId)?.name}</p>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => go(-1)}>Anterior</Button>
              <Button variant="secondary" onClick={() => go(1)}>Próximo</Button>
              <Button variant="outline" className="border-white/30 text-white" onClick={() => setFullscreen(false)}>Fechar</Button>
            </div>
          </div>
          <img src={imageUrl(active.id)} alt="" className="min-h-0 flex-1 object-contain" />
          {active.creditAuthor ? (
            <p className="px-4 py-3 text-xs text-white/80">Foto: {active.creditAuthor} · {active.creditLicense}</p>
          ) : null}
        </div>
      ) : null}

      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Link público</DialogTitle>
            <DialogDescription>
              Quem receber este endereço vê o mapa, as fotos, as observações e os arquivos, sem editar.
            </DialogDescription>
          </DialogHeader>
          <Input readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} />
          <Button
            className="h-10"
            onClick={async () => {
              await navigator.clipboard.writeText(shareUrl);
              setMessage("Link copiado.");
            }}
            disabled={!shareUrl}
          >
            Copiar link
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const linkClass =
  "inline-flex h-9 items-center rounded-lg border border-border bg-white px-3 text-sm hover:bg-muted";

function maxSeverity(values: string[]): "alta" | "media" | "baixa" | null {
  if (values.includes("alta")) return "alta";
  if (values.includes("media")) return "media";
  if (values.includes("baixa")) return "baixa";
  return null;
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-white"}`}
    >
      {children}
    </button>
  );
}

function SeverityBadge({ severity }: { severity: Severity }) {
  const tone =
    severity === "alta"
      ? "bg-red-50 text-red-800"
      : severity === "media"
        ? "bg-amber-50 text-amber-900"
        : "bg-secondary text-primary";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{severityLabel(severity)}</span>;
}

function InspectionEditor({ bundle }: { bundle: Bundle }) {
  const router = useRouter();
  const [title, setTitle] = useState(bundle.inspection.title);
  const [client, setClient] = useState(bundle.inspection.client);
  const [location, setLocation] = useState(bundle.inspection.location);
  const [description, setDescription] = useState(bundle.inspection.description);
  const [error, setError] = useState("");

  return (
    <form
      className="mt-4 grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const response = await fetch(`/api/inspections/${bundle.inspection.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title, client, location, description }),
        });
        if (!response.ok) {
          setError("Não foi possível salvar.");
          return;
        }
        router.refresh();
      }}
    >
      <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Título" className="h-10" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input value={client} onChange={(event) => setClient(event.target.value)} aria-label="Cliente" placeholder="Cliente" className="h-10" />
        <Input value={location} onChange={(event) => setLocation(event.target.value)} aria-label="Local" placeholder="Local" className="h-10" />
      </div>
      <Textarea value={description} onChange={(event) => setDescription(event.target.value)} aria-label="Descrição" />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-10">Salvar dados</Button>
        <Button
          type="button"
          variant="destructive"
          className="h-10"
          onClick={async () => {
            if (!window.confirm("Apagar esta vistoria e todos os quadros?")) return;
            const response = await fetch(`/api/inspections/${bundle.inspection.id}`, { method: "DELETE" });
            if (response.ok) router.push("/app");
          }}
        >
          Apagar vistoria
        </Button>
      </div>
    </form>
  );
}
