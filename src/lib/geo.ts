import { unzipSync } from "fflate";

export type TrackPoint = {
  lat: number;
  lng: number;
  ele: number | null;
  timeMs: number | null;
};

export type Sample = {
  lat: number;
  lng: number;
  ele: number | null;
  timeMs: number | null;
  distanceM: number;
  heading: number | null;
};

export type PlannedFrame = Sample & {
  videoTime: number | null;
  capturedAt: string | null;
  skipped: boolean;
  skipReason: string | null;
};

export type LngLat = [number, number] | [number, number, number];

export type GeoGeometry =
  | { type: "Point"; coordinates: LngLat }
  | { type: "LineString"; coordinates: LngLat[] }
  | { type: "MultiLineString"; coordinates: LngLat[][] }
  | { type: "Polygon"; coordinates: LngLat[][] }
  | { type: "MultiPolygon"; coordinates: LngLat[][][] }
  | { type: "GeometryCollection"; geometries: GeoGeometry[] };

export type GeoFeature = {
  type: "Feature";
  geometry: GeoGeometry;
  properties: Record<string, unknown>;
};

const EARTH_M = 6_371_000;

export function haversine(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const φ1 = (a.lat * Math.PI) / 180;
  const φ2 = (b.lat * Math.PI) / 180;
  const Δφ = ((b.lat - a.lat) * Math.PI) / 180;
  const Δλ = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearingDeg(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const φ1 = (a.lat * Math.PI) / 180;
  const φ2 = (b.lat * Math.PI) / 180;
  const Δλ = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export function heading360(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  return (bearingDeg(a, b) + 360) % 360;
}

export function destination(
  lat: number,
  lng: number,
  bearing: number,
  distanceM: number,
): { lat: number; lng: number } {
  const δ = distanceM / EARTH_M;
  const θ = (bearing * Math.PI) / 180;
  const φ1 = (lat * Math.PI) / 180;
  const λ1 = (lng * Math.PI) / 180;
  const φ2 = Math.asin(
    Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ),
  );
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2),
    );
  const lngOut = (((λ2 * 180) / Math.PI + 540) % 360) - 180;
  return { lat: (φ2 * 180) / Math.PI, lng: lngOut };
}

export function pointAlong(points: TrackPoint[], distanceM: number): { lat: number; lng: number } | null {
  if (!points.length) return null;
  if (distanceM <= 0) return points[0];
  let travelled = 0;
  for (let i = 1; i < points.length; i++) {
    const seg = haversine(points[i - 1], points[i]);
    if (travelled + seg >= distanceM) {
      const f = seg === 0 ? 0 : (distanceM - travelled) / seg;
      const a = points[i - 1];
      const b = points[i];
      return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
    }
    travelled += seg;
  }
  return points[points.length - 1];
}

export function pointAtTime(points: TrackPoint[], timeMs: number): { lat: number; lng: number } | null {
  if (!points.length) return null;
  const first = points.find((point) => point.timeMs != null);
  if (!first?.timeMs) return null;
  if (timeMs <= first.timeMs) return first;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a.timeMs == null || b.timeMs == null) continue;
    if (timeMs <= b.timeMs) {
      const span = b.timeMs - a.timeMs;
      const f = span === 0 ? 0 : (timeMs - a.timeMs) / span;
      return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
    }
  }
  return points[points.length - 1];
}

export function trackLength(points: TrackPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += haversine(points[i - 1], points[i]);
  return total;
}

export function trackHasTimes(points: TrackPoint[]): boolean {
  return points.filter((p) => p.timeMs != null).length >= 2;
}

