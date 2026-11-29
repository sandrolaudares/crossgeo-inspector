"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="flex w-full max-w-md flex-col gap-4 rounded-xl bg-white p-6 ring-1 ring-border"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const response = await fetch(sent ? "/api/auth/confirm" : "/api/auth/register", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(sent ? { email, code } : { name, company, email, phone }),
        });
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        setBusy(false);
        if (!response.ok) {
          setError(body.error ?? "Não foi possível continuar.");
          return;
        }
        if (!sent) {
          setSent(true);
          return;
        }
        router.push("/app");
        router.refresh();
      }}
    >
      <div>
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">Sempre grátis</p>
        <h1 className="mt-1 text-2xl font-semibold">Criar conta</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Cadastro gratuito, sem cartão de crédito. A conta permanece sempre grátis.
        </p>
      </div>
      {sent ? (
        <div>
          <Label htmlFor="codigo">Código enviado para {email}</Label>
          <Input id="codigo" className="mt-1.5 h-10" inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} required />
        </div>
      ) : (
        <>
          <div>
            <Label htmlFor="nome">Nome</Label>
            <Input id="nome" className="mt-1.5 h-10" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="empresa">Empresa (opcional)</Label>
            <Input id="empresa" className="mt-1.5 h-10" value={company} onChange={(event) => setCompany(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" className="mt-1.5 h-10" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="telefone">Celular</Label>
            <Input id="telefone" className="mt-1.5 h-10" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(31) 99999-9999" required />
          </div>
        </>
      )}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-10" disabled={busy}>
        {sent ? "Confirmar e-mail" : "Criar conta — sempre grátis"}
      </Button>
    </form>
  );
}

export function LoginForm({ next }: { next?: string } = {}) {
  const router = useRouter();
  const target = safeNext(next);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [purpose, setPurpose] = useState<"login" | "signup">("login");
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="flex w-full max-w-md flex-col gap-4 rounded-xl bg-white p-6 ring-1 ring-border"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const response = await fetch(sent && purpose === "signup" ? "/api/auth/confirm" : "/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(sent ? { email, code } : { email }),
        });
        const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string; pending?: boolean };
        setBusy(false);
        if (!response.ok) {
          setError(body.error ?? "Não foi possível entrar.");
          return;
        }
        if (!sent || body.pending) {
          setPurpose(body.pending ? "signup" : "login");
          setSent(true);
          setInfo(body.message ?? "Enviamos um código para o seu e-mail.");
          return;
        }
        router.push(target);
        router.refresh();
      }}
    >
      <div>
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">Sempre grátis</p>
        <h1 className="mt-1 text-2xl font-semibold">Entrar</h1>
        <p className="mt-2 text-sm text-muted-foreground">O acesso é por código no e-mail. Não há senha.</p>
      </div>
      <div>
        <Label htmlFor="email-login">E-mail</Label>
        <Input id="email-login" className="mt-1.5 h-10" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
      </div>
      {sent ? (
        <div>
          <Label htmlFor="codigo-login">Código</Label>
          <Input id="codigo-login" className="mt-1.5 h-10" inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} required />
        </div>
      ) : null}
      {info ? <p className="text-sm text-primary">{info}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-10" disabled={busy}>
        {sent ? "Entrar" : "Enviar código"}
      </Button>
    </form>
  );
}

export function AdminLogin() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="flex w-full max-w-sm flex-col gap-4 rounded-xl bg-white p-6 ring-1 ring-border"
      onSubmit={async (event) => {
        event.preventDefault();
        const response = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) {
          setError(body.error ?? "Não foi possível entrar.");
          return;
        }
        router.refresh();
      }}
    >
      <h1 className="text-2xl font-semibold">Admin de leads</h1>
      <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} aria-label="Senha de admin" className="h-10" />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-10">Entrar</Button>
    </form>
  );
}

/** Only same-site paths under /app are accepted as a post-login destination. */
function safeNext(next?: string) {
  if (!next || !(next.startsWith("/app") || next.startsWith("/coletor")) || next.startsWith("//") || next.includes("\\")) return "/app";
  return next;
}
