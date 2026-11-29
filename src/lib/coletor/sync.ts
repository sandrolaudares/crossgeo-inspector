"use client";

import {
  deleteBlobs,
  deleteChunks,
  getBlob,
  getChunks,
  getCollection,
  listRecordings,
  patchRecording,
  putCollection,
  type Recording,
} from "./db";

/** Tamanho de cada parte do vídeo enviada ao servidor. */
export const PART_BYTES = 4 * 1024 * 1024;

export type SyncProgress = { recId: string; uploaded: number; total: number; step: string };

class AuthError extends Error {}
class NetworkError extends Error {}

let running: Promise<void> | null = null;
const progressListeners = new Set<(progress: SyncProgress | null) => void>();

export function onSyncProgress(listener: (progress: SyncProgress | null) => void) {
  progressListeners.add(listener);
  return () => progressListeners.delete(listener);
}
function report(progress: SyncProgress | null) {
  progressListeners.forEach((listener) => listener(progress));
}

/** Envia tudo que está pendente. Uma execução por vez; erros ficam registrados em cada gravação. */
export function syncAll(options: { force?: boolean } = {}) {
  if (running) return running;
  running = (async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const recs = (await listRecordings()).filter((rec) =>
        ["pendente", "enviando", "erro", "login"].includes(rec.state),
      );
      for (const rec of recs.reverse()) {
        if (!options.force && (rec.state === "erro" || rec.state === "pendente") && rec.nextTryAt > Date.now()) continue;
        try {
          await syncRecording(rec.id);
        } catch (error) {
          if (error instanceof AuthError) {
            await patchRecording(rec.id, (cur) => ({ ...cur, state: "login", lastError: "Entre de novo na conta para enviar." }));
            break;
          }
          if (error instanceof NetworkError) {
            await patchRecording(rec.id, (cur) => ({ ...cur, state: "pendente", lastError: error.message, nextTryAt: Date.now() + 15_000 }));
            break;
          }
          const message = error instanceof Error ? error.message : "Falha no envio.";
          await patchRecording(rec.id, (cur) => {
            const attempts = cur.attempts + 1;
            return {
              ...cur,
              state: "erro",
              attempts,
              lastError: message,
              nextTryAt: Date.now() + Math.min(5 * 60_000, 5000 * 2 ** Math.min(attempts, 6)),
            };
          });
        }
      }
    } finally {
      report(null);
      running = null;
    }
  })();
  return running;
}

async function api(url: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...init });
  } catch {
    throw new NetworkError("Sem internet agora. Envia sozinho quando a conexão voltar.");
  }
  if (response.status === 401) throw new AuthError("login");
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { response, body };
}

