"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Contact = { id: string; kind: "email" | "whatsapp"; value: string; label: string; createdAt: string };
type LogItem = { id: string; inspectionId: string | null; kind: string; target: string; status: string; detail: string; createdAt: string };

const field = "h-10 w-full rounded-lg border border-input bg-white px-3 text-sm";

export function AlertSettings({
  initial,
  log,
  whatsAppOn,
  maxContacts,
}: {
  initial: Contact[];
  log: LogItem[];
  /** WhatsApp liberado para esta conta (servidor configurado e conta autorizada). */
  whatsAppOn: boolean;
  maxContacts: number;
}) {
  const router = useRouter();
  const [contacts, setContacts] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(method: string, url: string, body?: unknown) {
    setBusy(true);
    setMessage("");
    const response = await fetch(url, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await response.json().catch(() => ({}))) as { contacts?: Contact[]; error?: string; sent?: number; failed?: number; skipped?: number };
    setBusy(false);
    if (!response.ok) {
      setMessage(data.error ?? "Não foi possível salvar.");
      return null;
    }
    if (data.contacts) setContacts(data.contacts);
    return data;
  }

  const emails = contacts.filter((item) => item.kind === "email");
  const phones = contacts.filter((item) => item.kind === "whatsapp");

  return (
    <div className="mt-6 flex flex-col gap-4">
      <ContactBlock
        title="E-mails que recebem os alertas"
        kind="email"
        placeholder="nome@empresa.com"
        items={emails}
        busy={busy}
        onAdd={(value, label) => call("POST", "/api/alerts/contacts", { kind: "email", value, label })}
        onRemove={(id) => call("DELETE", `/api/alerts/contacts?id=${encodeURIComponent(id)}`)}
      />
      {whatsAppOn || phones.length ? (
      <ContactBlock
        title="WhatsApp que recebem os alertas"
        kind="whatsapp"
        placeholder="31 99999-9999"
        items={phones}
        busy={busy}
        note={
          whatsAppOn
            ? "Mensagem enviada pelo WhatsApp oficial da CrossGeo (+55 31 93618-7882)."
            : "O WhatsApp está desligado para esta conta. Os números ficam guardados, mas não recebem até ser liberado."
        }
        disabled={!whatsAppOn}
        onAdd={(value, label) => call("POST", "/api/alerts/contacts", { kind: "whatsapp", value, label })}
        onRemove={(id) => call("DELETE", `/api/alerts/contacts?id=${encodeURIComponent(id)}`)}
      />
      ) : null}
      <p className="text-xs text-muted-foreground">
        Até {maxContacts} contatos por conta. Use apenas e-mails e números de pessoas que concordaram em receber os avisos.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-10"
          disabled={busy || !contacts.length}
          onClick={async () => {
            if (!window.confirm("Enviar um alerta de teste para todos os contatos da lista? (até 3 testes por hora)")) return;
            const data = await call("POST", "/api/alerts/test");
            if (data) {
              setMessage(`Teste: ${data.sent ?? 0} enviado(s), ${data.failed ?? 0} com falha, ${data.skipped ?? 0} ignorado(s).`);
              router.refresh();
            }
          }}
        >
          Enviar alerta de teste
        </Button>
        {message ? <p className="text-sm" data-alert-message>{message}</p> : null}
      </div>
      <section className="rounded-xl bg-white p-4 ring-1 ring-border">
        <h2 className="font-semibold">Últimos envios</h2>
        {log.length ? (
          <ul className="mt-2 divide-y divide-border text-sm" data-alert-log>
            {log.map((item) => (
              <li key={item.id} className="py-2">
                <span className="font-medium">{item.status}</span> · {item.kind} · {item.target} ·{" "}
                {new Date(item.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                {item.detail ? <span className="block text-xs text-muted-foreground">{item.detail}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Nenhum alerta enviado ainda.</p>
        )}
      </section>
    </div>
  );
}

function ContactBlock({
  title,
  kind,
  placeholder,
  items,
  busy,
  note,
  disabled,
  onAdd,
  onRemove,
}: {
  title: string;
  kind: "email" | "whatsapp";
  placeholder: string;
  items: Contact[];
  busy: boolean;
  note?: string;
  disabled?: boolean;
  onAdd: (value: string, label: string) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
}) {
  const [value, setValue] = useState("");
  const [label, setLabel] = useState("");
  return (
    <section className="rounded-xl bg-white p-4 ring-1 ring-border" data-contact-block={kind}>
      <h2 className="font-semibold">{title}</h2>
      {note ? <p className={`mt-1 text-xs ${disabled ? "text-amber-700" : "text-muted-foreground"}`}>{note}</p> : null}
      <ul className="mt-2 divide-y divide-border">
        {items.length === 0 ? <li className="py-2 text-sm text-muted-foreground">Nenhum cadastrado.</li> : null}
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate">
              {kind === "whatsapp" ? `+${item.value}` : item.value}
              {item.label ? <span className="text-muted-foreground"> · {item.label}</span> : null}
            </span>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void onRemove(item.id)}>
              Remover
            </Button>
          </li>
        ))}
      </ul>
      {disabled ? null : (
      <form
        className="mt-3 grid gap-2 sm:grid-cols-[1fr_160px_auto]"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!value.trim()) return;
          const ok = await onAdd(value, label);
          if (ok) {
            setValue("");
            setLabel("");
          }
        }}
      >
        <input
          className={field}
          type={kind === "email" ? "email" : "tel"}
          inputMode={kind === "email" ? "email" : "tel"}
          placeholder={placeholder}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={kind === "email" ? "E-mail" : "WhatsApp"}
        />
        <input className={field} placeholder="Nome (opcional)" value={label} onChange={(event) => setLabel(event.target.value)} aria-label="Nome" />
        <Button type="submit" className="h-10" disabled={busy}>
          Adicionar
        </Button>
      </form>
      )}
    </section>
  );
}
