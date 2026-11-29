"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PhotoMap } from "./photo-map";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  frameBlob,
  localDateTimeValue,
  seekVideo,
  uploadCampaign,
} from "./capture-shared";
import {
  parseTrackText,
  planFrames,
  pointAlong,
  pointAtTime,
  sampleByDistance,
  toLineString,
  trackHasTimes,
  trackLength,
  type TrackPoint,
} from "@/lib/geo";
import { formatMeters } from "@/lib/format";

export function VideoExtract({ inspectionId }: { inspectionId: string }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [trackLabel, setTrackLabel] = useState("");
  const [intervalM, setIntervalM] = useState(10);
  const [offset, setOffset] = useState(0);
  const [name, setName] = useState("Campanha de campo");
  const [capturedAt, setCapturedAt] = useState(localDateTimeValue());
  const [duration, setDuration] = useState<number | null>(null);
  const [cursor, setCursor] = useState<{ lat: number; lng: number } | null>(null);
  const [previews, setPreviews] = useState<{ url: string; distanceM: number }[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  const length = useMemo(() => trackLength(points), [points]);
  const timed = trackHasTimes(points);

  async function onTrack(file: File) {
    setError("");
    const text = await file.text();
    try {
      const parsed = parseTrackText(file.name, text);
      setPoints(parsed);
      setTrackLabel(`${file.name} · ${parsed.length} pontos · ${formatMeters(trackLength(parsed))}`);
      setInfo(
        trackHasTimes(parsed)
          ? "A trilha tem horários. O vídeo é alinhado pelo tempo, com o deslocamento abaixo."
          : "A trilha não tem horários. Os quadros serão distribuídos ao longo da duração do vídeo.",
      );
    } catch (cause) {
      setPoints([]);
      setError(cause instanceof Error ? cause.message : "Falha ao ler a trilha.");
    }
  }

  function locate(videoTime: number) {
    if (!points.length) return null;
    if (timed) {
      const start = points.find((point) => point.timeMs != null)?.timeMs;
      if (start == null) return null;
      return pointAtTime(points, start + (videoTime + offset) * 1000);
    }
    if (!duration || length <= 0) return points[0];
    return pointAlong(points, ((videoTime + offset) / duration) * length);
  }

  async function extract() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !points.length) return;
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      setError("O vídeo ainda não carregou. Espere a duração aparecer e tente de novo.");
      return;
    }
    setBusy(true);
    setError("");
    setPreviews([]);
    try {
      const samples = sampleByDistance(points, intervalM);
      const planned = planFrames({
        samples,
        offsetSec: offset,
        videoDurationSec: video.duration,
        hasTimes: timed,
      });
      const usable = planned.filter((frame) => !frame.skipped && frame.videoTime != null);
      if (!usable.length) {
        throw new Error("Nenhum quadro caiu dentro do vídeo. Ajuste o deslocamento ou o intervalo.");
      }
      const frames: Parameters<typeof uploadCampaign>[1]["frames"] = [];
      const urls: { url: string; distanceM: number }[] = [];
      for (let index = 0; index < usable.length; index++) {
        const frame = usable[index];
        await seekVideo(video, frame.videoTime ?? 0);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const blob = await frameBlob(video, canvas);
        frames.push({
          blob,
          lat: frame.lat,
          lng: frame.lng,
          altitude: frame.ele,
          capturedAt: frame.capturedAt,
          heading: frame.heading,
          distanceM: frame.distanceM,
          source: "video",
        });
        urls.push({ url: URL.createObjectURL(blob), distanceM: frame.distanceM });
        setProgress((index + 1) / usable.length);
        setPreviews(urls.slice());
      }
      const skipped = planned.length - usable.length;
      setInfo(
        `${usable.length} quadros prontos${skipped ? ` · ${skipped} ficaram fora do vídeo e foram ignorados` : ""}. Confira e envie.`,
      );
      setBusy(false);
      setProgress(null);
      (video as HTMLVideoElement & { __frames?: typeof frames }).__frames = frames;
    } catch (cause) {
      setBusy(false);
      setProgress(null);
      setError(cause instanceof Error ? cause.message : "Falha na extração.");
    }
  }

  async function send() {
    const video = videoRef.current as (HTMLVideoElement & { __frames?: Parameters<typeof uploadCampaign>[1]["frames"] }) | null;
    const frames = video?.__frames;
    if (!frames?.length) {
      setError("Extraia os quadros antes de enviar.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await uploadCampaign(inspectionId, {
        name: name.trim() || "Campanha",
        capturedAt: new Date(capturedAt).toISOString(),
        notes: "",
        track: toLineString(points),
        frames,
      });
      router.push(`/app/inspecao/${inspectionId}`);
      router.refresh();
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : "Falha no envio.");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-3">
        <p className="text-sm leading-6 text-muted-foreground">
          O vídeo não sai deste navegador. Só os quadros escolhidos, já georreferenciados, são enviados.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Vídeo do celular</span>
            <Input
              className="h-10"
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                if (videoUrl) URL.revokeObjectURL(videoUrl);
                setVideoUrl(URL.createObjectURL(file));
                setPreviews([]);
              }}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Trilha GPS</span>
            <Input
              className="h-10"
              type="file"
              accept=".gpx,.kml,.geojson,.json"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onTrack(file);
              }}
            />
          </label>
        </div>
        {trackLabel ? <p className="text-sm">{trackLabel}</p> : null}
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            playsInline
            muted
            className="max-h-72 w-full rounded-xl bg-black"
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            onTimeUpdate={(event) => setCursor(locate(event.currentTarget.currentTime))}
          />
        ) : (
          <div className="grid h-40 place-items-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
            Nenhum vídeo selecionado
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="intervalo">Intervalo entre quadros</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {[5, 10, 20].map((value) => (
                <Button key={value} type="button" variant={intervalM === value ? "default" : "outline"} className="h-10" onClick={() => setIntervalM(value)}>
                  {value} m
                </Button>
              ))}
              <Input
                id="intervalo"
                className="h-10 w-24"
                type="number"
                min={1}
                max={200}
                value={intervalM}
                onChange={(event) => setIntervalM(Math.max(1, Number(event.target.value) || 1))}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="offset">O vídeo começa quantos segundos após o primeiro ponto do GPS?</Label>
            <Input
              id="offset"
              className="mt-2 h-10"
              type="number"
              step="0.1"
              value={offset}
              onChange={(event) => setOffset(Number(event.target.value) || 0)}
            />
            <p className="mt-1 text-xs text-muted-foreground">Use valor negativo se o vídeo começou antes do GPS.</p>
          </div>
        </div>
        {cursor ? (
          <p className="text-xs text-muted-foreground">
            Posição sincronizada agora: {cursor.lat.toFixed(6)}, {cursor.lng.toFixed(6)}
          </p>
        ) : null}
        {progress != null ? (
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        ) : null}
        {info ? <p className="text-sm text-primary">{info}</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="campanha">Nome da campanha</Label>
            <Input id="campanha" className="mt-1.5 h-10" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="quando">Data da campanha</Label>
            <Input id="quando" className="mt-1.5 h-10" type="datetime-local" value={capturedAt} onChange={(event) => setCapturedAt(event.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="h-10" type="button" disabled={busy || !videoUrl || points.length < 1 || duration == null} onClick={() => void extract()}>
            Extrair quadros
          </Button>
          <Button className="h-10" type="button" variant="outline" disabled={busy || previews.length === 0} onClick={() => void send()}>
            Enviar campanha
          </Button>
        </div>
        {previews.length ? (
          <div className="flex min-w-0 gap-2 overflow-x-auto">
            {previews.map((preview) => (
              <figure key={preview.url} className="shrink-0">
                <img src={preview.url} alt="" className="h-20 w-32 rounded-md object-cover" />
                <figcaption className="text-xs text-muted-foreground">{formatMeters(preview.distanceM)}</figcaption>
              </figure>
            ))}
          </div>
        ) : null}
      </div>
      <div className="h-80 overflow-hidden rounded-xl border border-border">
        <PhotoMap
          frames={
            cursor
              ? [{ id: "cursor", lat: cursor.lat, lng: cursor.lng, color: "#0B5D3B", highlighted: true, dimmed: false, severity: null }]
              : []
          }
          tracks={points.length ? [{ id: "track", color: "#0B5D3B", coordinates: toLineString(points).coordinates }] : []}
          perimeter={null}
          onSelect={() => undefined}
        />
      </div>
    </div>
  );
}
