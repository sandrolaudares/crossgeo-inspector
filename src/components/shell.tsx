"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "./logo";
import { Button, buttonVariants } from "@/components/ui/button";

export function AppHeader({ userName }: { userName: string | null }) {
  const router = useRouter();
  return (
    <header className="no-print sticky top-0 z-40 border-b border-border bg-white/92 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
        <Logo href="/app" />
        <span className="hidden rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white sm:inline">Sempre grátis</span>
        <nav className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/app" className={buttonVariants({ variant: "ghost" })}>
            Painel
          </Link>
          <Link href="/app/inspecao/demo-obra" className={buttonVariants({ variant: "ghost" })}>
            Obra
          </Link>
          <Link href="/app/alertas" className={buttonVariants({ variant: "ghost" })}>
            Alertas
          </Link>
          <Link href="/app/nova" className={buttonVariants({ variant: "ghost" })}>
            Nova vistoria
          </Link>
          <Link href="/" className={buttonVariants({ variant: "ghost" })}>
            Site
          </Link>
          {userName ? (
            <Button
              variant="outline"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                router.push("/");
                router.refresh();
              }}
            >
              Sair
            </Button>
          ) : (
            <Link href="/cadastro" className={buttonVariants()}>
              Criar conta — sempre grátis
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export function PublicBar() {
  return (
    <header className="no-print border-b border-border bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
        <Logo href="/" />
        <span className="ml-auto text-sm text-muted-foreground">Link somente leitura</span>
        <Link href="/app" className={buttonVariants({ variant: "outline" })}>
          Abrir o aplicativo
        </Link>
      </div>
    </header>
  );
}
