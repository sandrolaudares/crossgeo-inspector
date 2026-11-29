"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Instalar o app: botão no Android/Chrome e passo a passo no iPhone. */
export function InstallCard({ compact = false }: { compact?: boolean }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const [standalone, setStandalone] = useState(true);
  const [ios, setIos] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nav = navigator as Navigator & { standalone?: boolean };
      setStandalone(window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true);
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    }, 0);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as PromptEvent);
    };
    const onInstalled = () => setDone(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (standalone) return null;
  if (done) {
    return <p className="rounded-xl bg-white p-3 text-sm ring-1 ring-border">Aplicativo instalado. Abra pelo ícone CrossGeo Coletor na tela inicial.</p>;
  }
  return (
    <section className="rounded-xl border border-[#0B5D3B]/20 bg-white p-4 text-sm" data-install-card>
      <div className="flex items-start gap-3">
        <img src="/icons/icon-192.png" alt="" className="size-12 rounded-xl ring-1 ring-border" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-[#0B5D3B]">Instale o Coletor no celular</h2>
          <p className="mt-0.5 text-muted-foreground">
            Fica como um aplicativo na tela inicial e funciona sem internet no campo.
          </p>
        </div>
      </div>
      {prompt ? (
        <Button
          className="mt-3 h-11 w-full"
          onClick={async () => {
            await prompt.prompt();
            const choice = await prompt.userChoice.catch(() => ({ outcome: "dismissed" }));
            if (choice.outcome === "accepted") setDone(true);
            setPrompt(null);
          }}
          data-install-button
        >
          Instalar aplicativo
        </Button>
      ) : ios ? (
        <ol className="mt-3 list-decimal space-y-1 pl-5" data-install-ios>
          <li>Abra este endereço no <strong>Safari</strong>.</li>
          <li>
            Toque em <strong>Compartilhar</strong> (quadrado com seta para cima).
          </li>
          <li>
            Escolha <strong>Adicionar à Tela de Início</strong> e toque em <strong>Adicionar</strong>.
          </li>
          <li>Abra pelo ícone CrossGeo Coletor e autorize câmera e localização.</li>
        </ol>
      ) : compact ? null : (
        <ol className="mt-3 list-decimal space-y-1 pl-5" data-install-android>
          <li>
            No Chrome, toque no menu <strong>⋮</strong>.
          </li>
          <li>
            Escolha <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>).
          </li>
          <li>Abra pelo ícone CrossGeo Coletor e autorize câmera e localização.</li>
        </ol>
      )}
    </section>
  );
}
