import obra from "@/data/obra.json";

export type ArenaPhoto = (typeof obra.photos)[number];

export const ARENA = obra.project;
export const ARENA_PHOTOS = obra.photos;

export const ARENA_SOURCES = {
  contract: {
    label: "Contrato de PPP",
    date: "2010-06-15",
    detail: "15 de junho de 2010",
    url: "https://www.folhape.com.br/esportes/dez-anos-da-estreia-da-arena-de-pernambuco-relembre-a-criacao-do/266780/",
    publisher: "Folha de Pernambuco, 22/05/2023",
  },
  plannedEnd: {
    label: "Meta de conclusão",
    date: "2012-12-31",
    detail: "fim de 2012",
    url: "https://www.tce.pe.gov.br/especial50/obrascopa.html",
    publisher: "TCE-PE",
  },
  delivery: {
    label: "Entrega informada pelo governo",
    date: "2013-04-30",
    detail: "abril de 2013",
    url: "https://g1.globo.com/pernambuco/noticia/2015/03/valor-final-da-arena-pernambuco-pode-chegar-r-796-milhoes.html",
    publisher: "G1 PE, 24/03/2015",
  },
  firstMatch: {
    label: "Primeiro jogo oficial",
    date: "2013-05-22",
    detail: "22 de maio de 2013",
    url: "https://www.folhape.com.br/esportes/dez-anos-da-estreia-da-arena-de-pernambuco-relembre-a-criacao-do/266780/",
    publisher: "Folha de Pernambuco, 22/05/2023",
  },
  costInitial: {
    label: "Valor inicial informado",
    value: "R$ 479 milhões",
    url: "https://g1.globo.com/pernambuco/noticia/2015/03/valor-final-da-arena-pernambuco-pode-chegar-r-796-milhoes.html",
    publisher: "G1 PE, 24/03/2015",
  },
  costStated: {
    label: "Custo informado pelo governo em 2015",
    value: "R$ 532 milhões",
    url: "https://www.folhape.com.br/esportes/dez-anos-da-estreia-da-arena-de-pernambuco-relembre-a-criacao-do/266780/",
    publisher: "G1 PE, 24/03/2015; Folha PE, 22/05/2023",
  },
};

/** Visual estimates only. Not an official measurement. */
export const VISUAL_ESTIMATES: { date: string; percent: number; note: string }[] = [
  { date: "2012-03-11", percent: 40, note: "Anel estrutural em elevação; terraplenagem já não é o tema das fotos." },
  { date: "2012-06-04", percent: 50, note: "Estrutura de vários pavimentos com formas no anel." },
  { date: "2012-07-12", percent: 58, note: "Arquibancadas e anel quase fechado; cobertura ainda não é o assunto." },
  { date: "2012-10-04", percent: 68, note: "Anel fechado e início da cobertura nas aéreas." },
  { date: "2012-12-07", percent: 78, note: "Cobertura em grande parte do anel; fachada ainda incompleta, depois da meta de fim de 2012." },
  { date: "2013-02-24", percent: 88, note: "Últimos trechos de cobertura e drenagem de campo." },
  { date: "2013-04-26", percent: 96, note: "Gramado, cadeiras e fechamento nas fotos de abril. Datas de parte deste mês são estimadas (relógio da câmera)." },
  { date: "2013-05-22", percent: 100, note: "Primeiro jogo oficial. Marco de uso, não uma medição de medições de obra." },
];

export type PhaseGauge = {
  id: string;
  label: string;
  percent: number | null;
  caption: string;
};

export const PHASE_GAUGES: PhaseGauge[] = [
  {
    id: "terraplenagem",
    label: "Terraplenagem",
    percent: null,
    caption: "Sem foto desta fase no acervo. As aéreas de março de 2012 já mostram o terreno cortado.",
  },
  {
    id: "fundacao",
    label: "Fundação",
    percent: null,
    caption: "Sem foto de fundação no acervo aberto usado nesta demonstração.",
  },
  {
    id: "estrutura",
    label: "Estrutura",
    percent: 100,
    caption: "Estimativa visual: o anel aparece fechado nas aéreas de outubro de 2012.",
  },
  {
    id: "cobertura",
    label: "Cobertura",
    percent: 100,
    caption: "Estimativa visual: parcial em dezembro de 2012; últimos trechos em fevereiro de 2013.",
  },
  {
    id: "fechamento",
    label: "Fechamento",
    percent: 100,
    caption: "Estimativa visual: fachada quase contínua nas fotos de maio de 2013.",
  },
  {
    id: "acabamento",
    label: "Acabamento",
    percent: 100,
    caption: "Estimativa visual: campo, cadeiras e uso no jogo de 22/05/2013.",
  },
];

