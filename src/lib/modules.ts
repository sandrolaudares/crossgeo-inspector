export const MODULE_IDS = [
  "obra",
  "vistoria",
  "planejamento",
  "infraestrutura",
  "rural",
] as const;

export type ModuleId = (typeof MODULE_IDS)[number];

export type Severity = "baixa" | "media" | "alta";

export const SEVERITIES: { id: Severity; label: string }[] = [
  { id: "baixa", label: "Baixa" },
  { id: "media", label: "Média" },
  { id: "alta", label: "Alta" },
];

export type ModuleInfo = {
  id: ModuleId;
  title: string;
  short: string;
  kicker: string;
  summary: string;
  categories: string[];
};

export const MODULES: Record<ModuleId, ModuleInfo> = {
  vistoria: {
    id: "vistoria",
    title: "Vistoria de Local",
    short: "Vistoria",
    kicker: "Estudo preliminar",
    summary:
      "Condição do terreno, acessos, interferências, drenagem e vegetação, com foto e coordenada para o estudo de campo.",
    categories: [
      "Condição do terreno",
      "Acesso",
      "Interferência",
      "Drenagem",
      "Vegetação",
      "Topografia",
      "Vizinhança",
      "Outro",
    ],
  },
  planejamento: {
    id: "planejamento",
    title: "Planejamento de Projeto",
    short: "Planejamento",
    kicker: "Escritório e campo",
    summary:
      "Referência visual compartilhada entre projetistas e a equipe de campo. Marque interesse, restrição e oportunidade sobre a imagem.",
    categories: [
      "Ponto de interesse",
      "Restrição",
      "Oportunidade",
      "Referência visual",
      "Alinhamento",
      "Outro",
    ],
  },
  obra: {
    id: "obra",
    title: "Acompanhamento de Obra",
    short: "Obra",
    kicker: "Supervisão",
    summary:
      "Campanhas no mesmo ponto, comparação antes e depois, pendências e relatório de acompanhamento.",
    categories: [
      "Fundação",
      "Estrutura",
      "Alvenaria",
      "Acabamento",
      "Não conformidade",
      "Segurança (EPI)",
      "Outro",
    ],
  },
  infraestrutura: {
    id: "infraestrutura",
    title: "Inspeção de Infraestrutura",
    short: "Infraestrutura",
    kicker: "Redes e vias",
    summary:
      "Rodovias, redes, pontes e saneamento. Buraco, trinca, sinalização, poste, bueiro e poço de visita, prontos para o GIS.",
    categories: [
      "Buraco",
      "Trinca",
      "Sinalização",
      "Poste",
      "Bueiro",
      "Poço de visita",
      "Ponte / OAE",
      "Saneamento",
      "Outro",
    ],
  },
  rural: {
    id: "rural",
    title: "Rural",
    short: "Rural",
    kicker: "GeoLaudo Rural",
    summary:
      "Evidência de campo para o GeoLaudo Rural. Perímetro do imóvel, fotos dentro e fora, e um anexo para o banco ou o contador.",
    categories: [
      "Lavoura",
      "Pastagem",
      "Erosão",
      "APP / Reserva legal",
      "Benfeitoria",
      "Curso d'água",
      "Outro",
    ],
  },
};

export function isModuleId(value: string): value is ModuleId {
  return (MODULE_IDS as readonly string[]).includes(value);
}

export function severityLabel(severity: string) {
  return SEVERITIES.find((item) => item.id === severity)?.label ?? severity;
}

export const CAMPAIGN_COLORS = ["#0B5D3B", "#C2410C", "#1D4E89", "#7C3A5E", "#0F766E"];

export const GEOLAUDO_URL = "https://kit-geo.crossgeo.com.br/laudorural/app/";
export const WHATSAPP_URL = "https://wa.me/5531936187882";
export const CONTACT_EMAIL = "suporte@crossgeo.com.br";
