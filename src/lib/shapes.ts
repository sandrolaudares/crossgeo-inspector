/**
 * Desenhos feitos sobre uma foto: ponto, linha ou polígono.
 * As coordenadas são relativas à imagem (0 a 1 na largura e na altura),
 * então o desenho continua no lugar certo em qualquer tamanho de tela e no PDF.
 */
export type ShapeKind = "point" | "line" | "polygon";
export type Shape = { kind: ShapeKind; points: [number, number][] };

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  point: "Ponto",
  line: "Linha",
  polygon: "Polígono",
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function isShapeKind(value: unknown): value is ShapeKind {
  return value === "point" || value === "line" || value === "polygon";
}

/** Valida e normaliza um desenho vindo do cliente. Devolve null se não for válido. */
export function sanitizeShape(value: unknown): Shape | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as { kind?: unknown; points?: unknown };
  if (!isShapeKind(raw.kind) || !Array.isArray(raw.points)) return null;
  const points = raw.points
    .slice(0, 200)
    .filter((item): item is [number, number] =>
      Array.isArray(item) && item.length >= 2 && Number.isFinite(item[0]) && Number.isFinite(item[1]),
    )
    .map(([x, y]) => [Number(clamp(x).toFixed(5)), Number(clamp(y).toFixed(5))] as [number, number]);
  return shapeComplete({ kind: raw.kind, points }) ? { kind: raw.kind, points } : null;
}

export function shapeComplete(shape: Shape | null): boolean {
  if (!shape) return false;
  if (shape.kind === "point") return shape.points.length === 1;
  if (shape.kind === "line") return shape.points.length >= 2;
  return shape.points.length >= 3;
}

/** Converte as marcas antigas (caixa e seta) e um pino simples para o formato novo. */
export function legacyToShape(
  kind: string | null | undefined,
  mark: { x: number; y: number; w?: number; h?: number } | null | undefined,
): Shape | null {
  if (!mark) return null;
  if (kind === "box" && mark.w != null && mark.h != null) {
    const { x, y, w, h } = mark;
    return { kind: "polygon", points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] };
  }
  if (kind === "arrow" && mark.w != null && mark.h != null) {
    return { kind: "line", points: [[mark.x, mark.y], [mark.x + mark.w, mark.y + mark.h]] };
  }
  return { kind: "point", points: [[mark.x, mark.y]] };
}

export function parseShape(json: string | null | undefined): Shape | null {
  if (!json) return null;
  try {
    return sanitizeShape(JSON.parse(json));
  } catch {
    return null;
  }
}

/** Data e hora local no formato do campo datetime-local (AAAA-MM-DDTHH:MM). */
export function localDateTimeValue(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Converte o valor do datetime-local (hora local do navegador) para ISO. */
export function dateTimeValueToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isoToDateTimeValue(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : localDateTimeValue(date);
}