async function syncRecording(recId: string) {
  let rec = await patchRecording(recId, (cur) => ({ ...cur, state: "enviando", lastError: "" }));
  if (!rec) return;
  const collection = await getCollection(rec.collectionId);
  if (!collection) throw new Error("Vistoria local não encontrada.");

  // 1. Vistoria no servidor (idempotente pelo id do celular).
  if (!collection.serverId) {
    report({ recId, uploaded: 0, total: rec.size, step: "Criando a vistoria" });
    const { response, body } = await api("/api/offline/inspections", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clientId: collection.id,
        title: collection.title,
        module: collection.module,
        client: collection.client,
        location: collection.location,
        description: collection.description,
        lat: collection.lat,
        lng: collection.lng,
        createdAt: collection.createdAt,
      }),
    });
    if (!response.ok || typeof body.id !== "string") throw new Error(String(body.error ?? "Não foi possível criar a vistoria."));
    collection.serverId = body.id;
    await putCollection(collection);
  }

  // 2. Gravação: trilha, quadros e anotações (idempotente pelo id da gravação).
  if (!rec.campaignId) {
    report({ recId, uploaded: 0, total: rec.size, step: "Enviando trilha, fotos e anotações" });
    const form = new FormData();
    form.set("inspectionId", collection.serverId);
    form.set("clientId", rec.id);
    form.set("name", rec.name);
    form.set("startedAt", rec.startedAt);
    form.set("durationS", String(rec.durationS));
    form.set("videoSize", String(rec.size));
    form.set("videoMime", rec.mime);
    form.set("track", JSON.stringify(rec.track.map(([lng, lat, t]) => [lng, lat, t])));
    const frames = [] as Recording["frames"];
    for (const frame of rec.frames) {
      const blob = await getBlob(frame.id);
      if (!blob) continue;
      frames.push(frame);
      form.append("files", blob, `${frame.id}.jpg`);
    }
    form.set(
      "frames",
      JSON.stringify(
        frames.map((frame) => ({
          lat: frame.lat,
          lng: frame.lng,
          heading: frame.heading,
          capturedAt: frame.capturedAt,
          distanceM: frame.distanceM,
          videoT: rec!.mode === "camera" || rec!.size ? frame.t : null,
        })),
      ),
    );
    form.set(
      "observations",
      JSON.stringify(
        rec.notes
          .map((note) => ({ ...note, frameIndex: frames.findIndex((frame) => frame.id === note.frameId) }))
          .filter((note) => note.frameIndex >= 0),
      ),
    );
    const { response, body } = await api("/api/offline/campaigns", { method: "POST", body: form });
    if (!response.ok || typeof body.campaignId !== "string") throw new Error(String(body.error ?? "Não foi possível enviar a gravação."));
    const campaignId = body.campaignId;
    rec = await patchRecording(recId, (cur) => ({ ...cur, campaignId }));
    if (!rec) return;
  }

  // 3. Vídeo em partes, retomando do ponto em que o servidor parou.
  if (rec.size > 0 && !rec.videoFreed) {
    const status = await api(`/api/offline/video/${rec.campaignId}`);
    if (!status.response.ok) throw new Error(String(status.body.error ?? "Não foi possível consultar o vídeo."));
    let received = Number(status.body.received ?? 0);
    if (status.body.status === "recebendo") {
      const chunks = await getChunks(rec.id);
      const whole = new Blob(chunks, { type: rec.mime });
      if (whole.size !== rec.size) throw new Error("O vídeo guardado no aparelho está incompleto.");
      while (received < whole.size) {
        report({ recId, uploaded: received, total: whole.size, step: "Enviando o vídeo" });
        const piece = whole.slice(received, Math.min(whole.size, received + PART_BYTES));
        const { response, body } = await api(`/api/offline/video/${rec.campaignId}?offset=${received}`, {
          method: "PUT",
          headers: { "content-type": "application/octet-stream" },
          body: piece,
        });
        if (response.status === 409 && Number.isFinite(Number(body.received))) {
          received = Number(body.received);
          continue;
        }
        if (!response.ok) throw new Error(String(body.error ?? "Falha ao enviar parte do vídeo."));
        received = Number(body.received);
        await patchRecording(recId, (cur) => ({ ...cur, uploaded: received }));
      }
    }
  }

  // 4. Pronto: libera o espaço do vídeo e das fotos no aparelho.
  const final = await patchRecording(recId, (cur) => ({
    ...cur,
    state: "sincronizado",
    uploaded: cur.size,
    syncedAt: new Date().toISOString(),
    lastError: "",
    attempts: 0,
    videoFreed: true,
  }));
  if (final) {
    await deleteChunks(final.id);
    await deleteBlobs(final.frames.map((frame) => frame.id));
  }
  report({ recId, uploaded: rec.size, total: rec.size, step: "Sincronizado" });
}

/** Liga a sincronização automática: ao voltar a internet, ao abrir o app e a cada 30 s. */
export function startAutoSync() {
  const run = () => void syncAll();
  const back = () => void syncAll({ force: true });
  window.addEventListener("online", back);
  const timer = window.setInterval(run, 30_000);
  const visible = () => {
    if (document.visibilityState === "visible") run();
  };
  document.addEventListener("visibilitychange", visible);
  run();
  return () => {
    window.removeEventListener("online", back);
    document.removeEventListener("visibilitychange", visible);
    window.clearInterval(timer);
  };
}
