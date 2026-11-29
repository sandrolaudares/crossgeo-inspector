"use client";

import { useEffect, useMemo, useState } from "react";
import { SketchImage, SketchToolbar } from "@/components/photo-sketch";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatCoord } from "@/lib/format";
import { MODULES, SEVERITIES, type ModuleId, type Severity } from "@/lib/modules";
import { dateTimeValueToIso, localDateTimeValue, shapeComplete, type Shape, type ShapeKind } from "@/lib/shapes";

const field =
  "h-11 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export type NoteDraft = {
  category: string;
  severity: Severity;
  note: string;
  shape: Shape | null;
  observedAt: string;
};

/** Folha de anotação: aparece por cima da gravação (que continua rodando). */
export function NoteSheet({
  module,
  blob,
  videoT,
  position,
  onSave,
  onCancel,
}: {
  module: ModuleId;
  blob: Blob;
  videoT: number | null;
  position: { lat: number; lng: number } | null;
  onSave: (draft: NoteDraft) => void;
  onCancel: () => void;
}) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const categories = MODULES[module].categories;
  const [category, setCategory] = useState(categories[0]);
  const [severity, setSeverity] = useState<Severity>("media");
  const [note, setNote] = useState("");
  const [shape, setShape] = useState<Shape | null>(null);
  const [tool, setTool] = useState<ShapeKind | null>(null);
  const [observedAt, setObservedAt] = useState(() => localDateTimeValue());

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/60" role="dialog" aria-modal="true" aria-label="Nova anotação" data-note-sheet>
      <div className="mt-auto max-h-[92vh] overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#0B5D3B]">Nova anotação</h2>
          <span className="text-xs text-muted-foreground">
            {videoT != null ? `vídeo ${formatClock(videoT)} · ` : ""}
            {position ? formatCoord(position.lat, position.lng) : "sem GPS"}
          </span>
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-ink">
          <SketchImage
            src={url}
            alt="Quadro da anotação"
            className="h-[34vh] min-h-48 w-full"
            items={[]}
            draft={shape}
            tool={tool}
            onDraftChange={setShape}
          />
        </div>
        <div className="mt-3">
          <SketchToolbar tool={tool} onTool={setTool} draft={shape} onDraftChange={setShape} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Categoria</span>
            <select className={field} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Categoria">
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Severidade</span>
            <select className={field} value={severity} onChange={(event) => setSeverity(event.target.value as Severity)} aria-label="Severidade">
              {SEVERITIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="mt-2 block text-sm">
          <span className="mb-1 block font-medium">Anotação</span>
          <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="O que foi visto aqui" aria-label="Anotação" />
        </label>
        <label className="mt-2 block text-sm">
          <span className="mb-1 block font-medium">Data e hora</span>
          <input type="datetime-local" className={field} value={observedAt} onChange={(event) => setObservedAt(event.target.value)} aria-label="Data e hora" />
        </label>
        <div className="mt-4 grid grid-cols-2 gap-2 pb-[env(safe-area-inset-bottom)]">
          <Button type="button" variant="outline" className="h-12" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            type="button"
            className="h-12"
            onClick={() =>
              onSave({
                category,
                severity,
                note: note.trim(),
                shape: shapeComplete(shape) ? shape : null,
                observedAt: dateTimeValueToIso(observedAt) ?? new Date().toISOString(),
              })
            }
          >
            Salvar anotação
          </Button>
        </div>
      </div>
    </div>
  );
}

export function formatClock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}
