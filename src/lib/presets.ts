export const ANNOTATION_PRESETS = [
  { id: "erosao", label: "Erosão", color: "#9A3412" },
  { id: "alagamento", label: "Risco de alagamento", color: "#1D4E89" },
  { id: "trinca", label: "Trinca/fissura", color: "#B45309" },
  { id: "drenagem", label: "Drenagem obstruída", color: "#0F766E" },
  { id: "talude", label: "Talude instável", color: "#9B2C2C" },
  { id: "pavimento", label: "Pavimento danificado", color: "#44403C" },
  { id: "vegetacao", label: "Vegetação invasora", color: "#3F6212" },
  { id: "residuo", label: "Resíduo/entulho", color: "#6B21A8" },
  { id: "seguranca", label: "Segurança (EPI/sinalização)", color: "#C2410C" },
  { id: "outro", label: "Outro", color: "#0B5D3B" },
] as const;

export type PresetId = (typeof ANNOTATION_PRESETS)[number]["id"];

export function presetById(id: string) {
  return ANNOTATION_PRESETS.find((item) => item.id === id) ?? ANNOTATION_PRESETS[ANNOTATION_PRESETS.length - 1];
}