export function sampleByDistance(points: TrackPoint[], intervalM: number): Sample[] {
  if (points.length === 0) return [];
  const interval = Math.max(1, intervalM);
  const samples: Sample[] = [];
  const headingOf = (index: number) => {
    if (points.length < 2) return null;
    const b = Math.min(points.length - 1, index + 1);
    const a = Math.max(0, b - 1);
    return heading360(points[a], points[b]);
  };
  samples.push({
    lat: points[0].lat,
    lng: points[0].lng,
    ele: points[0].ele,
    timeMs: points[0].timeMs,
    distanceM: 0,
    heading: headingOf(0),
  });
  if (points.length === 1) return samples;

  let travelled = 0;
  let nextAt = interval;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = haversine(a, b);
    if (seg <= 0) continue;
    while (travelled + seg >= nextAt - 1e-4) {
      const f = Math.min(1, Math.max(0, (nextAt - travelled) / seg));
      const lat = a.lat + (b.lat - a.lat) * f;
      const lng = a.lng + (b.lng - a.lng) * f;
      const ele =
        a.ele != null && b.ele != null ? a.ele + (b.ele - a.ele) * f : (a.ele ?? b.ele);
      const timeMs =
        a.timeMs != null && b.timeMs != null
          ? a.timeMs + (b.timeMs - a.timeMs) * f
          : null;
      samples.push({
        lat,
        lng,
        ele,
        timeMs,
        distanceM: nextAt,
        heading: heading360(a, b),
      });
      nextAt += interval;
      if (samples.length > 5000) return samples;
    }
    travelled += seg;
  }

  const last = samples[samples.length - 1];
  const end = points[points.length - 1];
  if (Math.abs(last.distanceM - travelled) > interval * 0.25) {
    samples.push({
      lat: end.lat,
      lng: end.lng,
      ele: end.ele,
      timeMs: end.timeMs,
      distanceM: travelled,
      heading: heading360(points[points.length - 2], end),
    });
  }
  return samples;
}

export function planFrames(args: {
  samples: Sample[];
  offsetSec: number;
  videoDurationSec: number | null;
  hasTimes: boolean;
}): PlannedFrame[] {
  const { samples, offsetSec, videoDurationSec, hasTimes } = args;
  const timed = samples.find((s) => s.timeMs != null);
  const t0 = timed?.timeMs ?? null;
  const total = samples.length ? samples[samples.length - 1].distanceM : 0;
  return samples.map((sample) => {
    let videoTime: number | null = null;
    if (hasTimes && t0 != null && sample.timeMs != null) {
      videoTime = (sample.timeMs - t0) / 1000 - offsetSec;
    } else if (videoDurationSec != null && total > 0) {
      videoTime = (sample.distanceM / total) * videoDurationSec - offsetSec;
    }
    let skipped = false;
    let skipReason: string | null = null;
    if (videoDurationSec != null && videoTime != null) {
      if (videoTime < -0.05 || videoTime > videoDurationSec + 0.05) {
        skipped = true;
        skipReason = "Fora da duração do vídeo. Ajuste o deslocamento.";
      } else {
        videoTime = Math.min(Math.max(videoTime, 0), Math.max(videoDurationSec - 0.001, 0));
      }
    }
    return {
      ...sample,
      videoTime,
      capturedAt: sample.timeMs != null ? new Date(sample.timeMs).toISOString() : null,
      skipped,
      skipReason,
    };
  });
}

export function toLineString(points: TrackPoint[]): { type: "LineString"; coordinates: [number, number][] } {
  return {
    type: "LineString",
    coordinates: points.map((p) => [round6(p.lng), round6(p.lat)]),
  };
}

function round6(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

function dateMs(raw: string): number | null {
  const t = Date.parse(raw.trim());
  return Number.isFinite(t) ? t : null;
}

function toMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === "string") return dateMs(value);
  if (value instanceof Date) return value.getTime();
  return null;
}

