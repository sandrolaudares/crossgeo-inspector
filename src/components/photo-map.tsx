"use client";

import { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import type { GeoFeature } from "@/lib/geo";
import { subscribeVideoCursor } from "@/lib/video-cursor";
import "leaflet/dist/leaflet.css";

export type MapFrame = {
  id: string;
  lat: number;
  lng: number;
  color: string;
  highlighted: boolean;
  dimmed: boolean;
  severity: "alta" | "media" | "baixa" | null;
};

export type MapTrack = {
  id: string;
  color: string;
  coordinates: [number, number][];
};

type Props = {
  frames: MapFrame[];
  tracks: MapTrack[];
  perimeter: GeoFeature | null;
  drawVertices?: { lat: number; lng: number }[];
  lasso?: boolean;
  onSelect: (id: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
  onLasso?: (ids: string[]) => void;
};

export function PhotoMap({
  frames,
  tracks,
  perimeter,
  drawVertices = [],
  lasso = false,
  onSelect,
  onMapClick,
  onLasso,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const groupRef = useRef<LayerGroup | null>(null);
  const fittedRef = useRef(false);
  const handlers = useRef({ onSelect, onMapClick, onLasso });
  const framesRef = useRef(frames);
  const [ready, setReady] = useState(0);
  useEffect(() => {
    handlers.current = { onSelect, onMapClick, onLasso };
    framesRef.current = frames;
  }, [onSelect, onMapClick, onLasso, frames]);

  useEffect(() => {
    let cancelled = false;
    const node = host.current;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !node || mapRef.current) return;
      const map = L.map(node, { zoomControl: true });
      const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
        crossOrigin: true,
      });
      const satellite = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "Tiles &copy; Esri", crossOrigin: true },
      );
      satellite.addTo(map);
      L.control.layers({ Satélite: satellite, Mapa: osm }, undefined, { position: "topright" }).addTo(map);
      map.on("click", (event) => {
        handlers.current.onMapClick?.(event.latlng.lat, event.latlng.lng);
      });
      mapRef.current = map;
      setReady((value) => value + 1);
      window.setTimeout(() => map.invalidateSize(), 200);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      groupRef.current = null;
      fittedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapRef.current) return;
      groupRef.current?.remove();
      const group = L.layerGroup().addTo(map);
      groupRef.current = group;
      const ringToLatLng = (ring: { 0: number; 1: number }[]) =>
        ring.map((position) => [position[1], position[0]] as [number, number]);
      if (perimeter?.geometry.type === "Polygon") {
        L.polygon(
          perimeter.geometry.coordinates.map((ring) => ringToLatLng(ring)),
          { color: "#0B5D3B", weight: 2, fillColor: "#0B5D3B", fillOpacity: 0.12, dashArray: "6 4" },
        ).addTo(group);
      } else if (perimeter?.geometry.type === "MultiPolygon") {
        L.polygon(
          perimeter.geometry.coordinates.map((poly) => poly.map((ring) => ringToLatLng(ring))),
          { color: "#0B5D3B", weight: 2, fillColor: "#0B5D3B", fillOpacity: 0.12, dashArray: "6 4" },
        ).addTo(group);
      }
      for (const track of tracks) {
        if (track.coordinates.length < 2) continue;
        L.polyline(
          track.coordinates.map(([lng, lat]) => [lat, lng]),
          { color: track.color, weight: 4, opacity: 0.92 },
        ).addTo(group);
      }
      if (drawVertices.length) {
        L.polyline(
          drawVertices.map((vertex) => [vertex.lat, vertex.lng]),
          { color: "#0B5D3B", weight: 2, dashArray: "4 6" },
        ).addTo(group);
        for (const vertex of drawVertices) {
          L.circleMarker([vertex.lat, vertex.lng], {
            radius: 5,
            color: "#fff",
            weight: 2,
            fillColor: "#0B5D3B",
            fillOpacity: 1,
          }).addTo(group);
        }
      }
      const bounds: [number, number][] = [];
      const rank = { baixa: 1, media: 2, alta: 3 } as const;
      const ordered = [...frames].sort(
        (a, b) => (a.severity ? rank[a.severity] : 0) - (b.severity ? rank[b.severity] : 0),
      );
      for (const frame of ordered) {
        bounds.push([frame.lat, frame.lng]);
        const marker = L.circleMarker([frame.lat, frame.lng], {
          radius: frame.highlighted ? 9 : 6,
          color: frame.highlighted ? "#14241c" : "#ffffff",
          weight: frame.highlighted ? 3 : 1.5,
          fillColor:
            frame.severity === "alta"
              ? "#9B2C2C"
              : frame.severity === "media"
                ? "#C2410C"
                : frame.severity === "baixa"
                  ? "#0B5D3B"
                  : frame.color,
          fillOpacity: frame.dimmed ? 0.35 : 0.95,
        });
        marker.on("click", (event) => {
          L.DomEvent.stopPropagation(event.originalEvent);
          handlers.current.onSelect(frame.id);
        });
        marker.addTo(group);
      }
      for (const track of tracks) {
        for (const [lng, lat] of track.coordinates) bounds.push([lat, lng]);
      }
      if (bounds.length && !fittedRef.current) {
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 18 });
        fittedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [frames, tracks, perimeter, drawVertices, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !lasso) return;
    let cancelled = false;
    let start: { lat: number; lng: number } | null = null;
    let rect: { remove: () => void } | null = null;
    map.dragging.disable();
    const onDown = (event: { latlng: { lat: number; lng: number } }) => {
      start = event.latlng;
    };
    const onMove = async (event: { latlng: { lat: number; lng: number } }) => {
      if (!start || cancelled) return;
      const L = (await import("leaflet")).default;
      rect?.remove();
      rect = L.rectangle(
        [
          [start.lat, start.lng],
          [event.latlng.lat, event.latlng.lng],
        ],
        { color: "#9B2C2C", weight: 1, fillOpacity: 0.12 },
      ).addTo(map);
    };
    const onUp = (event: { latlng: { lat: number; lng: number } }) => {
      if (!start) return;
      const south = Math.min(start.lat, event.latlng.lat);
      const north = Math.max(start.lat, event.latlng.lat);
      const west = Math.min(start.lng, event.latlng.lng);
      const east = Math.max(start.lng, event.latlng.lng);
      const ids = framesRef.current
        .filter((frame) => frame.lat >= south && frame.lat <= north && frame.lng >= west && frame.lng <= east)
        .map((frame) => frame.id);
      if (ids.length) handlers.current.onLasso?.(ids);
      rect?.remove();
      rect = null;
      start = null;
    };
    map.on("mousedown", onDown);
    map.on("mousemove", onMove);
    map.on("mouseup", onUp);
    return () => {
      cancelled = true;
      map.off("mousedown", onDown);
      map.off("mousemove", onMove);
      map.off("mouseup", onUp);
      map.dragging.enable();
      rect?.remove();
    };
  }, [lasso, ready]);

  // Marcador que acompanha o player de vídeo da gravação feita no celular.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let marker: import("leaflet").CircleMarker | null = null;
    let L: typeof import("leaflet") | null = null;
    let alive = true;
    let off: () => void = () => undefined;
    const onCursor = (cursor: import("@/lib/video-cursor").VideoCursor) => {
      if (!L || !mapRef.current) return;
      if (!cursor) {
        marker?.remove();
        marker = null;
        return;
      }
      if (!marker) {
        marker = L.circleMarker([cursor.lat, cursor.lng], {
          radius: 9,
          color: "#ffffff",
          weight: 3,
          fillColor: "#C2410C",
          fillOpacity: 1,
        }).addTo(mapRef.current);
        marker.getElement?.()?.setAttribute("data-video-cursor", "1");
      } else {
        marker.setLatLng([cursor.lat, cursor.lng]);
      }
      if (!mapRef.current.getBounds().pad(-0.1).contains([cursor.lat, cursor.lng])) {
        mapRef.current.panTo([cursor.lat, cursor.lng], { animate: false });
      }
    };
    void import("leaflet").then((mod) => {
      if (!alive) return;
      L = mod.default;
      off = subscribeVideoCursor(onCursor);
    });
    return () => {
      alive = false;
      off();
      marker?.remove();
    };
  }, [ready]);

  return <div ref={host} className="h-full w-full" />;
}
