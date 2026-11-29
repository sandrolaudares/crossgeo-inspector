import type { Metadata } from "next";
import { ColetorApp } from "@/components/coletor/coletor-app";

export const metadata: Metadata = {
  title: "Coletor de campo (offline)",
  description: "Grave vídeo com GPS e anotações no celular, mesmo sem internet. Sincroniza quando a conexão voltar.",
};

/** Tela estática: o service worker guarda esta página e ela abre sem internet. */
export default function ColetorPage() {
  return <ColetorApp />;
}
