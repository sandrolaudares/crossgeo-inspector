"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MODULES, MODULE_IDS, type ModuleId } from "@/lib/modules";
import {
  deleteCollection,
  deleteRecording,
  getChunks,
  listCollections,
  listRecordings,
  newClientId,
  onChange,
  patchRecording,
  putCollection,
  type Collection,
  type Recording,
} from "@/lib/coletor/db";
import { onSyncProgress, startAutoSync, syncAll, type SyncProgress } from "@/lib/coletor/sync";
import { InstallCard } from "./install-card";
import { Recorder, formatBytes } from "./recorder";
import { formatClock } from "./note-sheet";

type User = { id: string; name: string; email: string };
type ServerInspection = { id: string; title: string; module: ModuleId; location: string };

const field =
  "h-11 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const STATE_LABEL: Record<Recording["state"], string> = {
  gravando: "Gravando",
  pendente: "Aguardando internet",
  enviando: "Enviando",
  sincronizado: "Sincronizado",
  erro: "Vai tentar de novo",
  login: "Entre para enviar",
};

export function ColetorApp() {
  const [online, setOnline] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [sessionLost, setSessionLost] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [server, setServer] = useState<ServerInspection[]>([]);
  const [view, setView] = useState<{ kind: "home" } | { kind: "nova" } | { kind: "gravar"; collectionId: string }>({ kind: "home" });
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [idbError, setIdbError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [cols, recs] = await Promise.all([listCollections(), listRecordings()]);
      setCollections(cols);
      setRecordings(recs);
      setLoaded(true);
    } catch (error) {
      setIdbError(error instanceof Error ? error.message : "Armazenamento local indisponível.");
    }
    try {
      const estimate = await navigator.storage?.estimate?.();
      const persisted = (await navigator.storage?.persisted?.()) ?? false;
      if (estimate) setStorage({ usage: estimate.usage ?? 0, quota: estimate.quota ?? 0, persisted });
    } catch {
      /* sem estimativa */
    }
  }, []);

  // Sessão: confirma com o servidor quando há internet; sem internet usa a última conhecida.
  const checkSession = useCallback(async () => {
    try {
      const cached = localStorage.getItem("crossgeo.coletor.user");
      if (cached) setUser(JSON.parse(cached) as User);
      const cachedList = localStorage.getItem("crossgeo.coletor.inspections");
      if (cachedList) setServer(JSON.parse(cachedList) as ServerInspection[]);
    } catch {
      /* ignora */
    }
    if (!navigator.onLine) return;
    try {
      const response = await fetch("/api/me", { cache: "no-store", credentials: "same-origin" });
      if (response.status === 401) {
        setSessionLost(true);
        return;
      }
      if (!response.ok) return;
      const body = (await response.json()) as { user: User };
      setUser(body.user);
      setSessionLost(false);
      localStorage.setItem("crossgeo.coletor.user", JSON.stringify(body.user));
      const list = await fetch("/api/offline/inspections", { cache: "no-store" });
      if (list.ok) {
        const data = (await list.json()) as { items: ServerInspection[] };
        setServer(data.items);
        localStorage.setItem("crossgeo.coletor.inspections", JSON.stringify(data.items));
      }
      // Sessão válida de novo: o que esperava login volta para a fila.
      for (const rec of await listRecordings()) {
        if (rec.state === "login") await patchRecording(rec.id, (cur) => ({ ...cur, state: "pendente", nextTryAt: 0 }));
      }
    } catch {
      /* sem rede de verdade */
    }
  }, []);

  // navigator.onLine sozinho engana (Wi-Fi sem internet): confirma com o servidor.
  const probe = useCallback(async () => {
    if (!navigator.onLine) {
      setOnline(false);
      return false;
    }
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 6000);
      const response = await fetch("/api/health", { cache: "no-store", signal: controller.signal });
      window.clearTimeout(timer);
      setOnline(response.ok);
      return response.ok;
    } catch {
      setOnline(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const ping = window.setInterval(() => void probe(), 20_000);
    const timer = window.setTimeout(() => {
      setOnline(navigator.onLine);
      void probe();
      void (async () => {
        await recoverInterrupted();
        await refresh();
        await checkSession();
        const params = new URLSearchParams(location.search);
        if (params.get("nova") === "1") setView({ kind: "nova" });
      })();
    }, 0);
    const up = () => {
      void probe().then((ok) => {
        if (ok) void checkSession();
      });
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const offChange = onChange(() => void refresh());
    const offProgress = onSyncProgress(setProgress);
    const stopSync = startAutoSync();
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(ping);
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      offChange();
      offProgress();
      stopSync();
    };
  }, [refresh, checkSession, probe]);

  const pending = recordings.filter((rec) => rec.state !== "sincronizado" && rec.state !== "gravando");
  const needsLogin = sessionLost || recordings.some((rec) => rec.state === "login");

  return (
    <div className="min-h-dvh bg-[#f5f7fa]">
      <header className="sticky top-0 z-40 bg-white/95 shadow-[0px_2px_12px_0px_#e7e7e7] backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2">
          <img src="/brand/crossgeo-inspector-logo.png" alt="CrossGeo Inspector" className="h-8 w-auto" />
          <span className="border-l border-border pl-3 text-xs leading-tight font-bold tracking-wide text-[#0B5D3B] uppercase">
            Coletor
            <br />
            de campo
          </span>
          <span
            className={`ml-auto rounded-full px-2.5 py-1 text-xs font-semibold ${online ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}
            data-online-badge
          >
            {online ? "Online" : "Offline"}
          </span>
        </div>
        <div className="h-1 bg-[#0B5D3B]" />
      </header>

      <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-4 pb-16">
        {idbError ? <p className="rounded-xl bg-red-50 p-3 text-sm text-destructive">{idbError}</p> : null}

        {view.kind === "gravar" ? (
          (() => {
            const collection = collections.find((item) => item.id === view.collectionId);
            if (!collection) return <p>Vistoria não encontrada no aparelho.</p>;
            return (
              <>
                <div>
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{MODULES[collection.module].title}</p>
                  <h1 className="text-xl font-bold text-[#0B5D3B]">{collection.title}</h1>
                </div>
                <Recorder
                  collection={collection}
                  onClose={() => {
                    setView({ kind: "home" });
                    void refresh();
                  }}
                />
              </>
            );
          })()
        ) : view.kind === "nova" ? (
          <NewCollection
            server={server}
            onCancel={() => setView({ kind: "home" })}
            onCreated={(collection) => {
              setView({ kind: "gravar", collectionId: collection.id });
              void refresh();
            }}
          />
        ) : (
          <>
            <section className="rounded-xl bg-white p-4 text-sm ring-1 ring-border">
              {user ? (
                <p>
                  Conectado como <strong>{user.name}</strong> <span className="text-muted-foreground">({user.email})</span>
                </p>
              ) : (
                <p>Você ainda não entrou nesta conta neste aparelho. Dá para coletar offline e entrar depois para enviar.</p>
              )}
              {needsLogin ? (
                <p className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-950" data-login-needed>
                  A sessão expirou. As coletas continuam guardadas no aparelho.{" "}
                  <a className="font-semibold text-[#0B5D3B] underline" href="/entrar?next=/coletor">
                    Entrar de novo
                  </a>{" "}
                  para enviar.
                </p>
              ) : !user && online ? (
                <a className="mt-2 inline-block font-semibold text-[#0B5D3B] underline" href="/entrar?next=/coletor">
                  Entrar na conta
                </a>
              ) : null}
            </section>

            <InstallCard />

            <Button className="h-14 bg-[#C2410C] text-base hover:bg-[#9A3412]" onClick={() => setView({ kind: "nova" })} data-new-collection>
              Nova coleta de campo
            </Button>

            <section className="rounded-xl bg-white p-4 text-sm ring-1 ring-border" data-sync-panel>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-[#0B5D3B]">Sincronização</h2>
                <Button variant="outline" className="h-9" disabled={!online || !pending.length} onClick={() => void syncAll({ force: true })}>
                  Sincronizar agora
                </Button>
              </div>
              <p className="mt-1 text-muted-foreground" data-sync-summary>
                {pending.length
                  ? `${pending.length} gravação(ões) no aparelho esperando envio.${online ? "" : " Envio automático quando a internet voltar."}`
                  : "Tudo enviado."}
              </p>
              {progress ? (
                <div className="mt-2">
                  <p className="text-xs">
                    {progress.step}
                    {progress.total ? ` · ${formatBytes(progress.uploaded)} de ${formatBytes(progress.total)}` : ""}
                  </p>
                  <div className="mt-1 h-2 overflow-hidden rounded bg-muted">
                    <div className="h-full bg-[#0B5D3B]" style={{ width: `${progress.total ? Math.round((progress.uploaded / progress.total) * 100) : 5}%` }} />
                  </div>
                </div>
              ) : null}
              {storage ? (
                <div className="mt-3 border-t border-border pt-2 text-xs text-muted-foreground" data-storage>
                  <p>
                    Espaço usado pelo app: {formatBytes(storage.usage)} de {formatBytes(storage.quota)} disponíveis
                    {storage.persisted ? " · dados protegidos contra limpeza automática" : ""}.
                  </p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded bg-muted">
                    <div className="h-full bg-[#C2410C]" style={{ width: `${storage.quota ? Math.min(100, Math.max(1, (storage.usage / storage.quota) * 100)) : 0}%` }} />
                  </div>
                  {!storage.persisted ? (
                    <button
                      type="button"
                      className="mt-1 underline"
                      onClick={async () => {
                        await navigator.storage?.persist?.();
                        void refresh();
                      }}
                    >
                      Proteger os dados do app contra limpeza automática
                    </button>
                  ) : null}
                </div>
              ) : null}
            </section>

            <section className="flex flex-col gap-3" data-collections>
              <h2 className="font-bold text-[#0B5D3B]">Coletas neste aparelho</h2>
              {loaded && !collections.length ? (
                <p className="rounded-xl border border-dashed border-border bg-white p-6 text-center text-sm text-muted-foreground">
                  Nenhuma coleta ainda. Toque em “Nova coleta de campo”.
                </p>
              ) : null}
              {collections.map((collection) => (
                <CollectionCard
                  key={collection.id}
                  collection={collection}
                  recordings={recordings.filter((rec) => rec.collectionId === collection.id)}
                  progress={progress}
                  onRecord={() => setView({ kind: "gravar", collectionId: collection.id })}
                />
              ))}
            </section>
            <p className="text-center text-xs text-muted-foreground">
              <a className="underline" href="/app">
                Abrir o painel web
              </a>
            </p>
          </>
        )}
      </main>
    </div>
  );
}

/** Gravações que ficaram “gravando” (app fechado no meio) viram pendentes com o que foi salvo. */
async function recoverInterrupted() {
  try {
    for (const rec of await listRecordings()) {
      if (rec.state !== "gravando") continue;
      const chunks = await getChunks(rec.id);
      const size = chunks.reduce((sum, blob) => sum + blob.size, 0);
      const lastT = rec.track.length ? rec.track[rec.track.length - 1][2] : 0;
      await patchRecording(rec.id, (cur) => ({
        ...cur,
        size,
        chunkCount: chunks.length,
        durationS: Math.max(cur.durationS, lastT),
        state: "pendente",
        name: cur.name.includes("(interrompida)") ? cur.name : `${cur.name} (interrompida)`,
      }));
    }
  } catch {
    /* ignora */
  }
}

function CollectionCard({
  collection,
  recordings,
  progress,
  onRecord,
}: {
  collection: Collection;
  recordings: Recording[];
  progress: SyncProgress | null;
  onRecord: () => void;
}) {
  return (
    <article className="rounded-xl bg-white p-4 text-sm ring-1 ring-border" data-collection={collection.id}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{MODULES[collection.module].short}</p>
          <h3 className="truncate text-base font-bold">{collection.title}</h3>
          <p className="text-xs text-muted-foreground">
            {[collection.location, new Date(collection.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {collection.serverId ? (
          <a className="shrink-0 text-xs font-semibold text-[#0B5D3B] underline" href={`/app/inspecao/${collection.serverId}`} data-open-web>
            Abrir no painel
          </a>
        ) : (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs">Só no aparelho</span>
        )}
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {recordings.map((rec) => {
          const active = progress?.recId === rec.id ? progress : null;
          return (
            <li key={rec.id} className="rounded-lg bg-[#f5f7fa] p-2.5" data-recording={rec.id} data-state={rec.state}>
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate font-medium">{rec.name}</p>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                    rec.state === "sincronizado"
                      ? "bg-emerald-100 text-emerald-800"
                      : rec.state === "erro" || rec.state === "login"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-[#0B5D3B]/10 text-[#0B5D3B]"
                  }`}
                >
                  {STATE_LABEL[rec.state]}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatClock(rec.durationS)} de vídeo · {rec.track.length} pontos GPS · {rec.notes.length} anotações · {rec.frames.length} fotos
                {rec.size ? ` · ${formatBytes(rec.size)}` : ""}
                {rec.state === "sincronizado" ? " · liberado do aparelho" : ""}
              </p>
              {active && active.total ? (
                <div className="mt-1 h-1.5 overflow-hidden rounded bg-white">
                  <div className="h-full bg-[#0B5D3B]" style={{ width: `${Math.round((active.uploaded / active.total) * 100)}%` }} />
                </div>
              ) : null}
              {rec.lastError && rec.state !== "sincronizado" ? <p className="mt-1 text-xs text-amber-900">{rec.lastError}</p> : null}
              {rec.state !== "gravando" && rec.state !== "enviando" ? (
                <button
                  type="button"
                  className="mt-1 text-xs text-muted-foreground underline"
                  onClick={async () => {
                    const ok =
                      rec.state === "sincronizado" ||
                      window.confirm("Esta gravação ainda não foi enviada. Apagar do aparelho perde o vídeo e as anotações. Apagar mesmo?");
                    if (ok) await deleteRecording(rec);
                  }}
                >
                  {rec.state === "sincronizado" ? "Tirar da lista" : "Apagar do aparelho"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button className="h-11 flex-1" onClick={onRecord} data-record>
          Gravar trecho
        </Button>
        {!recordings.length ? (
          <Button
            variant="ghost"
            className="h-11"
            onClick={async () => {
              if (window.confirm("Apagar esta coleta do aparelho?")) await deleteCollection(collection.id);
            }}
          >
            Apagar
          </Button>
        ) : null}
      </div>
    </article>
  );
}

function NewCollection({
  server,
  onCancel,
  onCreated,
}: {
  server: ServerInspection[];
  onCancel: () => void;
  onCreated: (collection: Collection) => void;
}) {
  const [target, setTarget] = useState("nova");
  const [title, setTitle] = useState("");
  const [module, setModule] = useState<ModuleId>("vistoria");
  const [client, setClient] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => undefined,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  }, []);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const chosen = server.find((item) => item.id === target);
        if (!chosen && !title.trim()) {
          setError("Informe o nome da vistoria.");
          return;
        }
        const collection: Collection = chosen
          ? {
              id: newClientId("col"),
              title: chosen.title,
              module: chosen.module,
              client: "",
              location: chosen.location,
              description: "",
              createdAt: new Date().toISOString(),
              lat: gps?.lat ?? null,
              lng: gps?.lng ?? null,
              serverId: chosen.id,
              existing: true,
            }
          : {
              id: newClientId("col"),
              title: title.trim(),
              module,
              client: client.trim(),
              location: location.trim(),
              description: description.trim(),
              createdAt: new Date().toISOString(),
              lat: gps?.lat ?? null,
              lng: gps?.lng ?? null,
              serverId: null,
              existing: false,
            };
        await putCollection(collection);
        onCreated(collection);
      }}
      data-new-form
    >
      <h1 className="text-xl font-bold text-[#0B5D3B]">Nova coleta de campo</h1>
      <p className="text-sm text-muted-foreground">Funciona sem internet. A vistoria é criada no painel quando o aparelho sincronizar.</p>
      {server.length ? (
        <label className="text-sm">
          <span className="mb-1 block font-medium">Onde guardar</span>
          <select className={field} value={target} onChange={(event) => setTarget(event.target.value)} aria-label="Onde guardar">
            <option value="nova">Nova vistoria</option>
            {server.map((item) => (
              <option key={item.id} value={item.id}>
                Vistoria existente: {item.title}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {target === "nova" ? (
        <>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Nome da vistoria</span>
            <Input id="coletor-titulo" className="h-11" value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Tipo</span>
            <select className={field} value={module} onChange={(event) => setModule(event.target.value as ModuleId)} aria-label="Tipo">
              {MODULE_IDS.map((id) => (
                <option key={id} value={id}>
                  {MODULES[id].title}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Cliente</span>
              <Input className="h-11" value={client} onChange={(event) => setClient(event.target.value)} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Local</span>
              <Input id="coletor-local" className="h-11" value={location} onChange={(event) => setLocation(event.target.value)} />
            </label>
          </div>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Descrição (opcional)</span>
            <textarea className="min-h-20 w-full rounded-lg border border-input bg-white p-2.5 text-sm" value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
        </>
      ) : null}
      <p className="text-xs text-muted-foreground" data-gps-status>
        {gps ? `Localização: ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : "Buscando localização…"}
      </p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-12" data-create>
        Criar e abrir a câmera
      </Button>
      <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
        Voltar
      </Button>
    </form>
  );
}
