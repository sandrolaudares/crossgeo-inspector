"use client";

import { useEffect, useRef, useState } from "react";
import { PhotoMap } from "./photo-map";
import { SketchImage, SketchToolbar, type SketchItem } from "./photo-sketch";
import { dateTimeValueToIso, localDateTimeValue, shapeComplete, SHAPE_LABELS, type Shape, type ShapeKind } from "@/lib/shapes";
import { ANNOTATION_PRESETS, presetById } from "@/lib/presets";
import { Button } from "@/components/ui/button";

export type ViewerFrame = {
  id: string;
  src: string;
  lat: number;
  lng: number;
  label: string;
  credit: string;
  heading?: number | null;
};

export type SeqAnnotation = {
  id: string;
  category: string;
  severity: "baixa" | "media" | "alta";
  note: string;
  assignee: string;
  dueOn: string;
  targetIds: string[];
  /** Desenho na foto (ponto, linha ou polígono), quando a anotação tem uma imagem só. */
  mark: Shape | null;
  /** Data e hora informadas pelo usuário (ISO). */
  observedAt?: string | null;
};

export function StreetViewer({
  frames,
  pano,
  title,
  disclaimer,
  initialAnnotations,
  persist,
  onMapClick,
}: {
  frames: ViewerFrame[];
  pano?: boolean;
  title: string;
  disclaimer: string;
  initialAnnotations?: SeqAnnotation[];
  persist?: { scope: string; sequenceId?: string; inspectionId?: string };
  onMapClick?: (lat: number, lng: number) => void;
}) {
  const [index, setIndex] = useState(() => {
    const marked = initialAnnotations?.find((item) => item.mark && item.targetIds.length === 1);
    if (!marked) return 0;
    const found = frames.findIndex((item) => item.id === marked.targetIds[0]);
    return found >= 0 ? found : 0;
  });
  const [selected, setSelected] = useState<string[]>(() =>
    initialAnnotations?.[0]?.targetIds.slice(0, 2) ?? [],
  );
  const [annotations, setAnnotations] = useState<SeqAnnotation[]>(initialAnnotations ?? []);
  const [category, setCategory] = useState<string>(ANNOTATION_PRESETS[4].id);
  const [severity, setSeverity] = useState<"baixa" | "media" | "alta">("alta");
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [filter, setFilter] = useState("todas");
  const [draw, setDraw] = useState<ShapeKind | null>(null);
  const [mark, setMark] = useState<Shape | null>(null);
  const [observedAt, setObservedAt] = useState(() => localDateTimeValue());
  const [saveError, setSaveError] = useState("");
  const [lasso, setLasso] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const anchor = useRef<string | null>(null);
  const liveRef = useRef<HTMLDivElement>(null);
  const frame = frames[index];
  const color = presetById(category).color;
  // Enquanto desenha, mostra a foto guardada (o desenho precisa de coordenadas fixas na imagem).
  const live = Boolean(token && persist?.scope === "mapillary" && !draw);

  function go(step: number) {
    setIndex((current) => (current + step + frames.length) % frames.length);
    setMark(null);
  }

  useEffect(() => {
    fetch("/api/mapillary/token")
      .then((response) => response.json())
      .then((body: { token?: string | null }) => setToken(body.token ?? null))
      .catch(() => setToken(null));
  }, []);

  useEffect(() => {
    const node = liveRef.current;
    if (!live || !node || !frame) return;
    let dead = false;
    let viewer: { remove: () => void } | null = null;
    (async () => {
      const mapillary = await import("mapillary-js");
      await import("mapillary-js/dist/mapillary.css");
      if (dead) return;
      node.replaceChildren();
      viewer = new mapillary.Viewer({ accessToken: token ?? undefined, container: node, imageId: frame.id });
    })();
    return () => {
      dead = true;
      viewer?.remove();
    };
  }, [live, frame, token]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowRight") setIndex((current) => (current + 1) % frames.length);
      if (event.key === "ArrowLeft") setIndex((current) => (current - 1 + frames.length) % frames.length);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [frames.length]);

  function toggle(id: string, shift: boolean) {
    setSelected((current) => {
      if (shift && anchor.current) {
        const a = frames.findIndex((item) => item.id === anchor.current);
        const b = frames.findIndex((item) => item.id === id);
        const [from, to] = a < b ? [a, b] : [b, a];
        return frames.slice(from, to + 1).map((item) => item.id);
      }
      anchor.current = id;
      return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    });
  }

  const visible = annotations.filter((item) => filter === "todas" || item.category === filter);
  const selectedSet = new Set(selected);
  const markedIds = new Set(visible.flatMap((item) => item.targetIds));

  async function save() {
    if (!selected.length || !note.trim()) return;
    setSaveError("");
    const shape = selected.length === 1 && shapeComplete(mark) ? mark : null;
    const item: SeqAnnotation = {
      id: `ann_${Date.now()}`,
      category,
      severity,
      note: note.trim(),
      assignee: assignee.trim(),
      dueOn,
      targetIds: selected,
      mark: shape,
      observedAt: dateTimeValueToIso(observedAt) ?? new Date().toISOString(),
    };
    if (persist) {
      const response = await fetch("/api/annotations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scope: persist.scope,
          sequenceId: persist.sequenceId ?? null,
          inspectionId: persist.inspectionId ?? null,
          category: item.category,
          severity: item.severity,
          note: item.note,
          assignee: item.assignee,
          dueOn: item.dueOn || null,
          observedAt: item.observedAt,
          targets: frames
            .filter((entry) => item.targetIds.includes(entry.id))
            .map((entry) => ({
              id: entry.id,
              lat: entry.lat,
              lng: entry.lng,
              shape: item.mark,
            })),
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setSaveError(body?.error ?? "Não foi possível gravar a anotação.");
        return;
      }
      const body = (await response.json().catch(() => null)) as { id?: string } | null;
      if (body?.id) item.id = body.id;
    }
    setAnnotations((current) => [item, ...current]);
    setNote("");
    setMark(null);
    setDraw(null);
    setObservedAt(localDateTimeValue());
  }

  const sketchItems: SketchItem[] = visible
    .filter((item) => item.mark && item.targetIds.length === 1 && item.targetIds[0] === frame?.id)
    .map((item) => ({
      id: item.id,
      shape: item.mark as Shape,
      color: presetById(item.category).color,
      title: `${presetById(item.category).label}: ${item.note}`,
    }));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{disclaimer}</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,1.2fr)_320px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="relative h-[min(62vh,560px)] overflow-hidden rounded-xl bg-ink">
            {live ? <div ref={liveRef} className="h-full w-full" /> : null}
            {frame && !live ? (
              pano && !draw ? (
                <Pano src={frame.src} />
              ) : (
                <SketchImage
                  src={frame.src}
                  alt=""
                  className="h-full w-full"
                  items={sketchItems}
                  draft={selected.length === 1 && selected[0] === frame.id ? mark : null}
                  draftColor={color}
                  tool={draw}
                  onDraftChange={(shape) => {
                    if (!frame) return;
                    if (!(selected.length === 1 && selected[0] === frame.id)) setSelected([frame.id]);
                    setMark(shape);
                  }}
                />
              )
            ) : null}
            <div className="absolute bottom-3 left-3 right-3 flex justify-between gap-2">
              <Button variant="secondary" onClick={() => go(-1)}>Anterior</Button>
              <span className="rounded-full bg-black/60 px-3 py-1 text-xs text-white">
                {index + 1} / {frames.length} · setas do teclado
              </span>
              <Button variant="secondary" onClick={() => go(1)}>Próximo</Button>
            </div>
          </div>
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
            {frames.map((item, itemIndex) => (
              <button
                key={item.id}
                type="button"
                onClick={(event) => {
                  setIndex(itemIndex);
                  toggle(item.id, event.shiftKey);
                }}
                className={`relative shrink-0 overflow-hidden rounded-lg border-2 ${selectedSet.has(item.id) ? "border-primary" : "border-transparent"}`}
              >
                <img src={item.src} alt="" className="h-16 w-24 object-cover" />
                <span className="absolute top-1 left-1 grid size-4 place-items-center rounded bg-white text-[10px]">
                  {selectedSet.has(item.id) ? "✓" : ""}
                </span>
              </button>
            ))}
          </div>
          {frame ? <p className="text-xs text-muted-foreground">{frame.label}. {frame.credit}</p> : null}
        </div>
        <div className="relative z-0 h-80 overflow-hidden rounded-xl border border-border xl:h-auto">
          <PhotoMap
            frames={frames.map((item) => ({
              id: item.id,
              lat: item.lat,
              lng: item.lng,
              color: markedIds.has(item.id) ? "#9B2C2C" : "#0B5D3B",
              highlighted: item.id === frame?.id || selectedSet.has(item.id),
              dimmed: false,
              severity: markedIds.has(item.id) ? "alta" : null,
            }))}
            tracks={[
              {
                id: "seq",
                color: "#94A39A",
                coordinates: frames.map((item) => [item.lng, item.lat] as [number, number]),
              },
              ...visible.map((item) => ({
                id: item.id,
                color: presetById(item.category).color,
                coordinates: frames
                  .filter((entry) => item.targetIds.includes(entry.id))
                  .map((entry) => [entry.lng, entry.lat] as [number, number]),
              })),
            ]}
            perimeter={null}
            lasso={lasso}
            onLasso={(ids) => setSelected(ids)}
            onMapClick={onMapClick}
            onSelect={(id) => {
              const next = frames.findIndex((item) => item.id === id);
              if (next >= 0) setIndex(next);
              if (lasso) toggle(id, false);
            }}
          />
        </div>
      </div>

      <section className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form
          className="rounded-xl border border-border bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <h2 className="font-heading text-lg font-semibold">Anotar a seleção</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {selected.length} imagem(ns). Shift+clique marca um trecho. No mapa, use “Selecionar no mapa” e clique os pontos do trecho.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {ANNOTATION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setCategory(preset.id)}
                className={`rounded-full border px-2.5 py-1 text-xs ${category === preset.id ? "text-white" : ""}`}
                style={{
                  background: category === preset.id ? preset.color : "transparent",
                  borderColor: preset.color,
                  color: category === preset.id ? "white" : preset.color,
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["baixa", "media", "alta"] as const).map((level) => (
              <Button key={level} type="button" variant={severity === level ? "default" : "outline"} onClick={() => setSeverity(level)}>
                {level === "media" ? "Média" : level === "alta" ? "Alta" : "Baixa"}
              </Button>
            ))}
            <Button type="button" variant={lasso ? "default" : "outline"} onClick={() => setLasso((value) => !value)}>
              Selecionar no mapa
            </Button>
          </div>
          <div className="mt-3 rounded-lg border border-dashed border-border p-3">
            <p className="mb-2 text-sm font-medium">Marcar na foto</p>
            <SketchToolbar
              tool={draw}
              onTool={(next) => {
                setDraw(next);
                if (next && frame && !(selected.length === 1 && selected[0] === frame.id)) setSelected([frame.id]);
              }}
              draft={mark}
              onDraftChange={setMark}
            />
            {mark && selected.length > 1 ? (
              <p className="mt-1 text-xs text-destructive">O desenho só é gravado quando a seleção tem uma imagem.</p>
            ) : null}
          </div>
          <label className="mt-3 block text-sm">
            Data e hora
            <input
              className="mt-1 h-10 w-full rounded-lg border border-input px-3 text-sm"
              type="datetime-local"
              value={observedAt}
              onChange={(event) => setObservedAt(event.target.value)}
              aria-label="Data e hora da anotação"
              data-observed-at
            />
          </label>
          <textarea
            className="mt-3 min-h-20 w-full rounded-lg border border-input px-3 py-2 text-sm"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="O que se vê neste trecho"
          />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input className="h-10 rounded-lg border border-input px-3 text-sm" value={assignee} onChange={(event) => setAssignee(event.target.value)} placeholder="Responsável (opcional)" />
            <input className="h-10 rounded-lg border border-input px-3 text-sm" type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} aria-label="Prazo" />
          </div>
          <Button type="submit" className="mt-3 h-10" disabled={!selected.length || !note.trim()}>
            Gravar anotação
          </Button>
          {saveError ? <p className="mt-2 text-sm text-destructive">{saveError}</p> : null}
        </form>
        <div className="rounded-xl border border-border bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold">Anotações</h2>
            <select className="h-8 rounded-lg border border-input px-2 text-xs" value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="todas">Todas</option>
              {ANNOTATION_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>{preset.label}</option>
              ))}
            </select>
          </div>
          <ul className="mt-3 max-h-80 space-y-3 overflow-auto">
            {visible.map((item) => {
              const preset = presetById(item.category);
              return (
                <li key={item.id} className="rounded-lg border border-border p-3 text-sm">
                  <span className="rounded-full px-2 py-0.5 text-xs text-white" style={{ background: preset.color }}>{preset.label}</span>
                  <p className="mt-2 leading-6">{item.note}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.targetIds.length} imagens · {item.severity === "alta" ? "Alta" : item.severity === "media" ? "Média" : "Baixa"}
                    {item.assignee ? ` · ${item.assignee}` : ""}
                    {item.dueOn ? ` · prazo ${item.dueOn}` : ""}
                    {item.mark ? ` · ${SHAPE_LABELS[item.mark.kind].toLowerCase()} na foto` : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.observedAt ? new Date(item.observedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}

function Pano({ src }: { src: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const yaw = useRef(0);
  const pitch = useRef(0);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  useEffect(() => {
    const image = new Image();
    image.src = src;
    const draw = () => {
      const node = canvas.current;
      if (!node || !image.complete) return;
      const ctx = node.getContext("2d");
      if (!ctx) return;
      const w = node.width;
      const h = node.height;
      const fov = 1.1;
      for (let y = 0; y < h; y += 2) {
        for (let x = 0; x < w; x += 2) {
          const lx = ((x / w) - 0.5) * fov;
          const ly = ((y / h) - 0.5) * fov * (h / w);
          const len = Math.hypot(lx, ly, 1);
          let vx = lx / len;
          const vy = ly / len;
          let vz = 1 / len;
          const cy = Math.cos(yaw.current);
          const sy = Math.sin(yaw.current);
          const rx = vx * cy + vz * sy;
          const rz = -vx * sy + vz * cy;
          vx = rx;
          vz = rz;
          const cp = Math.cos(pitch.current);
          const sp = Math.sin(pitch.current);
          const ry = vy * cp - vz * sp;
          const rz2 = vy * sp + vz * cp;
          const lon = Math.atan2(vx, rz2);
          const lat = Math.asin(Math.max(-1, Math.min(1, ry)));
          const u = (lon / (Math.PI * 2) + 0.5) * image.width;
          const v = (0.5 - lat / Math.PI) * image.height;
          ctx.drawImage(image, u, v, 2, 2, x, y, 2, 2);
        }
      }
    };
    image.onload = draw;
    const node = canvas.current;
    const down = (event: PointerEvent) => {
      drag.current = { x: event.clientX, y: event.clientY, yaw: yaw.current, pitch: pitch.current };
    };
    const move = (event: PointerEvent) => {
      if (!drag.current) return;
      yaw.current = drag.current.yaw - (event.clientX - drag.current.x) * 0.005;
      pitch.current = Math.max(-1, Math.min(1, drag.current.pitch + (event.clientY - drag.current.y) * 0.005));
      draw();
    };
    const up = () => {
      drag.current = null;
    };
    node?.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      node?.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [src]);

  return <canvas ref={canvas} width={480} height={270} className="h-full w-full" />;
}
