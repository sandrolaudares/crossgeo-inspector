export type UploadFrame = {
  blob: Blob;
  lat: number;
  lng: number;
  altitude: number | null;
  capturedAt: string | null;
  heading: number | null;
  distanceM: number;
  source: string;
};

export function localDateTimeValue(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export async function uploadCampaign(
  inspectionId: string,
  input: {
    name: string;
    capturedAt: string;
    notes: string;
    track: unknown;
    frames: UploadFrame[];
  },
) {
  const body = new FormData();
  body.set("name", input.name);
  body.set("capturedAt", input.capturedAt);
  body.set("notes", input.notes);
  if (input.track) body.set("track", JSON.stringify(input.track));
  body.set(
    "manifest",
    JSON.stringify(
      input.frames.map((frame, index) => ({
        lat: frame.lat,
        lng: frame.lng,
        altitude: frame.altitude,
        capturedAt: frame.capturedAt,
        heading: frame.heading,
        distanceM: frame.distanceM,
        seq: index + 1,
        source: frame.source,
      })),
    ),
  );
  input.frames.forEach((frame, index) => {
    const type = frame.blob.type || "image/jpeg";
    const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
    body.append("files", frame.blob, `quadro-${index + 1}.${ext}`);
  });
  const response = await fetch(`/api/inspections/${inspectionId}/campaigns`, {
    method: "POST",
    body,
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string; campaignId?: string };
  if (!response.ok) throw new Error(payload.error || "Não foi possível enviar a campanha.");
  return payload;
}

export function seekVideo(video: HTMLVideoElement, time: number) {
  const target = Math.min(Math.max(time, 0), Math.max((video.duration || 0) - 0.04, 0));
  if (Math.abs(video.currentTime - target) < 0.04 && video.readyState >= 2) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      video.removeEventListener("seeked", done);
      reject(new Error("Tempo esgotado ao posicionar o vídeo."));
    }, 8000);
    const done = () => {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = target;
  });
}

export async function frameBlob(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const maxWidth = 1280;
  const sourceWidth = video.videoWidth || 640;
  const sourceHeight = video.videoHeight || 360;
  const scale = Math.min(1, maxWidth / sourceWidth);
  canvas.width = Math.max(2, Math.round(sourceWidth * scale));
  canvas.height = Math.max(2, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("O navegador não disponibilizou o canvas.");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
  if (!blob) throw new Error("Não foi possível gerar o quadro.");
  return blob;
}
