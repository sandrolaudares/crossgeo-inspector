"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ModuleIcon } from "./module-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isModuleId, MODULES, MODULE_IDS, type ModuleId } from "@/lib/modules";

export function NewInspectionForm({ initialModule }: { initialModule?: string }) {
  const router = useRouter();
  const [moduleId, setModuleId] = useState<ModuleId>(
    initialModule && isModuleId(initialModule) ? initialModule : "vistoria",
  );
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsNote, setGpsNote] = useState("Obtendo a localização do aparelho…");

  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setGpsNote("");
      },
      () => setGpsNote("Localização não autorizada. A vistoria será criada sem coordenada."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const response = await fetch("/api/inspections", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title,
            module: moduleId,
            client,
            location,
            description,
            lat: position?.lat ?? null,
            lng: position?.lng ?? null,
          }),
        });
        const body = (await response.json().catch(() => ({}))) as { id?: string; error?: string };
        setBusy(false);
        if (!response.ok || !body.id) {
          setError(body.error ?? "Não foi possível criar a vistoria.");
          return;
        }
        router.push(`/app/inspecao/${body.id}`);
        router.refresh();
      }}
    >
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Nova vistoria</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Escolha o módulo. As categorias de observação acompanham essa escolha. Ao criar, os contatos da configuração de
          alertas da sua conta são avisados (e-mail e, quando liberado, WhatsApp).
        </p>
        <p className="mt-1 text-xs text-muted-foreground" data-gps-status>
          {position
            ? `Localização: ${position.lat.toFixed(5)}, ${position.lng.toFixed(5)} (±${Math.round(position.accuracy)} m)`
            : gpsNote}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {MODULE_IDS.map((id) => {
          const info = MODULES[id];
          const selected = id === moduleId;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setModuleId(id)}
              className={`rounded-xl border p-4 text-left ${selected ? "border-primary bg-accent" : "border-border bg-white"}`}
            >
              <span className="flex items-center gap-2 font-medium">
                <ModuleIcon id={id} className="size-5 text-primary" />
                {info.title}
              </span>
              <span className="mt-2 block text-sm leading-6 text-muted-foreground">{info.summary}</span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-3">
        <div>
          <Label htmlFor="titulo">Nome da vistoria</Label>
          <Input id="titulo" className="mt-1.5 h-10" value={title} onChange={(event) => setTitle(event.target.value)} required />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="cliente">Cliente</Label>
            <Input id="cliente" className="mt-1.5 h-10" value={client} onChange={(event) => setClient(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="local">Local</Label>
            <Input id="local" className="mt-1.5 h-10" value={location} onChange={(event) => setLocation(event.target.value)} />
          </div>
        </div>
        <div>
          <Label htmlFor="descricao">Descrição</Label>
          <Textarea id="descricao" className="mt-1.5" value={description} onChange={(event) => setDescription(event.target.value)} />
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-10 w-fit" disabled={busy}>
        Criar vistoria
      </Button>
    </form>
  );
}
