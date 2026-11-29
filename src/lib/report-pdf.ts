import "server-only";
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import sharp, { type OverlayOptions } from "sharp";
import type { Shape } from "./shapes";

/**
 * Prévia do relatório em PDF, gerada no servidor:
 * 1. mapa (imagem de satélite) com as bolinhas numeradas;
 * 2. lista por bolinha: foto pequena com o desenho por cima e, ao lado, as anotações.
 */

export type ReportNote = {
  title: string;
  text: string;
  when: string | null;
  severity: string;
  color: string;
  shape: Shape | null;
};

export type ReportPoint = {
  label: string;
  lat: number;
  lng: number;
  caption: string;
  credit?: string | null;
  loadImage: () => Promise<Buffer | null>;
  notes: ReportNote[];
};

export type ReportInput = {
  title: string;
  subtitle: string;
  meta: [string, string][];
  disclaimer?: string | null;
  points: ReportPoint[];
};

const BRAND = "#0B5D3B";
const INK = "#1d2a36";
const MUTED = "#5b6b7a";
const TILE = 256;

function fmtWhen(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", { timeZone: process.env.REPORT_TZ || "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
}

function lngToX(lng: number, z: number) {
  return ((lng + 180) / 360) * TILE * 2 ** z;
}
function latToY(lat: number, z: number) {
  const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * TILE * 2 ** z;
}

async function fetchTile(z: number, x: number, y: number): Promise<Buffer | null> {
  const n = 2 ** z;
  const wx = ((x % n) + n) % n;
  if (y < 0 || y >= n) return null;
  const sources = [
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wx}`,
    `https://tile.openstreetmap.org/${z}/${wx}/${y}.png`,
  ];
  for (const url of sources) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const response = await fetch(url, {
        headers: { "user-agent": "CrossGeo-Inspector/1.0 (relatorio PDF; suporte@crossgeo.com.br)" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (response.ok) return Buffer.from(await response.arrayBuffer());
    } catch {
      // tenta a próxima fonte
    }
  }
  return null;
}

/** Monta o mapa estático (PNG) com as bolinhas numeradas. */
export async function renderMap(points: { lat: number; lng: number; label: string }[], width = 1100, height = 620) {
  const valid = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  const pad = 60;
  let zoom = 18;
  if (valid.length > 1) {
    for (zoom = 18; zoom > 2; zoom -= 1) {
      const xs = valid.map((p) => lngToX(p.lng, zoom));
      const ys = valid.map((p) => latToY(p.lat, zoom));
      if (Math.max(...xs) - Math.min(...xs) <= width - pad * 2 && Math.max(...ys) - Math.min(...ys) <= height - pad * 2) break;
    }
  } else {
    zoom = 16;
  }
  const xs = valid.map((p) => lngToX(p.lng, zoom));
  const ys = valid.map((p) => latToY(p.lat, zoom));
  const cx = valid.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  const cy = valid.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
  const left = cx - width / 2;
  const top = cy - height / 2;
  const composites: OverlayOptions[] = [];
  let tilesOk = 0;
  if (valid.length) {
    const jobs: Promise<void>[] = [];
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx += 1) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty += 1) {
        jobs.push(
          fetchTile(zoom, tx, ty).then(async (buf) => {
            if (!buf) return;
            const ox = Math.round(tx * TILE - left);
            const oy = Math.round(ty * TILE - top);
            // recorta a parte do ladrilho que cai dentro do mapa
            const sx = Math.max(0, -ox);
            const sy = Math.max(0, -oy);
            const w = Math.min(TILE - sx, width - Math.max(0, ox));
            const h = Math.min(TILE - sy, height - Math.max(0, oy));
            if (w <= 0 || h <= 0) return;
            const piece = await sharp(buf).extract({ left: sx, top: sy, width: w, height: h }).png().toBuffer();
            composites.push({ input: piece, left: Math.max(0, ox), top: Math.max(0, oy) });
            tilesOk += 1;
          }),
        );
      }
    }
    await Promise.all(jobs);
  }
  const radius = valid.length > 60 ? 9 : 13;
  const font = valid.length > 60 ? 10 : 13;
  const route = valid.map((p) => `${(lngToX(p.lng, zoom) - left).toFixed(1)},${(latToY(p.lat, zoom) - top).toFixed(1)}`).join(" ");
  const dots = valid
    .map((p) => {
      const x = lngToX(p.lng, zoom) - left;
      const y = latToY(p.lat, zoom) - top;
      return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="${BRAND}" stroke="#fff" stroke-width="2.5"/><text x="${x.toFixed(1)}" y="${(y + font * 0.36).toFixed(1)}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${font}" font-weight="700" fill="#fff" text-anchor="middle">${p.label}</text></g>`;
    })
    .join("");
  const attribution = tilesOk ? "Imagem: Esri World Imagery / OpenStreetMap" : "Mapa de fundo indisponível";
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      ${valid.length > 1 ? `<polyline points="${route}" fill="none" stroke="#ffffff" stroke-opacity="0.85" stroke-width="3"/>` : ""}
      ${dots}
      <rect x="${width - 330}" y="${height - 24}" width="330" height="24" fill="#ffffff" fill-opacity="0.8"/>
      <text x="${width - 8}" y="${height - 8}" font-family="DejaVu Sans, Arial, sans-serif" font-size="12" fill="#333" text-anchor="end">${attribution}</text>
    </svg>`,
  );
  composites.push({ input: overlay, left: 0, top: 0 });
  return sharp({ create: { width, height, channels: 3, background: tilesOk ? "#d9dde0" : "#e8eef3" } })
    .composite(composites)
    .png()
    .toBuffer();
}

