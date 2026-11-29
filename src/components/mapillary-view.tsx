"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Visor tipo Street View (MapillaryJS), o mesmo da demonstração de mineração.
 * Mostra a imagem do Mapillary e as setas para as imagens vizinhas da sequência;
 * a pessoa pode arrastar a foto e andar pelas setas. Sem token, ou se a imagem
 * não carregar, mostra o `fallback` (a foto local guardada na vistoria).
 */

let tokenPromise: Promise<string | null> | null = null;

export function mapillaryToken(): Promise<string | null> {
  if (!tokenPromise) {
    tokenPromise = fetch("/api/mapillary/token", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : { token: null }))
      .then((body: { token?: string | null }) => body.token ?? null)
      .catch(() => null);
  }
  return tokenPromise;
}

type Viewer = {
  moveTo: (id: string) => Promise<{ id: string }>;
  on: (type: string, handler: (event: { image?: { id: string } | null }) => void) => void;
  remove: () => void;
  resize: () => void;
};

export function MapillaryView({
  imageId,
  onMove,
  fallback,
  className,
}: {
  imageId: string;
  onMove?: (imageId: string) => void;
  fallback: ReactNode;
  className?: string;
}) {
  const node = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const current = useRef<string | null>(null);
  const moveRef = useRef(onMove);
  const [state, setState] = useState<"loading" | "ready" | "off">("loading");
  const firstId = useRef(imageId);

  useEffect(() => {
    moveRef.current = onMove;
  }, [onMove]);

  useEffect(() => {
    let dead = false;
    (async () => {
      const token = await mapillaryToken();
      if (dead) return;
      if (!token || !node.current) {
        setState("off");
        return;
      }
      const mapillary = await import("mapillary-js");
      await import("mapillary-js/dist/mapillary.css");
      if (dead || !node.current) return;
      node.current.replaceChildren();
      const created = new mapillary.Viewer({
        accessToken: token,
        container: node.current,
        component: { cover: false },
      }) as unknown as Viewer;
      viewer.current = created;
      created.on("image", (event) => {
        const id = event.image?.id;
        if (!id) return;
        current.current = id;
        setState("ready");
        moveRef.current?.(id);
      });
      const start = firstId.current;
      current.current = start;
      created.moveTo(start).catch(() => {
        if (!dead) setState("off");
      });
    })();
    return () => {
      dead = true;
      viewer.current?.remove();
      viewer.current = null;
    };
  }, []);

  useEffect(() => {
    firstId.current = imageId;
    const active = viewer.current;
    if (!active || current.current === imageId) return;
    current.current = imageId;
    active.moveTo(imageId).catch(() => undefined);
  }, [imageId]);

  if (state === "off") return <>{fallback}</>;
  return (
    <div className={`relative ${className ?? ""}`} data-street-view>
      <div ref={node} className="h-full w-full" />
      {state === "loading" ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-white/80">
          Abrindo o visor…
        </div>
      ) : null}
    </div>
  );
}
