import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

/**
 * Service worker do aplicativo instalável (PWA).
 * A versão acompanha o build do Next: a cada deploy o navegador instala o worker novo,
 * baixa de novo a tela do coletor e apaga o cache antigo.
 */
export async function GET() {
  let version = "dev";
  try {
    version = fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    version = "dev";
  }
  const body = SW_SOURCE.replace("__VERSION__", JSON.stringify(version));
  return new Response(body, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}

const SW_SOURCE = String.raw`/* CrossGeo Inspector · Coletor de campo · service worker */
const VERSION = __VERSION__;
const SHELL = "cgi-shell-" + VERSION;
const TILES = "cgi-tiles-v1";
const MAX_TILES = 1500;
const PRECACHE = [
  "/coletor",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
  "/brand/crossgeo-inspector-logo.png",
];
const TILE_HOSTS = ["tile.openstreetmap.org", "server.arcgisonline.com"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await cache.addAll(PRECACHE);
    // Tudo que a tela do coletor carrega (JS, CSS e fontes do build atual).
    const response = await cache.match("/coletor");
    if (response) {
      const html = await response.text();
      const assets = new Set();
      for (const match of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(match[0]);
      await Promise.all([...assets].map((url) => cache.add(url).catch(() => undefined)));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("cgi-shell-") && key !== SHELL).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "version") event.source && event.source.postMessage({ type: "version", version: VERSION });
});

function offlinePage() {
  const html = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Sem internet · CrossGeo Inspector</title><body style="font-family:Arial,sans-serif;margin:0;padding:32px 20px;color:#1c1c1c">' +
    '<img src="/brand/crossgeo-inspector-logo.png" alt="CrossGeo Inspector" style="height:40px"><div style="height:3px;background:#0B5D3B;margin:12px 0 20px"></div>' +
    '<h1 style="font-size:22px">Sem internet</h1><p>Esta tela precisa de conexão. A coleta de campo funciona offline no Coletor.</p>' +
    '<p><a href="/coletor" style="display:inline-block;background:#0B5D3B;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none;font-weight:700">Abrir o Coletor offline</a></p></body></html>';
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function trimTiles() {
  const cache = await caches.open(TILES);
  const keys = await cache.keys();
  if (keys.length <= MAX_TILES) return;
  await Promise.all(keys.slice(0, keys.length - MAX_TILES).map((key) => cache.delete(key)));
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Mapa: guarda só os tiles que o coletor já viu (sem baixar áreas em massa).
  if (TILE_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith("." + host))) {
    event.respondWith((async () => {
      const cache = await caches.open(TILES);
      const hit = await cache.match(request, { ignoreVary: true });
      if (hit) return hit;
      try {
        const response = await fetch(request);
        if (response.ok && (response.type === "cors" || response.type === "basic")) {
          await cache.put(request, response.clone());
          trimTiles();
        }
        return response;
      } catch (error) {
        return new Response("", { status: 504 });
      }
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  if (request.mode === "navigate") {
    if (url.pathname === "/coletor" || url.pathname.startsWith("/coletor/")) {
      // Abre na hora a cópia guardada; atualiza em segundo plano quando há rede.
      event.respondWith((async () => {
        const cache = await caches.open(SHELL);
        const hit = await cache.match("/coletor");
        const network = fetch(request).then((response) => {
          if (response.ok && !response.redirected) cache.put("/coletor", response.clone());
          return response;
        });
        if (hit) {
          event.waitUntil(network.catch(() => undefined));
          return hit;
        }
        try {
          return await network;
        } catch {
          return offlinePage();
        }
      })());
      return;
    }
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        return offlinePage();
      }
    })());
  }
});
`;