function numAttr(attrs: string, name: string): number | null {
  const match = attrs.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

function parseTuples(text: string): TrackPoint[] {
  const points: TrackPoint[] = [];
  for (const part of text.trim().split(/\s+/)) {
    if (!part) continue;
    const bits = part.split(",").map(Number);
    if (bits.length >= 2 && Number.isFinite(bits[0]) && Number.isFinite(bits[1])) {
      points.push({
        lng: bits[0],
        lat: bits[1],
        ele: bits.length >= 3 && Number.isFinite(bits[2]) ? bits[2] : null,
        timeMs: null,
      });
    }
  }
  return points;
}

export function parseGpx(xml: string): TrackPoint[] {
  const points: TrackPoint[] = [];
  const re = /<(trkpt|rtept|wpt)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml))) {
    const lat = numAttr(match[2], "lat");
    const lon = numAttr(match[2], "lon");
    if (lat == null || lon == null) continue;
    const ele = match[3].match(/<ele>\s*([^<]+)\s*<\/ele>/i);
    const time = match[3].match(/<time>\s*([^<]+)\s*<\/time>/i);
    const eleN = ele ? Number(ele[1]) : null;
    points.push({
      lat,
      lng: lon,
      ele: eleN != null && Number.isFinite(eleN) ? eleN : null,
      timeMs: time ? dateMs(time[1]) : null,
    });
  }
  return points;
}

function parseGxTracks(xml: string): TrackPoint[] {
  const points: TrackPoint[] = [];
  const trackRe = /<(?:gx:)?Track\b[^>]*>([\s\S]*?)<\/(?:gx:)?Track>/gi;
  let match: RegExpExecArray | null;
  while ((match = trackRe.exec(xml))) {
    const block = match[1];
    const whens = [...block.matchAll(/<when>\s*([^<]+)\s*<\/when>/gi)].map((x) => dateMs(x[1]));
    const coords = [...block.matchAll(/<(?:gx:)?coord>\s*([^<]+)\s*<\/(?:gx:)?coord>/gi)];
    coords.forEach((coord, index) => {
      const bits = coord[1].trim().split(/\s+/).map(Number);
      if (bits.length >= 2 && Number.isFinite(bits[0]) && Number.isFinite(bits[1])) {
        points.push({
          lng: bits[0],
          lat: bits[1],
          ele: bits.length >= 3 && Number.isFinite(bits[2]) ? bits[2] : null,
          timeMs: whens[index] ?? null,
        });
      }
    });
  }
  return points;
}

export function parseKmlTrack(xml: string): TrackPoint[] {
  const gx = parseGxTracks(xml);
  if (gx.length >= 2) return gx;
  const points: TrackPoint[] = [];
  const re = /<LineString\b[^>]*>[\s\S]*?<coordinates>\s*([^<]+)\s*<\/coordinates>[\s\S]*?<\/LineString>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml))) points.push(...parseTuples(match[1]));
  return points.length ? points : gx;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function coordToPoint(coord: unknown, timeMs: number | null): TrackPoint | null {
  if (!Array.isArray(coord) || coord.length < 2) return null;
  const lng = Number(coord[0]);
  const lat = Number(coord[1]);
  const ele = coord.length >= 3 ? Number(coord[2]) : null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat,
    lng,
    ele: ele != null && Number.isFinite(ele) ? ele : null,
    timeMs,
  };
}

function pointsFromGeometry(geometry: unknown, properties?: Record<string, unknown>): TrackPoint[] {
  const g = asRecord(geometry);
  if (!g || typeof g.type !== "string") return [];
  const times = Array.isArray(properties?.coordTimes)
    ? properties.coordTimes
    : Array.isArray(properties?.times)
      ? properties.times
      : null;
  if (g.type === "LineString" && Array.isArray(g.coordinates)) {
    return g.coordinates.flatMap((coord, index) => {
      const point = coordToPoint(coord, times ? toMs(times[index]) : null);
      return point ? [point] : [];
    });
  }
  if (g.type === "MultiLineString" && Array.isArray(g.coordinates)) {
    const flat = (g.coordinates as unknown[]).flat();
    return flat.flatMap((coord, index) => {
      const point = coordToPoint(coord, times ? toMs(times[index]) : null);
      return point ? [point] : [];
    });
  }
  if (g.type === "Point") {
    const point = coordToPoint(
      g.coordinates,
      toMs(properties?.time ?? properties?.timestamp ?? properties?.DateTime ?? null),
    );
    return point ? [point] : [];
  }
  if (g.type === "GeometryCollection" && Array.isArray(g.geometries)) {
    return g.geometries.flatMap((item) => pointsFromGeometry(item, properties));
  }
  return [];
}

