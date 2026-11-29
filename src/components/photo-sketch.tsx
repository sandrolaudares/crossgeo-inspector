"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SHAPE_LABELS, type Shape, type ShapeKind } from "@/lib/shapes";
import { Button } from "@/components/ui/button";

export type SketchItem = { id: string; shape: Shape; color: string; title?: string };

/**
 * Foto com uma camada de desenho por cima. A camada acompanha a área real da imagem
 * (object-contain), então as coordenadas salvas são relativas à foto, não à caixa.
 */
export function SketchImage({
  src,
  alt,
  className,
  items,
  draft,
  draftColor = "#0B5D3B",
  tool,
  onDraftChange,
  children,
}: {
  src: string;
  alt: string;
  className?: string;
  items: SketchItem[];
  draft: Shape | null;
  draftColor?: string;
  tool: ShapeKind | null;
  onDraftChange?: (shape: Shape | null) => void;
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const update = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const rect = fitRect(size, natural);

  function onPointer(event: React.PointerEvent<SVGSVGElement>) {
    if (!tool || !onDraftChange || !rect) return;
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
    const point: [number, number] = [Number(x.toFixed(5)), Number(y.toFixed(5))];
    if (tool === "point") {
      onDraftChange({ kind: "point", points: [point] });
      return;
    }
    const base = draft && draft.kind === tool ? draft.points : [];
    onDraftChange({ kind: tool, points: [...base, point] });
  }

  return (
    <div ref={box} className={`relative ${className ?? ""}`}>
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full object-contain select-none"
        onLoad={(event) => setNatural({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
      />
      {rect ? (
        <svg
          data-sketch-layer
          className={`absolute ${tool ? "cursor-crosshair touch-none" : "pointer-events-none"}`}
          style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
          viewBox={`0 0 ${rect.w} ${rect.h}`}
          onPointerDown={onPointer}
        >
          {items.map((item) => (
            <ShapeSvg key={item.id} shape={item.shape} color={item.color} w={rect.w} h={rect.h} title={item.title} />
          ))}
          {draft ? <ShapeSvg shape={draft} color={draftColor} w={rect.w} h={rect.h} draft /> : null}
        </svg>
      ) : null}
      {children}
    </div>
  );
}

function fitRect(size: { w: number; h: number }, natural: { w: number; h: number } | null) {
  if (!natural || !size.w || !size.h || !natural.w || !natural.h) return null;
  const scale = Math.min(size.w / natural.w, size.h / natural.h);
  const w = natural.w * scale;
  const h = natural.h * scale;
  return { x: (size.w - w) / 2, y: (size.h - h) / 2, w, h };
}

export function ShapeSvg({
  shape,
  color,
  w,
  h,
  draft,
  title,
}: {
  shape: Shape;
  color: string;
  w: number;
  h: number;
  draft?: boolean;
  title?: string;
}) {
  const pts = shape.points.map(([x, y]) => [x * w, y * h] as const);
  const stroke = Math.max(2.5, Math.min(w, h) / 160);
  const dot = stroke * 2.2;
  const path = pts.map(([x, y]) => `${x},${y}`).join(" ");
  return (
    <g>
      {title ? <title>{title}</title> : null}
      {shape.kind === "polygon" && pts.length >= 2 ? (
        <polygon points={path} fill={color} fillOpacity={0.22} stroke={color} strokeWidth={stroke} strokeDasharray={draft && pts.length < 3 ? "6 4" : undefined} />
      ) : null}
      {shape.kind === "line" && pts.length >= 2 ? (
        <polyline points={path} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
      {pts.map(([x, y], index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={shape.kind === "point" ? dot * 1.6 : draft ? dot : dot * 0.7}
          fill={shape.kind === "point" ? color : "#ffffff"}
          stroke={shape.kind === "point" ? "#ffffff" : color}
          strokeWidth={stroke * 0.8}
        />
      ))}
    </g>
  );
}

/** Barra de ferramentas: Ponto, Linha, Polígono, Desfazer e Limpar. */
export function SketchToolbar({
  tool,
  onTool,
  draft,
  onDraftChange,
}: {
  tool: ShapeKind | null;
  onTool: (tool: ShapeKind | null) => void;
  draft: Shape | null;
  onDraftChange: (shape: Shape | null) => void;
}) {
  const hint =
    tool === "point"
      ? "Toque na foto para marcar o ponto."
      : tool === "line"
        ? "Toque na foto para cada vértice da linha (mínimo 2)."
        : tool === "polygon"
          ? "Toque na foto para cada vértice do polígono (mínimo 3)."
          : "Escolha uma ferramenta para desenhar na foto (opcional).";
  return (
    <div className="flex flex-col gap-2" data-sketch-toolbar>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(SHAPE_LABELS) as ShapeKind[]).map((kind) => (
          <Button
            key={kind}
            type="button"
            variant={tool === kind ? "default" : "outline"}
            className="h-9"
            onClick={() => {
              if (tool === kind) {
                onTool(null);
                return;
              }
              onTool(kind);
              if (draft && draft.kind !== kind) onDraftChange(null);
            }}
          >
            {SHAPE_LABELS[kind]}
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          className="h-9"
          disabled={!draft?.points.length}
          onClick={() => {
            if (!draft) return;
            const points = draft.points.slice(0, -1);
            onDraftChange(points.length ? { ...draft, points } : null);
          }}
        >
          Desfazer
        </Button>
        <Button type="button" variant="ghost" className="h-9" disabled={!draft} onClick={() => onDraftChange(null)}>
          Limpar
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {hint}
        {draft ? ` ${SHAPE_LABELS[draft.kind]} com ${draft.points.length} vértice(s).` : ""}
      </p>
    </div>
  );
}
