/* eslint-disable react-hooks/exhaustive-deps --
   Gravação é um fluxo imperativo (MediaRecorder, GPS, IndexedDB) guardado em refs; a tela lê só o estado "stats". */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { frameBlob } from "@/components/capture-shared";
import { haversine } from "@/lib/geo";
import { formatMeters } from "@/lib/format";
import {
  newClientId,
  patchRecording,
  putBlob,
  putChunk,
  putRecording,
  type Collection,
  type FrameMeta,
  type NoteMeta,
  type Recording,
} from "@/lib/coletor/db";
import { syncAll } from "@/lib/coletor/sync";
import { NoteSheet, formatClock, type NoteDraft } from "./note-sheet";
import { TrackMap } from "./track-map";

/** Gravação: limite de duração e de espaço livre no aparelho. */
/** Até 12 minutos por gravação (~150 MB a 1,5 Mbit/s): o volume do servidor tem 1 GB. */
export const MAX_RECORDING_S = 12 * 60;
const MIN_FREE_BYTES = 200 * 1024 * 1024;
const TIMESLICE_MS = 3000;
const VIDEO_BPS = 1_500_000;

type Pos = { lat: number; lng: number; acc: number | null; heading: number | null; ele: number | null; ts: number };

export function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  const options = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return options.find((type) => MediaRecorder.isTypeSupported?.(type)) ?? "";
}

export function liveRecordingSupported() {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
}