/** Reduz a foto e desenha o ponto, linha ou polígono das anotações por cima. */
async function thumbnail(image: Buffer, notes: ReportNote[], maxW = 520, maxH = 390) {
  const base = sharp(image, { failOn: "none" }).rotate().resize(maxW, maxH, { fit: "inside", withoutEnlargement: false });
  const { data, info } = await base.jpeg({ quality: 78 }).toBuffer({ resolveWithObject: true });
  const shapes = notes.filter((note) => note.shape);
  if (!shapes.length) return { data, width: info.width, height: info.height };
  const w = info.width;
  const h = info.height;
  const svg = shapes
    .map((note) => {
      const shape = note.shape as Shape;
      const pts = shape.points.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ");
      if (shape.kind === "point") {
        const [x, y] = shape.points[0];
        return `<circle cx="${x * w}" cy="${y * h}" r="9" fill="${note.color}" stroke="#fff" stroke-width="3"/>`;
      }
      if (shape.kind === "line") {
        return `<polyline points="${pts}" fill="none" stroke="${note.color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      return `<polygon points="${pts}" fill="${note.color}" fill-opacity="0.25" stroke="${note.color}" stroke-width="4"/>`;
    })
    .join("");
  const out = await sharp(data)
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${svg}</svg>`), left: 0, top: 0 }])
    .jpeg({ quality: 80 })
    .toBuffer();
  return { data: out, width: w, height: h };
}

