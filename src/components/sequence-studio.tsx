"use client";

import { useState } from "react";
import { zipSync } from "fflate";
import obra from "@/data/obra.json";
import { haversine, parseGpx, pointAlong, type TrackPoint } from "@/lib/geo";
import { StreetViewer, type ViewerFrame } from "./street-viewer";
import { Button } from "@/components/ui/button";

const demoFrames: ViewerFrame[] = obra.photos.slice(0, 8).map((photo, index) => ({
  id: `demo-seq-${index + 1}`,
  src: `/obra/${photo.file}`,
  lat: photo.lat,
  lng: photo.lng,
  label: `${photo.capture_date} · ${photo.phase}`,
  credit: `${photo.author} · ${photo.license}`,
}));

export function SequenceStudio() {
  const [frames, setFrames] = useState<ViewerFrame[] | null>(null);
  const [pano, setPano] = useState(false);
  const [progress, setProgress] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [vertices, setVertices] = useState<{ lat: number; lng: number }[]>([]);
  const active = frames ?? demoFrames;

  async function extract(file: File, interval: number, gpxText: string) {
    if (file.size > 500 * 1024 * 1024) {
      setProgress("O vídeo passa de 500 MB.");
      return;
    }
    setProgress("Lendo o vídeo…");
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.src = url;
    video.muted = true;
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("Não foi possível ler o vídeo."));
    });
    const wide = video.videoWidth / Math.max(video.videoHeight, 1) > 1.9;
    setPano(wide);
    const drawn = vertices.map((vertex) => ({ lat: vertex.lat, lng: vertex.lng, ele: null, timeMs: null }));
    const track = gpxText ? parseGpx(gpxText) : drawn;
    const length = trackLength(track);
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(960, video.videoWidth || 960);
    canvas.height = Math.round(canvas.width * ((video.videoHeight || 540) / (video.videoWidth || 960)));
    const ctx = canvas.getContext("2d");
    const next: ViewerFrame[] = [];
    const steps = Math.max(1, Math.floor(video.duration / interval));
    for (let i = 0; i < steps; i += 1) {
      const time = i * interval;
      video.currentTime = time;
      await new Promise((resolve) => {
        video.onseeked = resolve;
      });
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
      if (!blob) continue;
      const fraction = video.duration ? time / video.duration : 0;
      const point = length > 0 ? pointAlong(track, fraction * length) : null;
      const src = URL.createObjectURL(blob);
      next.push({
        id: `vid-${i + 1}`,
        src,
        lat: point?.lat ?? obra.project.lat,
        lng: point?.lng ?? obra.project.lng,
        label: `${time.toFixed(0)} s`,
        credit: wide ? "Quadro equiretangular extraído no navegador" : "Quadro extraído no navegador",
      });
      setProgress(`${i + 1} de ${steps}`);
    }
    URL.revokeObjectURL(url);
    setFrames(next);
    setProgress(next.length ? `${next.length} quadros prontos` : "Nenhum quadro saiu do vídeo.");
  }

  async function downloadZip() {
    const files: Record<string, Uint8Array> = {};
    const features = [];
    for (const frame of active) {
      const response = await fetch(frame.src);
      files[`${frame.id}.jpg`] = new Uint8Array(await response.arrayBuffer());
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [frame.lng, frame.lat] },
        properties: { id: frame.id, rotulo: frame.label, credito: frame.credit },
      });
    }
    files["sequencia.geojson"] = new TextEncoder().encode(JSON.stringify({ type: "FeatureCollection", features }));
    const zipped = zipSync(files);
    const blob = new Blob([zipped], { type: "application/zip" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "sequencia.zip";
    link.click();
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <StreetViewer
        key={active[0]?.id ?? "demo"}
        title={frames ? "Sequência extraída do vídeo" : "Sequência de demonstração"}
        disclaimer={
          frames
            ? "Quadros extraídos neste navegador. Se não houver GPX nem rota desenhada, o ponto usado é o da Arena de Pernambuco. Um vídeo com proporção próxima de 2:1 entra como panorama."
            : "Demonstração aberta com fotos licenciadas da Arena de Pernambuco, no ponto do estádio (−8,04056, −35,00833). Não é um arquivo de vídeo. A extração de mp4, mov ou webm fica no formulário abaixo e exige conta para gravar no projeto."
        }
        frames={active}
        pano={pano}
        onMapClick={
          drawing
            ? (lat, lng) => setVertices((current) => [...current, { lat, lng }])
            : undefined
        }
        initialAnnotations={
          frames
            ? []
            : [
                {
                  id: "ann-seq-demo",
                  category: "outro",
                  severity: "media",
                  note: "Trecho inicial da estrutura, lido nas fotos de março de 2012. Estimativa visual.",
                  assignee: "Leitura da demonstração",
                  dueOn: "2012-06-30",
                  targetIds: ["demo-seq-1", "demo-seq-2"],
                  mark: null,
                },
              ]
        }
      />
      <section className="rounded-2xl bg-white p-4 ring-1 ring-border">
        <h2 className="font-heading text-lg font-semibold">Enviar um vídeo</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Até 500 MB. O navegador tira um quadro a cada intervalo. Com um GPX, ou com uma rota clicada no mapa, os quadros se espaçam ao longo do caminho. Sem trilha, o ponto usado é o da Arena de Pernambuco.
        </p>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const file = data.get("video");
            const gpx = data.get("gpx");
            if (!(file instanceof File) || !file.size) return;
            const interval = Number(data.get("interval") || 1);
            const readGpx = gpx instanceof File && gpx.size ? gpx.text() : Promise.resolve("");
            void readGpx.then((text) => extract(file, interval, text)).catch((error: Error) => setProgress(error.message));
          }}
        >
          <input name="video" type="file" accept="video/mp4,video/quicktime,video/webm" className="text-sm" required />
          <input name="gpx" type="file" accept=".gpx,application/gpx+xml" className="text-sm" />
          <label className="text-sm">
            Intervalo (s)
            <input name="interval" type="number" min={1} max={30} defaultValue={2} className="mt-1 h-10 w-full rounded-lg border border-input px-3" />
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" className="h-10">Extrair quadros</Button>
            <Button type="button" variant="outline" className="h-10" onClick={() => void downloadZip()}>
              ZIP + GeoJSON
            </Button>
          </div>
        </form>
        <p className="mt-3 text-sm">{progress}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" variant={drawing ? "default" : "outline"} className="h-9" onClick={() => setDrawing((value) => !value)}>
            {drawing ? "Clique o mapa para a rota" : "Desenhar rota no mapa"}
          </Button>
          <Button type="button" variant="outline" className="h-9" onClick={() => setVertices((current) => current.slice(0, -1))}>
            Desfazer ponto
          </Button>
          <span className="text-xs text-muted-foreground">{vertices.length} ponto(s) na rota</span>
        </div>
      </section>
    </div>
  );
}

function trackLength(points: TrackPoint[]) {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) total += haversine(points[i - 1], points[i]);
  return total;
}
