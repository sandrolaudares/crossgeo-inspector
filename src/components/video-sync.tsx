"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Bundle } from "@/lib/store";
import { formatCoord } from "@/lib/format";
import { severityLabel } from "@/lib/modules";
import { positionAt, publishVideoCursor } from "@/lib/video-cursor";

type Campaign = Bundle["campaigns"][number];

function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (v: number) => String(v).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/**
 * Player do vídeo gravado no celular, sincronizado com o mapa (marcador vermelho anda pela trilha)
 * e com as anotações (tocar numa anotação leva o vídeo para aquele instante).
 */
export function VideoSync({
  bundle,
  token,
  activeFrameId,
  onFrame,
}: {
  bundle: Bundle;
  token: string | null;
  activeFrameId: string | null;
  onFrame: (frameId: string) => void;
}) {
  const withVideo = useMemo(() => bundle.campaigns.filter((campaign) => campaign.video), [bundle.campaigns]);
  const [campaignId, setCampaignId] = useState(withVideo[withVideo.length - 1]?.id ?? "");
  const campaign = withVideo.find((item) => item.id === campaignId) ?? withVideo[0];
  const videoRef = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const lastAuto = useRef<string | null>(null);

  const marks = useMemo(() => {
    if (!campaign) return [];
    return bundle.frames
      .filter((frame) => frame.campaignId === campaign.id && frame.videoT != null)
      .map((frame) => ({ frame, notes: bundle.observations.filter((item) => item.frameId === frame.id) }))
      .sort((a, b) => (a.frame.videoT ?? 0) - (b.frame.videoT ?? 0));
  }, [bundle.frames, bundle.observations, campaign]);

  const current = useMemo(() => {
    let found: (typeof marks)[number] | null = null;
    for (const mark of marks) if ((mark.frame.videoT ?? 0) <= now + 0.25) found = mark;
    return found;
  }, [marks, now]);

  useEffect(() => () => publishVideoCursor(null), []);

  // Clique no mapa/lista de quadros: leva o vídeo ao instante do quadro.
  useEffect(() => {
    if (!activeFrameId || activeFrameId === lastAuto.current) return;
    const mark = marks.find((item) => item.frame.id === activeFrameId);
    const video = videoRef.current;
    if (mark && video && mark.frame.videoT != null) {
      lastAuto.current = mark.frame.id;
      video.currentTime = Math.max(0, mark.frame.videoT);
    }
  }, [activeFrameId, marks]);

  if (!campaign?.video) return null;
  const video = campaign.video;
  const src = `/api/campaigns/${campaign.id}/video${token ? `?share=${encodeURIComponent(token)}` : ""}`;

  function onTime() {
    const element = videoRef.current;
    if (!element || !video) return;
    const t = element.currentTime;
    setNow(t);
    publishVideoCursor(positionAt(video.track, t));
    let found: string | null = null;
    for (const mark of marks) if ((mark.frame.videoT ?? 0) <= t + 0.25) found = mark.frame.id;
    if (found && found !== lastAuto.current) {
      lastAuto.current = found;
      onFrame(found);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-white p-3" data-video-sync>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-[#0B5D3B]">Vídeo da coleta no celular</h2>
          <p className="text-xs text-muted-foreground">
            O ponto vermelho no mapa acompanha o vídeo. Toque numa anotação para ir ao instante dela.
          </p>
        </div>
        {withVideo.length > 1 ? (
          <select
            className="h-9 rounded-lg border border-input bg-white px-2 text-sm"
            value={campaign.id}
            onChange={(event) => setCampaignId(event.target.value)}
            aria-label="Gravação"
          >
            {withVideo.map((item: Campaign) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      {video.status === "recebendo" ? (
        <p className="rounded-lg bg-sand px-3 py-6 text-center text-sm text-amber-950" data-video-pending>
          O vídeo desta gravação ainda está chegando do celular. Ele aparece aqui quando o envio terminar.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(260px,1fr)]">
          <video
            key={campaign.id}
            ref={videoRef}
            src={src}
            controls
            playsInline
            preload="metadata"
            className="max-h-[52vh] w-full rounded-lg bg-black"
            onTimeUpdate={onTime}
            onSeeked={onTime}
            onLoadedMetadata={onTime}
            data-sync-video
          />
          <ol className="flex max-h-[52vh] flex-col gap-1.5 overflow-y-auto pr-1" data-video-marks>
            {marks.length === 0 ? <li className="text-sm text-muted-foreground">Sem anotações nesta gravação.</li> : null}
            {marks.map(({ frame, notes }) => (
              <li key={frame.id}>
                <button
                  type="button"
                  onClick={() => {
                    const element = videoRef.current;
                    if (element && frame.videoT != null) {
                      lastAuto.current = frame.id;
                      element.currentTime = frame.videoT;
                    }
                    onFrame(frame.id);
                  }}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left text-sm transition ${
                    current?.frame.id === frame.id ? "border-[#C2410C] bg-red-50" : "border-border hover:bg-muted"
                  }`}
                  data-video-mark={frame.id}
                >
                  <span className="mr-2 rounded bg-[#0B5D3B] px-1.5 py-0.5 font-mono text-xs text-white">{clock(frame.videoT ?? 0)}</span>
                  {notes.length ? (
                    <span>
                      <strong>{notes[0].category}</strong> · {severityLabel(notes[0].severity)}
                      {notes[0].note ? ` — ${notes[0].note}` : ""}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Foto {frame.seq} · {formatCoord(frame.lat, frame.lng)}</span>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        {campaign.name}
        {video.durationS ? ` · ${clock(video.durationS)}` : ""}
        {video.size ? ` · ${(video.size / 1048576).toFixed(1)} MB` : ""}
        {video.track.length ? ` · trilha com ${video.track.length} pontos` : ""}
      </p>
    </section>
  );
}
