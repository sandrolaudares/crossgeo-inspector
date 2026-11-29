import "server-only";
import { listAnnotations } from "./annotations";
import { csvCell, formatCoord, formatWhen, slugify } from "./format";
import type { GeoFeature } from "./geo";
import { MODULES, severityLabel } from "./modules";
import type { Bundle } from "./store";

export function exportBasename(bundle: Bundle) {
  return slugify(bundle.inspection.title);
}

export function toGeoJSON(bundle: Bundle) {
  const features: Record<string, unknown>[] = [];
  if (bundle.inspection.perimeter) {
    features.push({
      type: "Feature",
      geometry: bundle.inspection.perimeter.geometry,
      properties: { tipo: "perimetro", vistoria: bundle.inspection.title },
    });
  }
  for (const campaign of bundle.campaigns) {
    if (!campaign.track) continue;
    features.push({
      type: "Feature",
      geometry: campaign.track,
      properties: {
        tipo: "trilha",
        campanha: campaign.name,
        data: campaign.capturedAt,
      },
    });
  }
  for (const frame of bundle.frames) {
    const campaign = bundle.campaigns.find((item) => item.id === frame.campaignId);
    const notes = bundle.observations.filter((item) => item.frameId === frame.id);
    features.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [
          frame.lng,
          frame.lat,
          ...(frame.altitude != null ? [frame.altitude] : []),
        ],
      },
      properties: {
        tipo: "quadro",
        id: frame.id,
        sequencia: frame.seq,
        campanha: campaign?.name ?? "",
        data_hora: frame.capturedAt,
        distancia_m: Math.round(frame.distanceM),
        direcao_graus: frame.heading != null ? Math.round(frame.heading) : null,
        dentro_perimetro: frame.inside,
        fonte: frame.source,
        observacoes: notes.map((note) => ({
          categoria: note.category,
          severidade: severityLabel(note.severity),
          nota: note.note,
        })),
      },
    });
  }
  for (const item of listAnnotations({ inspectionId: bundle.inspection.id })) {
    const line = item.targets.filter((target) => target.lat != null && target.lng != null);
    if (line.length >= 2) {
      features.push({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: line.map((target) => [target.lng, target.lat]),
        },
        properties: {
          tipo: "anotacao",
          id: item.id,
          categoria: item.label,
          severidade: severityLabel(item.severity),
          nota: item.note,
          responsavel: item.assignee,
          prazo: item.dueOn,
          cor: item.color,
        },
      });
    }
    for (const target of line) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [target.lng, target.lat] },
        properties: {
          tipo: "anotacao",
          id: item.id,
          imagem: target.id,
          categoria: item.label,
          severidade: severityLabel(item.severity),
          nota: item.note,
          responsavel: item.assignee,
          prazo: item.dueOn,
          cor: item.color,
        },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

