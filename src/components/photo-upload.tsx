"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { localDateTimeValue, uploadCampaign, type UploadFrame } from "./capture-shared";
import { toLineString, type TrackPoint } from "@/lib/geo";
import { formatCoord, formatWhen } from "@/lib/format";

type Row = UploadFrame & { name: string; status: string };

export function PhotoUpload({ inspectionId }: { inspectionId: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [name, setName] = useState("Fotos de campo");
  const [capturedAt, setCapturedAt] = useState(localDateTimeValue());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    const exifr = await import("exifr");
    const next: Row[] = [];
    for (const file of Array.from(list)) {
      const gps = await exifr.gps(file).catch(() => null);
      const parsed = (await exifr
        .parse(file, { pick: ["DateTimeOriginal", "CreateDate", "GPSAltitude"] })
        .catch(() => null)) as { DateTimeOriginal?: Date | string; CreateDate?: Date | string; GPSAltitude?: number } | null;
      const when = parsed?.DateTimeOriginal ?? parsed?.CreateDate;
      const captured = when instanceof Date ? when.toISOString() : typeof when === "string" ? new Date(when).toISOString() : null;
      const altitude = typeof parsed?.GPSAltitude === "number" ? parsed.GPSAltitude : null;
      if (!gps || !Number.isFinite(gps.latitude) || !Number.isFinite(gps.longitude)) {
        next.push({
          blob: file,
          name: file.name,
          lat: 0,
          lng: 0,
          altitude: null,
          capturedAt: captured,
          heading: null,
          distanceM: 0,
          source: "foto",
          status: "sem GPS no EXIF — não será enviada",
        });
        continue;
      }
      next.push({
        blob: file,
        name: file.name,
        lat: gps.latitude,
        lng: gps.longitude,
        altitude,
        capturedAt: captured,
        heading: null,
        distanceM: 0,
        source: "foto",
        status: "com coordenada",
      });
    }
    setRows(next);
  }

  const usable = rows.filter((row) => row.status === "com coordenada");

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-6 text-muted-foreground">
        Fotos já georreferenciadas. A coordenada é lida do EXIF neste navegador. Arquivo sem GPS fica de fora.
      </p>
      <Input className="h-10" type="file" accept="image/*" multiple onChange={(event) => void onFiles(event.target.files)} />
      <ul className="divide-y divide-border rounded-xl border border-border bg-white">
        {rows.length === 0 ? (
          <li className="px-4 py-6 text-sm text-muted-foreground">Nenhuma foto selecionada.</li>
        ) : (
          rows.map((row) => (
            <li key={row.name + row.status} className="px-4 py-3 text-sm">
              <span className="font-medium">{row.name}</span>
              <span className="mt-1 block text-muted-foreground">
                {row.status === "com coordenada"
                  ? `${formatCoord(row.lat, row.lng)} · ${formatWhen(row.capturedAt)}`
                  : row.status}
              </span>
            </li>
          ))
        )}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input className="h-10" value={name} onChange={(event) => setName(event.target.value)} aria-label="Nome da campanha" />
        <Input className="h-10" type="datetime-local" value={capturedAt} onChange={(event) => setCapturedAt(event.target.value)} aria-label="Data da campanha" />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button
        className="h-10 w-fit"
        disabled={busy || usable.length === 0}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const ordered = [...usable].sort((a, b) => (a.capturedAt ?? "").localeCompare(b.capturedAt ?? ""));
            const track: TrackPoint[] = ordered.map((row) => ({
              lat: row.lat,
              lng: row.lng,
              ele: row.altitude,
              timeMs: row.capturedAt ? Date.parse(row.capturedAt) : null,
            }));
            let travelled = 0;
            const frames = ordered.map((row, index) => {
              if (index > 0) {
                const previous = ordered[index - 1];
                const dLat = (row.lat - previous.lat) * 111_320;
                const dLng = (row.lng - previous.lng) * 111_320 * Math.cos((row.lat * Math.PI) / 180);
                travelled += Math.hypot(dLat, dLng);
              }
              return { ...row, distanceM: travelled };
            });
            await uploadCampaign(inspectionId, {
              name: name.trim() || "Fotos de campo",
              capturedAt: new Date(capturedAt).toISOString(),
              notes: "",
              track: track.length >= 2 ? toLineString(track) : null,
              frames,
            });
            router.push(`/app/inspecao/${inspectionId}`);
            router.refresh();
          } catch (cause) {
            setBusy(false);
            setError(cause instanceof Error ? cause.message : "Falha no envio.");
          }
        }}
      >
        Enviar {usable.length || ""} fotos com GPS
      </Button>
    </div>
  );
}