export type PunchItem = {
  id: string;
  title: string;
  phase: string;
  severity: "baixa" | "media" | "alta";
  status: "aberta" | "em_andamento" | "concluida";
  slaDays: number;
  openedOn: string;
  assignee: string;
  note: string;
  photo: string;
};

export const PUNCH: PunchItem[] = [
  {
    id: "p-cobertura-2012",
    title: "Cobertura ainda incompleta depois da meta de fim de 2012",
    phase: "Cobertura",
    severity: "alta",
    status: "concluida",
    slaDays: 30,
    openedOn: "2012-12-07",
    assignee: "Leitura da demonstração",
    note: "A foto de 7/12/2012 mostra a cobertura em parte do anel e a fachada aberta. A meta publicada era o fim de 2012. Nas fotos de fevereiro de 2013 os últimos trechos ainda eram içados; em maio o conjunto aparece em uso.",
    photo: "14-2012-12-07-aerea-cobertura-2.jpg",
  },
  {
    id: "p-formas-2012",
    title: "Formas e andaimes no anel em junho de 2012",
    phase: "Estrutura",
    severity: "media",
    status: "concluida",
    slaDays: 45,
    openedOn: "2012-06-04",
    assignee: "Leitura da demonstração",
    note: "Formas laranja e andaimes aparecem na estrutura. Somem das campanhas seguintes.",
    photo: "03-2012-06-04-fachada-formas.jpg",
  },
  {
    id: "p-campo-2013",
    title: "Drenagem e preparo do campo em fevereiro de 2013",
    phase: "Acabamento",
    severity: "media",
    status: "concluida",
    slaDays: 60,
    openedOn: "2013-02-24",
    assignee: "Leitura da demonstração",
    note: "O campo ainda está em drenagem na foto de 24/02/2013. Em abril há rolos de grama e, no jogo de maio, o gramado está em uso.",
    photo: "17-2013-02-24-campo-drenagem.jpg",
  },
  {
    id: "p-guarda",
    title: "Guarda-corpos em instalação",
    phase: "Acabamento",
    severity: "baixa",
    status: "concluida",
    slaDays: 20,
    openedOn: "2013-02-08",
    assignee: "Leitura da demonstração",
    note: "Item lido da foto de guarda-corpos. Não é uma lista oficial da concessionária.",
    photo: "16-2013-02-08-guarda-corpos.jpg",
  },
];

export function monthLabel(iso: string) {
  const [year, month] = iso.split("-");
  const names = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${names[Number(month) - 1]} ${year}`;
}

export function campaignsFromPhotos() {
  const groups = new Map<string, ArenaPhoto[]>();
  for (const photo of ARENA_PHOTOS) {
    const key = photo.capture_date.slice(0, 7);
    const list = groups.get(key) ?? [];
    list.push(photo);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([key, photos]) => ({
    id: key,
    label: monthLabel(`${key}-01`),
    phase: photos[0]?.phase ?? "",
    photos,
  }));
}

function daysBetween(a: string, b: string) {
  const ms = Date.parse(b) - Date.parse(a);
  return ms / 86_400_000;
}

export function plannedPercent(date: string) {
  const start = "2010-06-15";
  const end = "2012-12-31";
  if (date <= start) return 0;
  if (date >= end) return 100;
  return Math.round((daysBetween(start, date) / daysBetween(start, end)) * 100);
}

export function estimateAt(date: string) {
  const points = VISUAL_ESTIMATES;
  if (date < points[0].date) return null;
  if (date >= points[points.length - 1].date) return 100;
  for (let i = 1; i < points.length; i++) {
    if (date <= points[i].date) {
      const span = daysBetween(points[i - 1].date, points[i].date) || 1;
      const t = daysBetween(points[i - 1].date, date) / span;
      return Math.round(points[i - 1].percent + (points[i].percent - points[i - 1].percent) * t);
    }
  }
  return null;
}

export function sCurveSeries() {
  const dates = [
    "2010-06-15",
    "2011-06-15",
    "2012-03-11",
    "2012-06-04",
    "2012-07-12",
    "2012-10-04",
    "2012-12-07",
    "2012-12-31",
    "2013-02-24",
    "2013-04-26",
    "2013-04-30",
    "2013-05-22",
  ];
  return dates.map((date) => ({
    date,
    planned: plannedPercent(date),
    visual: estimateAt(date),
  }));
}

export function deviationOn(date: string) {
  const visual = estimateAt(date);
  if (visual == null) return null;
  return plannedPercent(date) - visual;
}