export function parseGeoJsonTrack(value: unknown): TrackPoint[] {
  const node = asRecord(value);
  if (!node) return [];
  if (node.type === "FeatureCollection" && Array.isArray(node.features)) {
    return node.features.flatMap((feature) => {
      const f = asRecord(feature);
      if (!f) return [];
      return pointsFromGeometry(f.geometry, asRecord(f.properties) ?? undefined);
    });
  }
  if (node.type === "Feature") {
    return pointsFromGeometry(node.geometry, asRecord(node.properties) ?? undefined);
  }
  return pointsFromGeometry(node);
}

export function parseTrackText(name: string, text: string): TrackPoint[] {
  const trimmed = text.trim();
  const lower = name.toLowerCase();
  let points: TrackPoint[] = [];
  if (lower.endsWith(".gpx") || trimmed.includes("<gpx") || trimmed.includes("<trkpt")) {
    points = parseGpx(trimmed);
  } else if (
    lower.endsWith(".kml") ||
    trimmed.includes("<kml") ||
    trimmed.includes("<LineString") ||
    trimmed.includes("<gx:Track")
  ) {
    points = parseKmlTrack(trimmed);
  } else if (
    lower.endsWith(".geojson") ||
    lower.endsWith(".json") ||
    trimmed.startsWith("{") ||
    trimmed.startsWith("[")
  ) {
    points = parseGeoJsonTrack(JSON.parse(trimmed));
  } else {
    throw new Error("Formato de trilha não reconhecido. Use GPX, KML ou GeoJSON.");
  }
  if (points.length < 1) {
    throw new Error("Não encontrei pontos de GPS nesse arquivo.");
  }
  return points;
}

function ringFromTuples(text: string): [number, number][] {
  return parseTuples(text).map((p) => [p.lng, p.lat]);
}

function closeRing(ring: [number, number][]): [number, number][] {
  if (ring.length < 3) return ring;
  const a = ring[0];
  const b = ring[ring.length - 1];
  if (a[0] !== b[0] || a[1] !== b[1]) return [...ring, [a[0], a[1]]];
  return ring;
}

export function parseKmlPerimeter(xml: string): GeoFeature | null {
  const polygons: [number, number][][][] = [];
  const re = /<Polygon\b[^>]*>([\s\S]*?)<\/Polygon>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml))) {
    const block = match[1];
    const outer = block.match(/<outerBoundaryIs>[\s\S]*?<coordinates>\s*([^<]+)\s*<\/coordinates>/i);
    const holes = [...block.matchAll(/<innerBoundaryIs>[\s\S]*?<coordinates>\s*([^<]+)\s*<\/coordinates>/gi)];
    const rings: [number, number][][] = [];
    if (outer) rings.push(closeRing(ringFromTuples(outer[1])));
    else {
      const any = block.match(/<coordinates>\s*([^<]+)\s*<\/coordinates>/i);
      if (any) rings.push(closeRing(ringFromTuples(any[1])));
    }
    for (const hole of holes) rings.push(closeRing(ringFromTuples(hole[1])));
    if (rings[0] && rings[0].length >= 4) polygons.push(rings);
  }
  if (!polygons.length) return null;
  if (polygons.length === 1) return feature({ type: "Polygon", coordinates: polygons[0] });
  return feature({ type: "MultiPolygon", coordinates: polygons });
}

