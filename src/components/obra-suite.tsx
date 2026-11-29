"use client";

import { useMemo, useState } from "react";
import { formatWhen } from "@/lib/format";
import type { Bundle } from "@/lib/store";

const STAGES = ["Fundação", "Estrutura", "Alvenaria", "Acabamento"] as const;

const STATUS_LABEL = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  concluida: "Concluída",
} as const;

export function ObraSuite({
  bundle,
  imageUrl,
}: {
  bundle: Bundle;
  imageUrl: (id: string) => string;
}) {
  const tower = bundle.frames.find((frame) => frame.distanceM === 0) ?? bundle.frames[0];
  const comparable = bundle.campaigns.filter((campaign) =>
    bundle.frames.some(
      (frame) => frame.campaignId === campaign.id && tower && Math.abs(frame.lat - tower.lat) < 0.0008 && Math.abs(frame.lng - tower.lng) < 0.0008,
    ),
  );
  const [left, setLeft] = useState(comparable[0]?.id ?? "");
  const [right, setRight] = useState(comparable[comparable.length - 1]?.id ?? "");
  const [split, setSplit] = useState(56);
  const leftFrame = frameAt(bundle, left, tower);
  const rightFrame = frameAt(bundle, right, tower);

  const progress = useMemo(() => {
    return STAGES.map((stage) => {
      const items = bundle.pendencias.filter((item) => item.stage === stage);
      if (!items.length) return { stage, label: "Sem registro nesta demonstração", percent: null };
      const done = items.filter((item) => item.status === "concluida").length;
      return { stage, label: `${done} de ${items.length} concluída(s)`, percent: Math.round((done / items.length) * 100) };
    });
  }, [bundle.pendencias]);

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl border border-border bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold">Linha do tempo</h2>
            <p className="text-sm text-muted-foreground">O mesmo conjunto, em fotografias públicas de datas diferentes.</p>
          </div>
        </div>
        <ol className="mt-4 flex min-w-0 gap-2 overflow-x-auto pb-1">
          {bundle.campaigns.map((campaign, index) => (
            <li key={campaign.id} className="min-w-44 flex-1 rounded-lg bg-sand px-3 py-2">
              <p className="text-xs font-semibold text-primary">{String(index + 1).padStart(2, "0")}</p>
              <p className="text-sm font-medium">{campaign.name}</p>
              <p className="text-xs text-muted-foreground">{formatWhen(campaign.capturedAt)}</p>
            </li>
          ))}
        </ol>
      </section>

      {leftFrame && rightFrame ? (
        <section className="rounded-xl border border-border bg-white p-4">
          <h2 className="font-heading text-lg font-semibold">Antes e depois, no mesmo ponto</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Os dois quadros estão no edifício principal. Arraste para comparar.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CampaignSelect label="Antes" value={left} onChange={setLeft} campaigns={comparable} />
            <CampaignSelect label="Depois" value={right} onChange={setRight} campaigns={comparable} />
          </div>
          <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-xl bg-ink">
            <img src={imageUrl(rightFrame.id)} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <img
              src={imageUrl(leftFrame.id)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            />
            <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${split}%` }} />
          </div>
          <input
            className="mt-3 w-full accent-primary"
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(event) => setSplit(Number(event.target.value))}
            aria-label="Divisão entre antes e depois"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {credit(leftFrame)} · {credit(rightFrame)}
          </p>
        </section>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-white p-4">
          <h2 className="font-heading text-lg font-semibold">Avanço por etapa</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Exemplo de leitura desta demonstração. Não é medição de uma obra nem número de um contrato.
          </p>
          <ul className="mt-4 space-y-3">
            {progress.map((item) => (
              <li key={item.stage}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{item.stage}</span>
                  <span className="text-muted-foreground">{item.percent == null ? item.label : `${item.percent}% · exemplo`}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary" style={{ width: `${item.percent ?? 0}%` }} />
                </div>
                {item.percent != null ? <p className="mt-1 text-xs text-muted-foreground">{item.label}</p> : null}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-border bg-white p-4">
          <h2 className="font-heading text-lg font-semibold">Pendências</h2>
          <ul className="mt-3 divide-y divide-border">
            {bundle.pendencias.map((item) => (
              <li key={item.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-primary">{STATUS_LABEL[item.status]}</span>
                  <span className="text-sm font-medium">{item.title}</span>
                </div>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{item.note}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.stage} · {item.severity === "alta" ? "Alta" : item.severity === "media" ? "Média" : "Baixa"}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function frameAt(bundle: Bundle, campaignId: string, anchor: Bundle["frames"][number] | undefined) {
  if (!anchor) return null;
  return (
    bundle.frames.find(
      (frame) =>
        frame.campaignId === campaignId &&
        Math.abs(frame.lat - anchor.lat) < 0.0008 &&
        Math.abs(frame.lng - anchor.lng) < 0.0008,
    ) ?? null
  );
}

function credit(frame: Bundle["frames"][number]) {
  if (!frame.creditAuthor) return "";
  return `${frame.creditAuthor} · ${frame.creditLicense}`;
}

function CampaignSelect({
  label,
  value,
  onChange,
  campaigns,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  campaigns: Bundle["campaigns"];
}) {
  return (
    <label className="text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      <select className="h-10 rounded-lg border border-input bg-white px-2" value={value} onChange={(event) => onChange(event.target.value)}>
        {campaigns.map((campaign) => (
          <option key={campaign.id} value={campaign.id}>
            {campaign.name}
          </option>
        ))}
      </select>
    </label>
  );
}
