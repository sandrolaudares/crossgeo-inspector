import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/account-forms";
import { AccountShell } from "../cadastro/page";
import { currentUser } from "@/lib/auth";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";

export const metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await live();
  const { next } = await searchParams;
  const target = next && (next.startsWith("/app") || next.startsWith("/coletor")) && !next.startsWith("//") ? next : "/app";
  if (await currentUser()) redirect(target);
  return (
    <AccountShell>
      <div>
        <LoginForm next={target} />
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Ainda não tem conta? <Link href="/cadastro" className="text-primary">Cadastre-se — sempre grátis</Link>
        </p>
      </div>
    </AccountShell>
  );
}