export async function buildReportPdf(input: ReportInput): Promise<Buffer> {
  const map = await renderMap(input.points.map((p) => ({ lat: p.lat, lng: p.lng, label: p.label })));
  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true, info: { Title: input.title, Author: "CrossGeo Inspector" } });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));
  const pageW = doc.page.width - 80;

  const logo = readPublicFile("brand/crossgeo-inspector-logo.png");
  if (logo) doc.image(logo, 40, 22, { height: 36 });
  doc.fill(BRAND).font("Helvetica-Bold").fontSize(11).text("CROSSGEO LTDA · BELO HORIZONTE, MG", 40, 26, { width: pageW, align: "right" });
  doc.fill(MUTED).font("Helvetica").fontSize(9).text("Prévia do relatório", 40, 42, { width: pageW, align: "right" });
  doc.rect(40, 68, pageW, 3).fill(BRAND);
  doc.fill(INK).font("Helvetica-Bold").fontSize(18).text(input.title, 40, 84, { width: pageW });
  doc.font("Helvetica").fontSize(10).fill(MUTED).text(input.subtitle, { width: pageW });
  doc.moveDown(0.4);
  for (const [k, v] of input.meta) {
    doc.font("Helvetica-Bold").fill(INK).fontSize(9.5).text(`${k}: `, { continued: true }).font("Helvetica").text(v || "—");
  }
  if (input.disclaimer) {
    doc.moveDown(0.3).fontSize(8.5).fill(MUTED).text(input.disclaimer, { width: pageW });
  }
  doc.moveDown(0.6);
  const mapH = (pageW * 620) / 1100;
  if (doc.y + mapH > doc.page.height - 60) doc.addPage();
  const mapY = doc.y;
  doc.image(map, 40, mapY, { width: pageW });
  doc.rect(40, mapY, pageW, mapH).lineWidth(0.5).stroke("#c9d2da");
  doc.y = mapY + mapH + 8;
  doc.fontSize(9).fill(MUTED).text(`${input.points.length} ponto(s) no mapa. A numeração das bolinhas segue a lista abaixo.`, 40, doc.y, { width: pageW });

  doc.moveDown(1);
  doc.font("Helvetica-Bold").fontSize(13).fill(INK).text("Fotos e anotações por ponto", 40);
  doc.moveDown(0.4);

  const photoW = 200;
  const gap = 14;
  const textX = 40 + photoW + gap;
  const textW = pageW - photoW - gap;
  for (const point of input.points) {
    let thumb: { data: Buffer; width: number; height: number } | null = null;
    try {
      const raw = await point.loadImage();
      if (raw) thumb = await thumbnail(raw, point.notes);
    } catch {
      thumb = null;
    }
    const photoH = thumb ? (photoW * thumb.height) / thumb.width : 110;
    // altura estimada do texto
    doc.font("Helvetica").fontSize(9);
    let textH = 30;
    for (const note of point.notes) {
      textH += doc.heightOfString(note.text || "—", { width: textW }) + 26;
    }
    if (!point.notes.length) textH += 14;
    const blockH = Math.max(photoH, textH) + 18;
    if (doc.y + blockH > doc.page.height - 50) doc.addPage();
    const y0 = doc.y;
    // bolinha
    doc.circle(40 + 11, y0 + 11, 11).fill(BRAND);
    doc.fill("#ffffff").font("Helvetica-Bold").fontSize(point.label.length > 2 ? 8 : 10).text(point.label, 40, y0 + (point.label.length > 2 ? 7 : 6), { width: 22, align: "center" });
    const photoY = y0 + 28;
    if (thumb) {
      doc.image(thumb.data, 40, photoY, { width: photoW });
    } else {
      doc.rect(40, photoY, photoW, photoH).fill("#eef2f5");
      doc.fill(MUTED).font("Helvetica").fontSize(9).text("Foto indisponível", 40, photoY + photoH / 2 - 5, { width: photoW, align: "center" });
    }
    doc.fill(INK).font("Helvetica-Bold").fontSize(10.5).text(point.caption, 40 + 30, y0 + 4, { width: pageW - 30 });
    let ty = photoY;
    doc.font("Helvetica").fontSize(8).fill(MUTED).text(
      `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}${point.credit ? ` · ${point.credit}` : ""}`,
      textX,
      ty,
      { width: textW },
    );
    ty = doc.y + 4;
    if (!point.notes.length) {
      doc.fill(MUTED).fontSize(9).text("Sem anotações neste ponto.", textX, ty, { width: textW });
      ty = doc.y;
    }
    for (const note of point.notes) {
      doc.rect(textX, ty + 1, 8, 8).fill(note.color);
      doc.fill(INK).font("Helvetica-Bold").fontSize(9.5).text(note.title, textX + 12, ty, { width: textW - 12 });
      doc.font("Helvetica").fontSize(8).fill(MUTED).text(
        [note.severity ? `Severidade ${note.severity}` : "", fmtWhen(note.when), note.shape ? `desenho: ${note.shape.kind === "point" ? "ponto" : note.shape.kind === "line" ? "linha" : "polígono"}` : ""]
          .filter(Boolean)
          .join(" · "),
        textX + 12,
        doc.y,
        { width: textW - 12 },
      );
      doc.font("Helvetica").fontSize(9).fill(INK).text(note.text || "—", textX + 12, doc.y + 1, { width: textW - 12 });
      ty = doc.y + 6;
    }
    doc.y = Math.max(photoY + photoH, ty) + 10;
    doc.moveTo(40, doc.y - 4).lineTo(40 + pageW, doc.y - 4).lineWidth(0.4).stroke("#d7dee5");
    doc.x = 40;
  }

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(8).fill(MUTED).text(
      `CrossGeo Inspector · gerado em ${fmtWhen(new Date().toISOString())} · página ${i + 1} de ${range.count}`,
      40,
      doc.page.height - 30,
      { width: pageW, align: "center", lineBreak: false },
    );
  }
  doc.end();
  return done;
}

export function readPublicFile(rel: string) {
  const root = path.join(process.cwd(), "public");
  const abs = path.resolve(root, rel.replace(/^\/+/, ""));
  if (!abs.startsWith(root + path.sep)) return null;
  return fs.existsSync(abs) ? fs.readFileSync(abs) : null;
}
