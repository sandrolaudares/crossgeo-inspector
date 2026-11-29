"use client";

/**
 * Armazenamento local do coletor offline (IndexedDB).
 * - collections: vistorias criadas no celular (ou ligadas a uma vistoria já existente no servidor);
 * - recordings: gravações (trilha GPS com tempo, quadros, anotações e estado do envio);
 * - chunks: pedaços do vídeo, gravados a cada poucos segundos (nada se perde se o app fechar);
 * - blobs: fotos dos quadros e das anotações.
 */
import type { Shape } from "@/lib/shapes";
import type { ModuleId, Severity } from "@/lib/modules";

export type Collection = {
  id: string;
  title: string;
  module: ModuleId;
  client: string;
  location: string;
  description: string;
  createdAt: string;
  lat: number | null;
  lng: number | null;
  /** Id da vistoria no servidor (depois de sincronizar, ou ao escolher uma existente). */
  serverId: string | null;
  existing: boolean;
};

export type FrameMeta = {
  id: string;
  t: number;
  lat: number;
  lng: number;
  acc: number | null;
  heading: number | null;
  capturedAt: string;
  kind: "auto" | "nota" | "foto";
  distanceM: number;
};

export type NoteMeta = {
  id: string;
  frameId: string;
  category: string;
  severity: Severity;
  note: string;
  shape: Shape | null;
  observedAt: string;
};

export type SyncState = "gravando" | "pendente" | "enviando" | "sincronizado" | "erro" | "login";

export type Recording = {
  id: string;
  collectionId: string;
  name: string;
  startedAt: string;
  startedMs: number;
  durationS: number;
  mime: string;
  size: number;
  chunkCount: number;
  mode: "camera" | "arquivo";
  state: SyncState;
  /** [lng, lat, segundo do vídeo, precisão em m] */
  track: [number, number, number, number | null][];
  frames: FrameMeta[];
  notes: NoteMeta[];
  campaignId: string | null;
  uploaded: number;
  attempts: number;
  nextTryAt: number;
  lastError: string;
  syncedAt: string | null;
  videoFreed: boolean;
};

const DB_NAME = "crossgeo-inspector-coletor";
const DB_VERSION = 1;
let opening: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("collections")) db.createObjectStore("collections", { keyPath: "id" });
      if (!db.objectStoreNames.contains("recordings")) {
        const store = db.createObjectStore("recordings", { keyPath: "id" });
        store.createIndex("collectionId", "collectionId");
      }
      if (!db.objectStoreNames.contains("chunks")) db.createObjectStore("chunks", { keyPath: ["recId", "idx"] });
      if (!db.objectStoreNames.contains("blobs")) db.createObjectStore("blobs");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error ?? new Error("IndexedDB indisponível."));
    };
  });
  return opening;
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transação cancelada."));
  });
}

async function store(name: string, mode: IDBTransactionMode = "readonly") {
  const db = await openDb();
  const tx = db.transaction(name, mode);
  return { tx, store: tx.objectStore(name) };
}

export async function putCollection(value: Collection) {
  const { tx, store: s } = await store("collections", "readwrite");
  s.put(value);
  await finished(tx);
  emitChange();
}

export async function listCollections(): Promise<Collection[]> {
  const { store: s } = await store("collections");
  const items = (await done(s.getAll())) as Collection[];
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getCollection(id: string) {
  const { store: s } = await store("collections");
  return ((await done(s.get(id))) as Collection | undefined) ?? null;
}

export async function putRecording(value: Recording) {
  const { tx, store: s } = await store("recordings", "readwrite");
  s.put(value);
  await finished(tx);
  emitChange();
}

export async function getRecording(id: string) {
  const { store: s } = await store("recordings");
  return ((await done(s.get(id))) as Recording | undefined) ?? null;
}

export async function listRecordings(): Promise<Recording[]> {
  const { store: s } = await store("recordings");
  const items = (await done(s.getAll())) as Recording[];
  return items.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** Atualiza a gravação lendo a versão mais nova (evita sobrescrever mudanças de outra tela). */
export async function patchRecording(id: string, patch: (current: Recording) => Recording | void) {
  const db = await openDb();
  const tx = db.transaction("recordings", "readwrite");
  const s = tx.objectStore("recordings");
  const current = (await done(s.get(id))) as Recording | undefined;
  if (!current) {
    tx.abort();
    return null;
  }
  const next = patch(current) ?? current;
  s.put(next);
  await finished(tx);
  emitChange();
  return next;
}

export async function putChunk(recId: string, idx: number, blob: Blob) {
  const { tx, store: s } = await store("chunks", "readwrite");
  s.put({ recId, idx, blob });
  await finished(tx);
}

export async function getChunks(recId: string): Promise<Blob[]> {
  const { store: s } = await store("chunks");
  const range = IDBKeyRange.bound([recId, 0], [recId, Number.MAX_SAFE_INTEGER]);
  const rows = (await done(s.getAll(range))) as { idx: number; blob: Blob }[];
  return rows.sort((a, b) => a.idx - b.idx).map((row) => row.blob);
}

export async function deleteChunks(recId: string) {
  const { tx, store: s } = await store("chunks", "readwrite");
  s.delete(IDBKeyRange.bound([recId, 0], [recId, Number.MAX_SAFE_INTEGER]));
  await finished(tx);
}

export async function putBlob(key: string, blob: Blob) {
  const { tx, store: s } = await store("blobs", "readwrite");
  s.put(blob, key);
  await finished(tx);
}

export async function getBlob(key: string) {
  const { store: s } = await store("blobs");
  return ((await done(s.get(key))) as Blob | undefined) ?? null;
}

export async function deleteBlobs(keys: string[]) {
  if (!keys.length) return;
  const { tx, store: s } = await store("blobs", "readwrite");
  keys.forEach((key) => s.delete(key));
  await finished(tx);
}

export async function deleteRecording(rec: Recording) {
  await deleteChunks(rec.id);
  await deleteBlobs(rec.frames.map((frame) => frame.id));
  const { tx, store: s } = await store("recordings", "readwrite");
  s.delete(rec.id);
  await finished(tx);
  emitChange();
}

export async function deleteCollection(id: string) {
  const recs = (await listRecordings()).filter((rec) => rec.collectionId === id);
  for (const rec of recs) await deleteRecording(rec);
  const { tx, store: s } = await store("collections", "readwrite");
  s.delete(id);
  await finished(tx);
  emitChange();
}

export function newClientId(prefix: string) {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return `${prefix}_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

const listeners = new Set<() => void>();
export function onChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function emitChange() {
  listeners.forEach((listener) => listener());
}
