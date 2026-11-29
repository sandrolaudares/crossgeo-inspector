"use client";

import { useMemo, useState } from "react";
import sequencesFile from "@/data/sequences.json";
import { StreetViewer, type SeqAnnotation } from "./street-viewer";

type CatalogAnnotation = SeqAnnotation & { sequenceId: string };

const sequences = sequencesFile.sequences;

export function InfraStudio({ annotations }: { annotations: CatalogAnnotation[] }) {
  const [sequenceId, setSequenceId] = useState(sequences[0].sequence);
  const sequence = sequences.find((item) => item.sequence === sequenceId) ?? sequences[0];
  const frames = useMemo(
    () =>
      sequence.samples.map((sample, index) => ({
        id: sample.id,
        src: sample.path,
        lat: sample.lonlat[1],
        lng: sample.lonlat[0],
        label: `${sequence.place} · ${sample.captured_at} · quadro ${index + 1} de ${sequence.image_count}`,
        credit: `Imagem pública Mapillary · CC BY-SA 4.0 · ${sequence.creator_username}`,
      })),
    [sequence],
  );
  const initial = annotations
    .filter((item) => item.sequenceId === sequence.sequence)
    .map(({ sequenceId: _sequenceId, ...item }) => item);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <a
          href={`/api/inspections/demo-infra/pdf?sequence=${encodeURIComponent(sequence.sequence)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white"
          data-pdf-button
        >
          Gerar PDF (prévia do relatório)
        </a>
      </div>
      <div className="flex min-w-0 gap-2 overflow-x-auto">
        {sequences.map((item) => (
          <button
            key={item.sequence}
            type="button"
            onClick={() => setSequenceId(item.sequence)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-left text-xs ${item.sequence === sequence.sequence ? "border-primary bg-primary text-white" : "border-border bg-white"}`}
          >
            {item.place}
            <span className="block opacity-80">{item.date_range[0]}</span>
          </button>
        ))}
      </div>
      <StreetViewer
        key={sequence.sequence}
        title="Inspeção de infraestrutura — mineração"
        disclaimer={`Pré-visualização local em ${sequence.place}, no complexo ${sequence.company_site}, capturada em ${sequence.date_range[0]} por ${sequence.creator_username}. Imagem pública do Mapillary, licença CC BY-SA 4.0. Demonstração, sem vínculo com Vale ou Samarco e sem ser uma inspeção contratada. A sequência completa tem ${sequence.image_count} imagens; aqui estão ${sequence.samples.length} amostras. O visor 360° abre quando MAPILLARY_TOKEN está configurado.`}
        frames={frames}
        pano={false}
        initialAnnotations={initial}
        persist={{ scope: "mapillary", sequenceId: sequence.sequence, inspectionId: "demo-infra" }}
      />
      <p className="text-xs text-muted-foreground">
        Exportar anotações:{" "}
        <a className="underline" download href={"/api/inspections/demo-infra/export?format=geojson"}>GeoJSON</a>
        {" · "}
        <a className="underline" download href={"/api/inspections/demo-infra/export?format=kml"}>KML</a>
        {" · "}
        <a className="underline" download href={"/api/inspections/demo-infra/export?format=csv"}>CSV</a>
        {" · "}
        <a className="underline" href={"/app/inspecao/demo-infra/relatorio"}>PDF</a>
      </p>
    </div>
  );
}