function feature(geometry: GeoGeometry, properties: Record<string, unknown> = {}): GeoFeature {
  return { type: "Feature", geometry, properties };
}

function polygonFromUnknown(value: unknown): GeoFeature | null {
  const node = asRecord(value);
  if (!node) return null;
  if (node.type === "FeatureCollection" && Array.isArray(node.features)) {
    const found = node.features
      .map((item) => polygonFromUnknown(item))
      .filter((item): item is GeoFeature => Boolean(item));
    if (!found.length) return null;
    if (found.length === 1) return found[0];
    const coords = found.flatMap((item) =>
      item.geometry.type === "Polygon"
        ? [item.geometry.coordinates]
        : item.geometry.type === "MultiPolygon"
          ? item.geometry.coordinates
          : [],
    );
    return feature({ type: "MultiPolygon", coordinates: coords });
  }
  if (node.type === "Feature") return polygonFromUnknown(node.geometry);
  if (node.type === "Polygon" && Array.isArray(node.coordinates)) {
    return feature({ type: "Polygon", coordinates: node.coordinates as LngLat[][] });
  }
  if (node.type === "MultiPolygon" && Array.isArray(node.coordinates)) {
    return feature({ type: "MultiPolygon", coordinates: node.coordinates as LngLat[][][] });
  }
  if (node.type === "LineString" && Array.isArray(node.coordinates)) {
    const ring = closeRing(
      (node.coordinates as unknown[])
        .map((coord) => {
          const point = coordToPoint(coord, null);
          return point ? ([point.lng, point.lat] as [number, number]) : null;
        })
        .filter((item): item is [number, number] => Boolean(item)),
    );
    if (ring.length >= 4) return feature({ type: "Polygon", coordinates: [ring] });
  }
  return null;
}

