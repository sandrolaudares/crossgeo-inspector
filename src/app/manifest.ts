import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/coletor",
    name: "CrossGeo Inspector · Coletor de campo",
    short_name: "CrossGeo Coletor",
    description:
      "Coleta de campo offline do CrossGeo Inspector: grave vídeo com GPS, faça anotações e sincronize quando a internet voltar.",
    start_url: "/coletor?origem=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "pt-BR",
    dir: "ltr",
    background_color: "#ffffff",
    theme_color: "#0B5D3B",
    categories: ["business", "productivity", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nova coleta", short_name: "Nova coleta", url: "/coletor?nova=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Painel web", short_name: "Painel", url: "/app", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