export function toKml(bundle: Bundle) {
  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<kml xmlns="http://www.opengis.net/kml/2.2"><Document>`,
    `<name>${xml(bundle.inspection.title)}</name>`,
    `<description>${xml(`${MODULES[bundle.inspection.module].title} · CrossGeo Inspector`)}</description>`,
  ];
  if (bundle.inspection.perimeter) {
    parts.push(polygonPlacemark("Perímetro do imóvel", bundle.inspection.perimeter));
  }
  for (const campaign of bundle.campaigns) {
    if (!campaign.track) continue;
    const coords = campaign.track.coordinates.map(([lng, lat]) => `${lng},${lat},0`).join(" ");
    parts.push(
      `<Placemark><name>${xml(campaign.name)}</name><Style><LineStyle><color>ff3b5d0b</color><width>3</width></LineStyle></Style><LineString><tessellate>1</tessellate><coordinates>${coords}</coordinates></LineString></Placemark>`,
    );
  }
  for (const frame of bundle.frames) {
    const campaign = bundle.campaigns.find((item) => item.id === frame.campaignId);
    const notes = bundle.observations.filter((item) => item.frameId === frame.id);
    const description = [
      campaign?.name ?? "",
      formatWhen(frame.capturedAt),
      formatCoord(frame.lat, frame.lng),
      frame.inside == null ? "" : frame.inside ? "Dentro do perímetro" : "Fora do perímetro",
      ...notes.map((note) => `${note.category} (${severityLabel(note.severity)}): ${note.note}`),
    ]
      .filter(Boolean)
      .join("\n");
    parts.push(
      `<Placemark><name>${xml(`Quadro ${frame.seq} · ${campaign?.name ?? ""}`)}</name><description>${xml(description)}</description><Point><coordinates>${frame.lng},${frame.lat},${frame.altitude ?? 0}</coordinates></Point></Placemark>`,
    );
  }
  for (const item of listAnnotations({ inspectionId: bundle.inspection.id })) {
    const line = item.targets.filter((target) => target.lat != null && target.lng != null);
    const description = [item.label, severityLabel(item.severity), item.note, item.assignee, item.dueOn ?? ""]
      .filter(Boolean)
      .join("\n");
    if (line.length >= 2) {
      const coords = line.map((target) => `${target.lng},${target.lat},0`).join(" ");
      parts.push(
        `<Placemark><name>${xml(item.label)}</name><description>${xml(description)}</description><LineString><tessellate>1</tessellate><coordinates>${coords}</coordinates></LineString></Placemark>`,
      );
    }
    for (const target of line) {
      parts.push(
        `<Placemark><name>${xml(item.label)}</name><description>${xml(description)}</description><Point><coordinates>${target.lng},${target.lat},0</coordinates></Point></Placemark>`,
      );
    }
  }
  parts.push(`</Document></kml>`);
  return parts.join("");
}

function polygonPlacemark(name: string, feature: GeoFeature) {
  const polygons =
    feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates]
      : feature.geometry.type === "MultiPolygon"
        ? feature.geometry.coordinates
        : [];
  const body = polygons
    .map((rings) => {
      const boundaries = rings
        .map((ring, index) => {
          const coords = ring.map((position) => `${position[0]},${position[1]},0`).join(" ");
          const tag = index === 0 ? "outerBoundaryIs" : "innerBoundaryIs";
          return `<${tag}><LinearRing><coordinates>${coords}</coordinates></LinearRing></${tag}>`;
        })
        .join("");
      return `<Polygon>${boundaries}</Polygon>`;
    })
    .join("");
  return `<Placemark><name>${xml(name)}</name><MultiGeometry>${body}</MultiGeometry></Placemark>`;
}

export function toCsv(bundle: Bundle) {
  const header = [
    "campanha",
    "sequencia",
    "data_hora",
    "latitude",
    "longitude",
    "altitude_m",
    "distancia_m",
    "direcao_graus",
    "dentro_perimetro",
    "categoria",
    "severidade",
    "observacao",
    "fonte",
  ];
  const lines = [header.join(";")];
  for (const frame of bundle.frames) {
    const campaign = bundle.campaigns.find((item) => item.id === frame.campaignId);
    const notes = bundle.observations.filter((item) => item.frameId === frame.id);
    const rows = notes.length
      ? notes
      : [{ category: "", severity: "", note: "" }];
    for (const note of rows) {
      lines.push(
        [
          csvCell(campaign?.name ?? ""),
          csvCell(frame.seq),
          csvCell(frame.capturedAt ?? ""),
          csvCell(frame.lat.toFixed(6)),
          csvCell(frame.lng.toFixed(6)),
          csvCell(frame.altitude != null ? frame.altitude.toFixed(1) : ""),
          csvCell(Math.round(frame.distanceM)),
          csvCell(frame.heading != null ? Math.round(frame.heading) : ""),
          csvCell(frame.inside == null ? "" : frame.inside ? "sim" : "nao"),
          csvCell(note.category),
          csvCell(note.severity ? severityLabel(note.severity) : ""),
          csvCell(note.note),
          csvCell(frame.source),
        ].join(";"),
      );
    }
  }
  for (const item of listAnnotations({ inspectionId: bundle.inspection.id })) {
    for (const target of item.targets) {
      lines.push(
        [
          csvCell("anotacao"),
          csvCell(target.id),
          csvCell(item.createdAt),
          csvCell(target.lat != null ? target.lat.toFixed(6) : ""),
          csvCell(target.lng != null ? target.lng.toFixed(6) : ""),
          csvCell(""),
          csvCell(""),
          csvCell(""),
          csvCell(""),
          csvCell(item.label),
          csvCell(severityLabel(item.severity)),
          csvCell([item.note, item.assignee, item.dueOn ?? ""].filter(Boolean).join(" · ")),
          csvCell("anotacao"),
        ].join(";"),
      );
    }
  }
  return `\uFEFF${lines.join("\n")}\n`;
}

export function mapSnapshotSvg(bundle: Bundle) {
  const raw: { lat: number; lng: number }[] = [];
  for (const campaign of bundle.campaigns) {
    for (const [lng, lat] of campaign.track?.coordinates ?? []) raw.push({ lat, lng });
  }
  for (const frame of bundle.frames) raw.push(frame);
  if (bundle.inspection.perimeter) {
    const walk = (value: unknown) => {
      if (!Array.isArray(value)) return;
      if (typeof value[0] === "number" && typeof value[1] === "number") {
        raw.push({ lng: Number(value[0]), lat: Number(value[1]) });
        return;
      }
      value.forEach(walk);
    };
    walk(
      bundle.inspection.perimeter.geometry.type === "GeometryCollection"
        ? []
        : bundle.inspection.perimeter.geometry.coordinates,
    );
  }
  const width = 960;
  const height = 520;
  const pad = 36;
  if (!raw.length) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#e7eee9"/><text x="48" y="80" font-family="sans-serif" font-size="20" fill="#4e6258">Sem coordenadas para desenhar o mapa.</text></svg>`;
  }
  const minLat = Math.min(...raw.map((p) => p.lat));
  const maxLat = Math.max(...raw.map((p) => p.lat));
  const minLng = Math.min(...raw.map((p) => p.lng));
  const maxLng = Math.max(...raw.map((p) => p.lng));
  const latSpan = Math.max(maxLat - minLat, 0.0002);
  const lngSpan = Math.max(maxLng - minLng, 0.0002);
  const project = (lat: number, lng: number) => {
    const x = pad + ((lng - minLng) / lngSpan) * (width - pad * 2);
    const y = pad + ((maxLat - lat) / latSpan) * (height - pad * 2);
    return [x, y];
  };
  const lines = bundle.campaigns
    .map((campaign) => {
      const coords = campaign.track?.coordinates ?? [];
      if (coords.length < 2) return "";
      const d = coords
        .map(([lng, lat], index) => {
          const [x, y] = project(lat, lng);
          return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(" ");
      return `<path d="${d}" fill="none" stroke="${campaign.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    })
    .join("");
  let perimeter = "";
  if (bundle.inspection.perimeter) {
    const polygons =
      bundle.inspection.perimeter.geometry.type === "Polygon"
        ? [bundle.inspection.perimeter.geometry.coordinates]
        : bundle.inspection.perimeter.geometry.type === "MultiPolygon"
          ? bundle.inspection.perimeter.geometry.coordinates
          : [];
    perimeter = polygons
      .map((rings) =>
        rings
          .map((ring) => {
            const d = ring
              .map((position, index) => {
                const [x, y] = project(position[1], position[0]);
                return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
              })
              .join(" ");
            return `<path d="${d} Z" fill="#0b5d3b" fill-opacity="0.16" stroke="#0b5d3b" stroke-dasharray="6 4" stroke-width="3"/>`;
          })
          .join(""),
      )
      .join("");
  }
  const dots = bundle.frames
    .map((frame) => {
      const campaign = bundle.campaigns.find((item) => item.id === frame.campaignId);
      const [x, y] = project(frame.lat, frame.lng);
      const severe = bundle.observations.some(
        (item) => item.frameId === frame.id && item.severity === "alta",
      );
      const fill = severe ? "#9b2c2c" : campaign?.color ?? "#0b5d3b";
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${fill}" stroke="#ffffff" stroke-width="1.4"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" fill="#f4f7f5"/>
    <rect x="12" y="12" width="${width - 24}" height="${height - 24}" fill="#e7f0ea" stroke="#d3e0d8"/>
    ${perimeter}${lines}${dots}
    <text x="28" y="${height - 22}" font-family="sans-serif" font-size="13" fill="#4e6258">Esquema local · sem mapa de fundo · CrossGeo Inspector</text>
  </svg>`;
}

function xml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