export function parsePerimeterText(name: string, text: string): GeoFeature | null {
  const trimmed = text.trim();
  const lower = name.toLowerCase();
  if (lower.endsWith(".kml") || trimmed.includes("<kml") || trimmed.includes("<Polygon")) {
    return parseKmlPerimeter(trimmed);
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[") || lower.endsWith(".json") || lower.endsWith(".geojson")) {
    return polygonFromUnknown(JSON.parse(trimmed));
  }
  return null;
}

function ringArea(ring: [number, number][]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return sum / 2;
}

function groupRings(rings: [number, number][][]): [number, number][][][] {
  const polygons: [number, number][][][] = [];
  let current: [number, number][][] | null = null;
  for (const ring of rings) {
    const outer = ringArea(ring) <= 0;
    if (outer || !current) {
      current = [ring];
      polygons.push(current);
    } else {
      current.push(ring);
    }
  }
  return polygons;
}

export function shapefileToFeature(buf: Uint8Array): GeoFeature {
  if (buf.byteLength < 100) throw new Error("Shapefile inválido ou incompleto.");
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (view.getInt32(0, false) !== 9994) throw new Error("Shapefile inválido.");
  const polygons: [number, number][][][] = [];
  let offset = 100;
  while (offset + 8 <= buf.byteLength) {
    const words = view.getInt32(offset + 4, false);
    const contentBytes = words * 2;
    const start = offset + 8;
    if (contentBytes < 4 || start + 4 > buf.byteLength) break;
    const type = view.getInt32(start, true);
    const isPoly = type === 5 || type === 15 || type === 25;
    const isLine = type === 3 || type === 13 || type === 23;
    if (isPoly || isLine) {
      if (start + 44 <= buf.byteLength) {
        const numParts = view.getInt32(start + 36, true);
        const numPoints = view.getInt32(start + 40, true);
        const partsOffset = start + 44;
        const pointsOffset = partsOffset + numParts * 4;
        if (
          numParts > 0 &&
          numPoints > 0 &&
          pointsOffset + numPoints * 16 <= buf.byteLength
        ) {
          const parts: number[] = [];
          for (let i = 0; i < numParts; i++) parts.push(view.getInt32(partsOffset + i * 4, true));
          const pts: [number, number][] = [];
          for (let i = 0; i < numPoints; i++) {
            const x = view.getFloat64(pointsOffset + i * 16, true);
            const y = view.getFloat64(pointsOffset + i * 16 + 8, true);
            pts.push([x, y]);
          }
          const rings: [number, number][][] = [];
          for (let i = 0; i < parts.length; i++) {
            const from = parts[i];
            const to = i + 1 < parts.length ? parts[i + 1] : pts.length;
            rings.push(pts.slice(from, to));
          }
          if (isPoly) polygons.push(...groupRings(rings));
          else {
            for (const ring of rings) {
              if (ring.length >= 4 && ringArea(ring) !== 0) {
                const closed = closeRing(ring);
                if (haversine(
                  { lng: closed[0][0], lat: closed[0][1] },
                  { lng: closed[closed.length - 1][0], lat: closed[closed.length - 1][1] },
                ) < 1) {
                  polygons.push([closed]);
                }
              }
            }
          }
        }
      }
    }
    offset = start + contentBytes;
  }
  if (!polygons.length) {
    throw new Error("O shapefile não contém um polígono de perímetro.");
  }
  if (polygons.length === 1) return feature({ type: "Polygon", coordinates: polygons[0] });
  return feature({ type: "MultiPolygon", coordinates: polygons });
}

export function parseShapefileZip(data: Uint8Array): GeoFeature {
  const files = unzipSync(data);
  const entry = Object.keys(files).find((name) => {
    const lower = name.toLowerCase();
    return lower.endsWith(".shp") && !lower.endsWith(".shp.xml");
  });
  if (!entry) throw new Error("O ZIP não contém um arquivo .shp.");
  return shapefileToFeature(files[entry]);
}

export function geometryFromPerimeterFile(name: string, bytes: Uint8Array): GeoFeature {
  const lower = name.toLowerCase();
  if (lower.endsWith(".zip")) return parseShapefileZip(bytes);
  if (lower.endsWith(".shp")) return shapefileToFeature(bytes);
  if (lower.endsWith(".kmz")) {
    const files = unzipSync(bytes);
    const kmlName = Object.keys(files).find((item) => item.toLowerCase().endsWith(".kml"));
    if (!kmlName) throw new Error("O KMZ não contém KML.");
    const text = new TextDecoder().decode(files[kmlName]);
    const poly = parseKmlPerimeter(text);
    if (!poly) throw new Error("O KML não contém um polígono.");
    return poly;
  }
  const text = new TextDecoder().decode(bytes);
  const poly = parsePerimeterText(name, text);
  if (!poly) {
    throw new Error("Não encontrei um polígono. Envie KML, KMZ, GeoJSON ou um ZIP de shapefile.");
  }
  return poly;
}

function inRing(lng: number, lat: number, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function inPolygon(lng: number, lat: number, rings: LngLat[][]): boolean {
  if (!rings.length || !inRing(lng, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (inRing(lng, lat, rings[i])) return false;
  }
  return true;
}

export function pointInFeature(lat: number, lng: number, featureValue: GeoFeature | null): boolean | null {
  if (!featureValue) return null;
  const geometry = featureValue.geometry;
  if (geometry.type === "Polygon") return inPolygon(lng, lat, geometry.coordinates);
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.some((polygon) => inPolygon(lng, lat, polygon));
  }
  return null;
}

export function featureBounds(featureValue: GeoFeature | null): { lat: number; lng: number }[] {
  if (!featureValue) return [];
  const coords: { lat: number; lng: number }[] = [];
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      coords.push({ lng: value[0], lat: value[1] });
      return;
    }
    value.forEach(walk);
  };
  walk(featureValue.geometry.type === "GeometryCollection" ? [] : featureValue.geometry.coordinates);
  return coords;
}
