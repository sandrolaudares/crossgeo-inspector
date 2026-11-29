"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { frameBlob, localDateTimeValue, uploadCampaign, type UploadFrame } from "./capture-shared";
import { haversine, toLineString, type TrackPoint } from "@/lib/geo";
import { formatMeters } from "@/lib/format";

type Shot = UploadFrame & { accuracy: number | null };

export function MobileCapture({ inspectionId }: { inspectionId: string }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const watchRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsError, setGpsError] = useState("");
  const [track, setTrack] = useState<TrackPoint[]>([]);
  const [shots, setShots] = useState<Shot[]>([]);
  const [intervalM, setIntervalM] = useState(10);
  const [name, setName] = useState("Caminhamento");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!navigator.geolocation) {
      const timer = window.setTimeout(() => {
        setGpsError("Este navegador não informa a localização.");
      }, 0);
      return () => window.clearTimeout(timer);
    }
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const point = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setPosition(point);
        setGpsError("");
        setTrack((current) => {
          const last = current[current.length - 1];
          if (last && haversine(last, point) < 2) return current;
          return [
            ...current,
            { lat: point.lat, lng: point.lng, ele: pos.coords.altitude, timeMs: pos.timestamp },
          ];
        });
      },
      () => setGpsError("Permita a localização para gravar o caminhamento."),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 12000 },
    );
    return () => {
      if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function startCamera() {
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
    } catch {
      setCameraError("A câmera ao vivo não abriu. Use a foto do aparelho abaixo.");
    }
  }

  async function take(blob: Blob) {
    if (!position) {
      setError("Ainda não há coordenada. Espere o GPS ou autorize a localização.");
      return;
    }
    const previous = shots[shots.length - 1];
    const distanceM = previous ? previous.distanceM + haversine(previous, position) : 0;
    setShots((current) => [
      ...current,
      {
        blob,
        lat: position.lat,
        lng: position.lng,
        altitude: null,
        capturedAt: new Date().toISOString(),
        heading: null,
        distanceM,
        source: "captura",
        accuracy: position.accuracy,
      },
    ]);
    setError("");
  }

  const since = shots.length && position ? haversine(shots[shots.length - 1], position) : 0;
  const due = shots.length === 0 || since >= intervalM;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-6 text-muted-foreground">
        Feito para o celular, no próprio navegador. A trilha é gravada enquanto você caminha. Fotografe a cada {intervalM} m, ou quando quiser.
      </p>
      <div className="overflow-hidden rounded-xl border border-border bg-black">
        <video ref={videoRef} playsInline muted autoPlay className="aspect-[3/4] w-full object-cover sm:aspect-video" />
      </div>
      <canvas ref={canvasRef} className="hidden" />
      <div className="grid gap-2 rounded-xl bg-white p-3 text-sm ring-1 ring-border">
        <p>{position ? `GPS · precisão de ${Math.round(position.accuracy)} m` : "Aguardando GPS…"}</p>
        <p className="text-muted-foreground">
          Trilha com {track.length} pontos · {shots.length} fotos
          {shots.length ? ` · ${formatMeters(since)} desde a última` : ""}
        </p>
        {gpsError ? <p className="text-destructive">{gpsError}</p> : null}
        {cameraError ? <p className="text-destructive">{cameraError}</p> : null}
        {error ? <p className="text-destructive">{error}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {[5, 10, 20].map((value) => (
          <Button key={value} type="button" variant={intervalM === value ? "default" : "outline"} className="h-11" onClick={() => setIntervalM(value)}>
            {value} m
          </Button>
        ))}
      </div>
      {!cameraOn ? (
        <Button className="h-12" type="button" onClick={() => void startCamera()}>
          Abrir câmera
        </Button>
      ) : (
        <Button
          className="h-14 text-base"
          type="button"
          disabled={!due && shots.length > 0}
          onClick={async () => {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (!video || !canvas) return;
            try {
              await take(await frameBlob(video, canvas));
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Falha ao fotografar.");
            }
          }}
        >
          {due ? "Fotografar aqui" : `Fotografar em mais ${formatMeters(Math.max(0, intervalM - since))}`}
        </Button>
      )}
      <label className="text-sm">
        <span className="mb-1 block font-medium">Ou usar a câmera do aparelho</span>
        <Input
          className="h-12"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) await take(file);
          }}
        />
      </label>
      <Input className="h-10" value={name} onChange={(event) => setName(event.target.value)} aria-label="Nome da campanha" />
      <Button
        className="h-12"
        variant="outline"
        disabled={busy || shots.length === 0}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await uploadCampaign(inspectionId, {
              name: name.trim() || "Caminhamento",
              capturedAt: new Date().toISOString(),
              notes: "",
              track: track.length >= 2 ? toLineString(track) : null,
              frames: shots,
            });
            router.push(`/app/inspecao/${inspectionId}`);
            router.refresh();
          } catch (cause) {
            setBusy(false);
            setError(cause instanceof Error ? cause.message : "Falha no envio.");
          }
        }}
      >
        Salvar campanha
      </Button>
      <p className="text-xs text-muted-foreground">Início sugerido do registro: {localDateTimeValue()}.</p>
    </div>
  );
}
