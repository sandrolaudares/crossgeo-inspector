"use client";

import { useEffect, useRef } from "react";
import type { CircleMarker, LayerGroup, Map as LeafletMap, Polyline } from "leaflet";
import "leaflet/dist/leaflet.css";

/**
 * Mapa pequeno do coletor: trilha, posição atual e anotações.
 * Os tiles vistos ficam guardados pelo service worker para abrir sem internet
 * (só o que o coletor já viu; não baixa áreas em massa, como pedem os termos dos provedores).
 */
export function TrackMap({
  track,
  position,
  notes,
  className = "h-56 w-full",
  follow = true,
}: {
  track: [number, number][];
  position: { lat: number; lng: number; acc?: number | null } | null;
  notes: { lat: number; lng: number; color?: string }[];
  className?: string;
  follow?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const lineRef = useRef<Polyline | null>(null);
  const meRef = useRef<CircleMarker | null>(null);
  const notesRef = useRef<LayerGroup | null>(null);
  const centered = useRef(false);
  const latest = useRef({ track, position, notes, follow });
  latest.current = { track, position, notes, follow };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !host.current || mapRef.current) return;
      const map = L.map(host.current, { zoomControl: true, attributionControl: true }).setView([-19.92, -43.94], 15);
      const satellite = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "Tiles &copy; Esri", crossOrigin: true },
      );
      const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
        crossOrigin: true,
      });
      satellite.addTo(map);
      L.control.layers({ Satélite: satellite, Mapa: osm }, undefined, { position: "topright" }).addTo(map);
      lineRef.current = L.polyline([], { color: "#C2410C", weight: 4 }).addTo(map);
      notesRef.current = L.layerGroup().addTo(map);
      meRef.current = L.circleMarker([0, 0], { radius: 7, color: "#fff", weight: 2, fillColor: "#0B5D3B", fillOpacity: 1 });
      mapRef.current = map;
      draw();
      window.setTimeout(() => map.invalidateSize(), 150);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      centered.current = false;
    };
  }, []);

  function draw() {
    const map = mapRef.current;
    if (!map) return;
    void import("leaflet").then(({ default: L }) => {
      const { track: t, position: p, notes: n, follow: f } = latest.current;
      lineRef.current?.setLatLngs(t.map(([lng, lat]) => [lat, lng] as [number, number]));
      notesRef.current?.clearLayers();
      for (const note of n) {
        L.circleMarker([note.lat, note.lng], { radius: 6, color: "#fff", weight: 2, fillColor: note.color ?? "#C2410C", fillOpacity: 1 }).addTo(
          notesRef.current as LayerGroup,
        );
      }
      if (p && meRef.current) {
        meRef.current.setLatLng([p.lat, p.lng]);
        if (!map.hasLayer(meRef.current)) meRef.current.addTo(map);
        if (!centered.current) {
          map.setView([p.lat, p.lng], 17);
          centered.current = true;
        } else if (f) {
          map.panTo([p.lat, p.lng], { animate: false });
        }
      } else if (!centered.current && t.length) {
        map.fitBounds(L.latLngBounds(t.map(([lng, lat]) => [lat, lng] as [number, number])), { padding: [20, 20] });
        centered.current = true;
      }
    });
  }

  useEffect(() => {
    draw();
  });

  return <div ref={host} className={`${className} relative z-0 overflow-hidden rounded-xl border border-border bg-muted`} />;
}
