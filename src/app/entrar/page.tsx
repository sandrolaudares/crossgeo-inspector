import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/account-forms";
import { AccountShell } from "../cadastro/page";
import { currentUser } from "@/lib/auth";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";

export const metadata = { title: "Entrar" };

export default async function LoginPage() {
  await live();
  if (await currentUser()) redirect("/app");
  return (
    <AccountShell>
      <div>
        <LoginForm />
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Ainda não tem conta? <Link href="/cadastro" className="text-primary">Cadastre-se — sempre grátis</Link>
        </p>
      </div>
    </AccountShell>
  );
}
