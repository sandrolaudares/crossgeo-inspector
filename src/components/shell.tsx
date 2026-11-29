"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "./logo";
import { Button, buttonVariants } from "@/components/ui/button";

export function AppHeader({ userName }: { userName: string | null }) {
  const router = useRouter();
  const link = `${buttonVariants({ variant: "ghost" })} shrink-0 px-2 sm:px-2.5`;
  return (
    <header className="no-print sticky top-0 z-40 border-b border-border bg-white/92 backdrop-blur">
      {/* Mobile: logo + account action on the first row, links on a second row that scrolls on its own.
          From sm up everything sits on one row. The page itself never scrolls sideways. */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:h-16 sm:flex-nowrap sm:py-0">
        <Logo href="/app" />
        <span className="hidden rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white sm:inline">Sempre grátis</span>
        <div className="ml-auto shrink-0 sm:order-last sm:ml-0">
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
              <span className="sm:hidden">Criar conta</span>
              <span className="hidden sm:inline">Criar conta — sempre grátis</span>
            </Link>
          )}
        </div>
        <nav
          aria-label="Navegação"
          className="order-last -mx-2 flex w-[calc(100%+1rem)] min-w-0 items-center gap-1 overflow-x-auto px-2 pb-1 sm:order-none sm:mx-0 sm:ml-auto sm:w-auto sm:gap-2 sm:overflow-visible sm:px-0 sm:pb-0"
        >
          <Link href="/app" className={link}>
            Painel
          </Link>
          <Link href="/app/inspecao/demo-obra" className={link}>
            Obra
          </Link>
          <Link href="/app/alertas" className={link}>
            Alertas
          </Link>
          <Link href="/app/nova" className={link}>
            Nova vistoria
          </Link>
          <a href="/coletor" className={link}>
            Coletor offline (app)
          </a>
          <Link href="/" className={link}>
            Site
          </Link>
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