export function Recorder({ collection, onClose }: { collection: Collection; onClose: (recId: string | null) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recIdRef = useRef<string | null>(null);
  const startedRef = useRef<number>(0);
  const chunkIdx = useRef(0);
  const sizeRef = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const trackRef = useRef<Recording["track"]>([]);
  const framesRef = useRef<FrameMeta[]>([]);
  const notesRef = useRef<NoteMeta[]>([]);
  const lastAutoRef = useRef<Pos | null>(null);
  const distanceRef = useRef(0);
  const posRef = useRef<Pos | null>(null);
  const wakeRef = useRef<{ release: () => Promise<void> } | null>(null);
  const fileModeStart = useRef<number>(0);

  const [mode] = useState<"camera" | "arquivo">(() => (liveRecordingSupported() ? "camera" : "arquivo"));
  const [phase, setPhase] = useState<"preparando" | "pronto" | "gravando" | "salvando">("preparando");
  const [cameraError, setCameraError] = useState("");
  const [audio, setAudio] = useState(true);
  const [position, setPosition] = useState<Pos | null>(null);
  const [gpsError, setGpsError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [stats, setStats] = useState({
    points: 0,
    distance: 0,
    notes: 0,
    frames: 0,
    line: [] as [number, number][],
    dots: [] as { lat: number; lng: number; color: string }[],
  });
  function bump() {
    setStats({
      points: trackRef.current.length,
      distance: distanceRef.current,
      notes: notesRef.current.length,
      frames: framesRef.current.length,
      line: trackRef.current.map(([lng, lat]) => [lng, lat] as [number, number]),
      dots: framesRef.current.filter((frame) => frame.kind === "nota").map((frame) => ({ lat: frame.lat, lng: frame.lng, color: "#C2410C" })),
    });
  }
  const [autoEvery, setAutoEvery] = useState(50);
  const [sheet, setSheet] = useState<{ blob: Blob; t: number; pos: Pos | null } | null>(null);
  const [message, setMessage] = useState("");
  const [free, setFree] = useState<number | null>(null);
  const [name, setName] = useState(() => `Gravação ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`);
  const recording = phase === "gravando";

  // GPS contínuo (antes e durante a gravação).
  useEffect(() => {
    if (!navigator.geolocation) {
      const timer = window.setTimeout(() => setGpsError("Este aparelho não informa a localização."), 0);
      return () => window.clearTimeout(timer);
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const point: Pos = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: pos.coords.accuracy ?? null,
          heading: Number.isFinite(pos.coords.heading) ? pos.coords.heading : null,
          ele: pos.coords.altitude,
          ts: pos.timestamp || Date.now(),
        };
        posRef.current = point;
        setPosition(point);
        setGpsError("");
        onPosition(point);
      },
      () => setGpsError("Permita a localização para gravar a trilha."),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // Câmera traseira.
  const openCamera = useCallback(async (withAudio: boolean) => {
    if (mode !== "camera") {
      setPhase("pronto");
      return;
    }
    setCameraError("");
    streamRef.current?.getTracks().forEach((track) => track.stop());
    const video = { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: withAudio });
      } catch (error) {
        if (!withAudio) throw error;
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        setAudio(false);
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setPhase("pronto");
    } catch {
      setCameraError("A câmera não abriu. Autorize a câmera nas permissões do navegador ou use a câmera do aparelho abaixo.");
      setPhase("pronto");
    }
  }, [mode]);

  useEffect(() => {
    const timer = window.setTimeout(() => void openCamera(true), 0);
    return () => {
      window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      void wakeRef.current?.release().catch(() => undefined);
    };
  }, [openCamera]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const seconds = (Date.now() - startedRef.current) / 1000;
      setElapsed(seconds);
      if (seconds >= MAX_RECORDING_S) {
        setMessage("Limite de 12 minutos atingido: gravação encerrada e guardada. Comece outra para continuar o trecho.");
        void stop();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [recording]);

  async function checkSpace() {
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (!estimate?.quota) return;
      const left = estimate.quota - (estimate.usage ?? 0);
      setFree(left);
      if (recording && left < MIN_FREE_BYTES) {
        setMessage("Pouco espaço livre no aparelho: gravação encerrada e guardada.");
        void stop();
      }
    } catch {
      /* sem estimativa */
    }
  }

  function videoT() {
    if (!startedRef.current) return 0;
    return Math.max(0, (Date.now() - startedRef.current) / 1000);
  }

  function onPosition(point: Pos) {
    if (!recIdRef.current || !startedRef.current) return;
    const t = Math.max(0, (point.ts - startedRef.current) / 1000);
    const last = trackRef.current[trackRef.current.length - 1];
    if (last) {
      const step = haversine({ lat: last[1], lng: last[0] }, point);
      if (step < 1.5) return;
      distanceRef.current += step;
    }
    trackRef.current.push([Number(point.lng.toFixed(7)), Number(point.lat.toFixed(7)), Number(t.toFixed(2)), point.acc != null ? Math.round(point.acc) : null]);
    bump();
    if (mode === "camera" && autoEveryRef.current > 0) {
      const ref = lastAutoRef.current;
      if (!ref || haversine(ref, point) >= autoEveryRef.current) {
        lastAutoRef.current = point;
        void snapshot("auto");
      }
    }
  }
  const autoEveryRef = useRef(autoEvery);
  useEffect(() => {
    autoEveryRef.current = autoEvery;
  }, [autoEvery]);

  async function grab(): Promise<Blob | null> {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return null;
    try {
      return await frameBlob(video, canvas);
    } catch {
      return null;
    }
  }

  async function addFrame(blob: Blob, kind: FrameMeta["kind"], t: number, pos: Pos | null) {
    const recId = recIdRef.current;
    if (!recId) return null;
    const p = pos ?? posRef.current;
    if (!p) {
      setMessage("Sem GPS ainda: a foto não foi guardada. Espere a localização.");
      return null;
    }
    const frame: FrameMeta = {
      id: newClientId("fr"),
      t: Number(t.toFixed(2)),
      lat: p.lat,
      lng: p.lng,
      acc: p.acc,
      heading: p.heading,
      capturedAt: new Date().toISOString(),
      kind,
      distanceM: Math.round(distanceRef.current),
    };
    await putBlob(frame.id, blob);
    framesRef.current.push(frame);
    await save();
    bump();
    return frame;
  }

  async function snapshot(kind: "auto" | "foto") {
    const blob = await grab();
    if (!blob) return;
    await addFrame(blob, kind, videoT(), posRef.current);
    if (kind === "foto") setMessage("Foto guardada no aparelho.");
  }

  function save() {
    const recId = recIdRef.current;
    if (!recId) return Promise.resolve();
    const run = () =>
      patchRecording(recId, (cur) => ({
        ...cur,
        name: name.trim() || cur.name,
        size: sizeRef.current,
        chunkCount: chunkIdx.current,
        durationS: Number(videoT().toFixed(2)),
        track: [...trackRef.current],
        frames: [...framesRef.current],
        notes: [...notesRef.current],
      }));
    queue.current = queue.current.then(run, run);
    return queue.current;
  }

  async function start() {
    setMessage("");
    const recId = newClientId("rec");
    const now = Date.now();
    const base: Recording = {
      id: recId,
      collectionId: collection.id,
      name: name.trim() || "Gravação no celular",
      startedAt: new Date(now).toISOString(),
      startedMs: now,
      durationS: 0,
      mime: "",
      size: 0,
      chunkCount: 0,
      mode,
      state: "gravando",
      track: [],
      frames: [],
      notes: [],
      campaignId: null,
      uploaded: 0,
      attempts: 0,
      nextTryAt: 0,
      lastError: "",
      syncedAt: null,
      videoFreed: false,
    };
    trackRef.current = [];
    framesRef.current = [];
    notesRef.current = [];
    distanceRef.current = 0;
    chunkIdx.current = 0;
    sizeRef.current = 0;
    lastAutoRef.current = null;
    void navigator.storage?.persist?.().catch(() => undefined);
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
      wakeRef.current = (await nav.wakeLock?.request("screen")) ?? null;
    } catch {
      wakeRef.current = null;
    }

    if (mode === "camera" && streamRef.current) {
      const mime = pickMime() ?? "";
      const recorder = new MediaRecorder(streamRef.current, mime ? { mimeType: mime, videoBitsPerSecond: VIDEO_BPS } : { videoBitsPerSecond: VIDEO_BPS });
      base.mime = recorder.mimeType || mime || "video/webm";
      await putRecording(base);
      recIdRef.current = recId;
      recorder.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0) return;
        const idx = chunkIdx.current++;
        const blob = event.data;
        sizeRef.current += blob.size;
        const job = () => putChunk(recId, idx, blob).then(() => undefined);
        queue.current = queue.current.then(job, job);
        void save();
        void checkSpace();
      };
      recorder.onstart = () => {
        startedRef.current = Date.now();
        void patchRecording(recId, (cur) => ({ ...cur, startedMs: startedRef.current, startedAt: new Date(startedRef.current).toISOString() }));
        if (posRef.current) onPosition({ ...posRef.current, ts: startedRef.current });
        window.setTimeout(() => {
          lastAutoRef.current = posRef.current;
          void snapshot("auto");
        }, 1200);
      };
      recorderRef.current = recorder;
      recorder.start(TIMESLICE_MS);
      startedRef.current = Date.now();
      setPhase("gravando");
    } else {
      // Sem gravação ao vivo: grava a trilha e o vídeo vem da câmera do aparelho.
      await putRecording(base);
      recIdRef.current = recId;
      startedRef.current = Date.now();
      if (posRef.current) onPosition({ ...posRef.current, ts: startedRef.current });
      setPhase("gravando");
    }
    setElapsed(0);
  }

  async function stop() {
    const recId = recIdRef.current;
    if (!recId || phase === "salvando") return;
    setPhase("salvando");
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      await new Promise<void>((resolve) => {
        recorder.addEventListener("stop", () => resolve(), { once: true });
        recorder.stop();
      });
    }
    await queue.current.catch(() => undefined);
    await save();
    await patchRecording(recId, (cur) => ({ ...cur, state: cur.mode === "arquivo" && cur.size === 0 ? "pendente" : "pendente" }));
    void wakeRef.current?.release().catch(() => undefined);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    recIdRef.current = null;
    void syncAll();
    onClose(recId);
  }

  async function onVideoFile(file: File) {
    const recId = recIdRef.current;
    if (!recId) return;
    const duration = await new Promise<number>((resolve) => {
      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? probe.duration : 0);
      probe.onerror = () => resolve(0);
      probe.src = URL.createObjectURL(file);
    });
    await putChunk(recId, 0, file);
    chunkIdx.current = 1;
    sizeRef.current = file.size;
    await patchRecording(recId, (cur) => ({ ...cur, mime: file.type || "video/mp4", size: file.size, chunkCount: 1 }));
    // O vídeo começou quando o botão foi tocado; a trilha passa a contar desse instante.
    const offset = (fileModeStart.current - startedRef.current) / 1000;
    trackRef.current = trackRef.current
      .map(([lng, lat, t, acc]) => [lng, lat, Number((t - offset).toFixed(2)), acc] as Recording["track"][number])
      .filter((point) => point[2] >= -1 && (!duration || point[2] <= duration + 2));
    framesRef.current = framesRef.current.map((frame) => ({ ...frame, t: Number((frame.t - offset).toFixed(2)) }));
    startedRef.current = fileModeStart.current;
    await patchRecording(recId, (cur) => ({ ...cur, startedMs: fileModeStart.current, startedAt: new Date(fileModeStart.current).toISOString() }));
    await save();
    if (duration) await patchRecording(recId, (cur) => ({ ...cur, durationS: Number(duration.toFixed(2)) }));
    setMessage(`Vídeo de ${formatClock(duration)} guardado no aparelho.`);
  }


  return (
    <div className="flex flex-col gap-3" data-recorder>
      {mode === "camera" ? (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video ref={videoRef} playsInline muted autoPlay className="aspect-[3/4] max-h-[52vh] w-full object-cover" data-preview />
          <div className="absolute left-2 top-2 flex flex-wrap gap-1.5 text-xs font-semibold">
            {recording ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C2410C] px-2.5 py-1 text-white" data-rec-badge>
                <span className="size-2 animate-pulse rounded-full bg-white" /> REC {formatClock(elapsed)}
              </span>
            ) : null}
            <span className="rounded-full bg-black/60 px-2.5 py-1 text-white">
              {position ? `GPS ±${Math.round(position.acc ?? 0)} m` : "Aguardando GPS…"}
            </span>
          </div>
          {phase === "preparando" ? (
            <p className="absolute inset-0 flex items-center justify-center text-sm text-white">Abrindo a câmera…</p>
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-sand p-3 text-sm text-amber-950">
          Este navegador não grava vídeo direto na página. A trilha GPS é gravada aqui e o vídeo é feito pela câmera do
          aparelho (o tempo do vídeo fica alinhado ao momento em que você toca em “Gravar vídeo”).
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-white p-3 text-center text-xs ring-1 ring-border">
        <div>
          <p className="text-base font-bold text-[#0B5D3B]" data-track-count>{stats.points}</p>
          <p className="text-muted-foreground">pontos GPS</p>
        </div>
        <div>
          <p className="text-base font-bold text-[#0B5D3B]">{formatMeters(stats.distance)}</p>
          <p className="text-muted-foreground">percorridos</p>
        </div>
        <div>
          <p className="text-base font-bold text-[#0B5D3B]" data-note-count>{stats.notes}</p>
          <p className="text-muted-foreground">anotações · {stats.frames} fotos</p>
        </div>
      </div>
      {gpsError ? <p className="text-sm text-destructive">{gpsError}</p> : null}
      {cameraError ? <p className="text-sm text-destructive">{cameraError}</p> : null}
      {message ? <p className="text-sm text-primary" data-recorder-message>{message}</p> : null}

      {!recording && phase !== "salvando" ? (
        <>
          <input
            className="h-11 w-full rounded-lg border border-input bg-white px-2.5 text-sm"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Nome da gravação"
          />
          {mode === "camera" ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={audio}
                onChange={(event) => {
                  setAudio(event.target.checked);
                  void openCamera(event.target.checked);
                }}
              />
              Gravar áudio (narração do coletor)
            </label>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Foto automática:</span>
            {[0, 25, 50, 100].map((value) => (
              <Button key={value} type="button" variant={autoEvery === value ? "default" : "outline"} className="h-9 px-3" onClick={() => setAutoEvery(value)}>
                {value ? `${value} m` : "desligada"}
              </Button>
            ))}
          </div>
          <Button className="h-14 bg-[#C2410C] text-base hover:bg-[#9A3412]" disabled={phase !== "pronto"} onClick={() => void start()} data-start>
            {mode === "camera" ? "Iniciar gravação" : "Iniciar trilha"}
          </Button>
          <Button variant="outline" className="h-11" onClick={() => onClose(null)}>
            Voltar
          </Button>
        </>
      ) : null}

      {recording ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            {mode === "camera" ? (
              <>
                <Button
                  className="h-14 text-base"
                  onClick={async () => {
                    const blob = await grab();
                    if (!blob) {
                      setMessage("Não foi possível capturar o quadro.");
                      return;
                    }
                    setSheet({ blob, t: videoT(), pos: posRef.current });
                  }}
                  data-annotate
                >
                  Anotar aqui
                </Button>
                <Button variant="outline" className="h-14 text-base" onClick={() => void snapshot("foto")}>
                  Foto
                </Button>
              </>
            ) : (
              <>
                <label className="flex h-14 cursor-pointer items-center justify-center rounded-lg bg-primary text-base font-semibold text-white">
                  Gravar vídeo
                  <input
                    type="file"
                    accept="video/*"
                    capture="environment"
                    className="sr-only"
                    onClick={() => {
                      fileModeStart.current = Date.now();
                    }}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void onVideoFile(file);
                    }}
                  />
                </label>
                <label className="flex h-14 cursor-pointer items-center justify-center rounded-lg border border-border text-base font-semibold">
                  Foto + anotação
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) setSheet({ blob: file, t: videoT(), pos: posRef.current });
                    }}
                  />
                </label>
              </>
            )}
          </div>
          <Button variant="destructive" className="h-12" onClick={() => void stop()} data-stop>
            Parar e guardar no aparelho
          </Button>
          {free != null ? (
            <p className="text-center text-xs text-muted-foreground">Espaço livre para o app: {formatBytes(free)}</p>
          ) : null}
        </>
      ) : null}
      {phase === "salvando" ? <p className="text-center text-sm">Guardando no aparelho…</p> : null}

      <TrackMap track={stats.line} position={position} notes={stats.dots} />

      {sheet ? (
        <NoteSheet
          module={collection.module}
          blob={sheet.blob}
          videoT={mode === "camera" ? sheet.t : null}
          position={sheet.pos}
          onCancel={() => setSheet(null)}
          onSave={async (draft: NoteDraft) => {
            const current = sheet;
            setSheet(null);
            const frame = await addFrame(current.blob, "nota", current.t, current.pos);
            if (!frame) return;
            notesRef.current.push({ id: newClientId("nt"), frameId: frame.id, ...draft });
            await save();
            setMessage("Anotação guardada no aparelho.");
            bump();
          }}
        />
      ) : null}
    </div>
  );
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes)) return "—";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${Math.max(0, Math.round(bytes / 1024))} KB`;
}
