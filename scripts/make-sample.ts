import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { destination } from "../src/lib/geo";

const dir = path.join(process.cwd(), "samples");
mkdirSync(dir, { recursive: true });

let lat = -19.9229;
let lng = -43.9385;
const start = Date.parse("2026-03-12T14:00:00Z");
const points: { lat: number; lng: number; time: string }[] = [];
for (let second = 0; second <= 8; second++) {
  points.push({
    lat,
    lng,
    time: new Date(start + second * 1000).toISOString().replace(".000", ""),
  });
  const next = destination(lat, lng, 90, 5);
  lat = next.lat;
  lng = next.lng;
}

const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="CrossGeo Inspector">
  <trk><name>Amostra sintetica</name><trkseg>
${points
  .map(
    (point) =>
      `    <trkpt lat="${point.lat.toFixed(6)}" lon="${point.lng.toFixed(6)}"><ele>850</ele><time>${point.time}</time></trkpt>`,
  )
  .join("\n")}
  </trkseg></trk>
</gpx>
`;
writeFileSync(path.join(dir, "trilha-sintetica.gpx"), gpx);

const video = path.join(dir, "video-sintetico.mp4");
const ffmpeg = spawnSync(
  "ffmpeg",
  [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=0x0B5D3B:s=640x360:d=8",
    "-vf",
    "drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='%{pts\\:hms}':fontsize=36:fontcolor=white:x=24:y=40",
    "-pix_fmt",
    "yuv420p",
    "-an",
    video,
  ],
  { stdio: "inherit" },
);
if (ffmpeg.status !== 0) {
  process.exit(ffmpeg.status ?? 1);
}
console.log(`Amostra em ${dir}`);
