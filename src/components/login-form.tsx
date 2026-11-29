"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="flex w-full max-w-sm flex-col gap-4 rounded-xl bg-white p-6 ring-1 ring-border"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ password }),
        });
        setBusy(false);
        if (!response.ok) {
          setError("Senha incorreta.");
          return;
        }
        router.push(nextPath);
        router.refresh();
      }}
    >
      <div>
        <h1 className="text-2xl font-semibold">Entrar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Área de operação do CrossGeo Inspector.</p>
      </div>
      <div>
        <Label htmlFor="senha">Senha</Label>
        <Input
          id="senha"
          className="mt-1.5 h-10"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-10" disabled={busy}>
        Entrar
      </Button>
    </form>
  );
}
