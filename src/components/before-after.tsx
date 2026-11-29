"use client";

import { useState } from "react";

export function BeforeAfter({
  beforeSrc,
  afterSrc,
  beforeLabel,
  afterLabel,
}: {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel: string;
  afterLabel: string;
}) {
  const [split, setSplit] = useState(52);
  return (
    <section className="rounded-2xl bg-white p-4 ring-1 ring-border">
      <h2 className="font-heading text-lg font-semibold">Antes e depois, no mesmo estádio</h2>
      <p className="mt-1 text-sm text-muted-foreground">Março de 2012 e abril de 2014. Coordenada do estádio, não um GPS de cada arquivo.</p>
      <div className="relative mt-3 aspect-[16/9] overflow-hidden rounded-xl bg-ink">
        <img src={afterSrc} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <img src={beforeSrc} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
      </div>
      <input className="mt-3 w-full accent-primary" type="range" min={0} max={100} value={split} onChange={(event) => setSplit(Number(event.target.value))} aria-label="Antes e depois" />
      <p className="text-xs text-muted-foreground">{beforeLabel} · {afterLabel}</p>
    </section>
  );
}
