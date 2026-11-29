"use client";

/** Posição atual do player de vídeo, publicada para o mapa sem re-renderizar a página inteira. */
export type VideoCursor = { lat: number; lng: number; heading: number | null } | null;

const listeners = new Set<(cursor: VideoCursor) => void>();
let last: VideoCursor = null;

export function publishVideoCursor(cursor: VideoCursor) {
  last = cursor;
  listeners.forEach((listener) => listener(cursor));
}

/** Assina as mudanças e recebe na hora a última posição publicada. */
export function subscribeVideoCursor(listener: (cursor: VideoCursor) => void) {
  listeners.add(listener);
  if (last) listener(last);
  return () => {
    listeners.delete(listener);
  };
}

/** Interpola a posição na trilha [lng, lat, t] para o segundo t do vídeo. */
export function positionAt(track: [number, number, number][], t: number): VideoCursor {
  if (!track.length) return null;
  if (t <= track[0][2]) return { lng: track[0][0], lat: track[0][1], heading: null };
  const last = track[track.length - 1];
  if (t >= last[2]) return { lng: last[0], lat: last[1], heading: null };
  let lo = 0;
  let hi = track.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid][2] <= t) lo = mid;
    else hi = mid;
  }
  const a = track[lo];
  const b = track[hi];
  const span = b[2] - a[2] || 1;
  const k = (t - a[2]) / span;
  const lng = a[0] + (b[0] - a[0]) * k;
  const lat = a[1] + (b[1] - a[1]) * k;
  const heading = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  return { lat, lng, heading: (heading + 360) % 360 };
}
