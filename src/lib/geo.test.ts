import assert from "node:assert/strict";
import test from "node:test";
import { zipSync } from "fflate";
import {
  destination,
  geometryFromPerimeterFile,
  haversine,
  parseGpx,
  parseKmlTrack,
  parseTrackText,
  planFrames,
  pointInFeature,
  sampleByDistance,
  trackHasTimes,
  type TrackPoint,
} from "./geo";

test("haversine de um grau de latitude fica perto de 111 km", () => {
  const meters = haversine({ lat: -19.92, lng: -43.94 }, { lat: -18.92, lng: -43.94 });
  assert.ok(meters > 110_000 && meters < 112_000, String(meters));
});

test("amostra a trilha a cada 20 m em uma linha de 100 m", () => {
  let lat = -19.92;
  let lng = -43.94;
  const points: TrackPoint[] = [{ lat, lng, ele: 800, timeMs: 0 }];
  for (let i = 0; i < 10; i++) {
    const next = destination(lat, lng, 90, 10);
    lat = next.lat;
    lng = next.lng;
    points.push({ lat, lng, ele: 800, timeMs: (i + 1) * 1000 });
  }
  const samples = sampleByDistance(points, 20);
  const distances = samples.map((sample) => Math.round(sample.distanceM));
  assert.deepEqual(distances, [0, 20, 40, 60, 80, 100]);
  assert.ok(Math.abs(samples[1].lng - points[0].lng) > 0);
});

test("deslocamento alinha o tempo do vídeo ao GPS", () => {
  const samples = [
    { lat: 0, lng: 0, ele: null, timeMs: 1_700_000_000_000, distanceM: 0, heading: 90 },
    { lat: 0, lng: 0.001, ele: null, timeMs: 1_700_000_010_000, distanceM: 20, heading: 90 },
    { lat: 0, lng: 0.002, ele: null, timeMs: 1_700_000_020_000, distanceM: 40, heading: 90 },
  ];
  const planned = planFrames({
    samples,
    offsetSec: 5,
    videoDurationSec: 30,
    hasTimes: true,
  });
  assert.equal(planned[0].skipped, true);
  assert.ok(Math.abs((planned[1].videoTime ?? 0) - 5) < 0.01);
  assert.equal(planned[2].skipped, false);
  assert.ok(Math.abs((planned[2].videoTime ?? 0) - 15) < 0.01);
});

test("sem horário, o vídeo é distribuído pelo comprimento", () => {
  const samples = [
    { lat: 0, lng: 0, ele: null, timeMs: null, distanceM: 0, heading: null },
    { lat: 0, lng: 1, ele: null, timeMs: null, distanceM: 50, heading: 90 },
    { lat: 0, lng: 2, ele: null, timeMs: null, distanceM: 100, heading: 90 },
  ];
  const planned = planFrames({
    samples,
    offsetSec: 0,
    videoDurationSec: 10,
    hasTimes: false,
  });
  assert.equal(planned[0].videoTime, 0);
  assert.ok(Math.abs((planned[1].videoTime ?? 0) - 5) < 0.01);
  assert.ok(Math.abs((planned[2].videoTime ?? 0) - 9.999) < 0.01);
});

test("lê GPX e KML", () => {
  const gpx = `<?xml version="1.0"?>
    <gpx version="1.1"><trk><trkseg>
      <trkpt lat="-19.92" lon="-43.94"><ele>800</ele><time>2026-03-12T15:00:00Z</time></trkpt>
      <trkpt lat="-19.921" lon="-43.939"><ele>801</ele><time>2026-03-12T15:00:10Z</time></trkpt>
    </trkseg></trk></gpx>`;
  const points = parseGpx(gpx);
  assert.equal(points.length, 2);
  assert.equal(trackHasTimes(points), true);
  assert.equal(points[0].ele, 800);
  const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><LineString><coordinates>
      -43.94,-19.92,800 -43.93,-19.92,801
    </coordinates></LineString></Placemark></Document></kml>`;
  const line = parseKmlTrack(kml);
  assert.equal(line.length, 2);
  assert.equal(line[0].lng, -43.94);
  const fromName = parseTrackText("trilha.gpx", gpx);
  assert.equal(fromName.length, 2);
});

test("ponto dentro e fora do polígono, inclusive shapefile zip", () => {
  const ring: [number, number][] = [
    [-43.94, -19.91],
    [-43.93, -19.91],
    [-43.93, -19.92],
    [-43.94, -19.92],
    [-43.94, -19.91],
  ];
  const shp = buildPolygonShp(ring);
  const zipped = zipSync({ "perimetro.shp": shp });
  const feature = geometryFromPerimeterFile("perimetro.zip", zipped);
  assert.equal(pointInFeature(-19.915, -43.935, feature), true);
  assert.equal(pointInFeature(-19.915, -43.95, feature), false);
  const geojson = JSON.stringify({
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [ring] },
  });
  const fromText = geometryFromPerimeterFile("area.geojson", new TextEncoder().encode(geojson));
  assert.equal(pointInFeature(-19.915, -43.935, fromText), true);
});

function buildPolygonShp(ring: [number, number][]) {
  const numParts = 1;
  const numPoints = ring.length;
  const contentBytes = 4 + 32 + 4 + 4 + numParts * 4 + numPoints * 16;
  const fileBytes = 100 + 8 + contentBytes;
  const buf = new Uint8Array(fileBytes);
  const view = new DataView(buf.buffer);
  view.setInt32(0, 9994, false);
  view.setInt32(24, fileBytes / 2, false);
  view.setInt32(28, 1000, true);
  view.setInt32(32, 5, true);
  const xs = ring.map((point) => point[0]);
  const ys = ring.map((point) => point[1]);
  view.setFloat64(36, Math.min(...xs), true);
  view.setFloat64(44, Math.min(...ys), true);
  view.setFloat64(52, Math.max(...xs), true);
  view.setFloat64(60, Math.max(...ys), true);
  view.setInt32(100, 1, false);
  view.setInt32(104, contentBytes / 2, false);
  view.setInt32(108, 5, true);
  view.setFloat64(112, Math.min(...xs), true);
  view.setFloat64(120, Math.min(...ys), true);
  view.setFloat64(128, Math.max(...xs), true);
  view.setFloat64(136, Math.max(...ys), true);
  view.setInt32(144, numParts, true);
  view.setInt32(148, numPoints, true);
  view.setInt32(152, 0, true);
  ring.forEach((point, index) => {
    const at = 156 + index * 16;
    view.setFloat64(at, point[0], true);
    view.setFloat64(at + 8, point[1], true);
  });
  return buf;
}
