import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/account-forms";
import { Logo } from "@/components/logo";
import { currentUser } from "@/lib/auth";
import { live } from "@/lib/live";

export const dynamic = "force-dynamic";

export const metadata = { title: "Criar conta" };

export default async function RegisterPage() {
  await live();
  if (await currentUser()) redirect("/app");
  return (
    <AccountShell>
      <RegisterForm />
      <p className="mt-4 text-center text-sm text-muted-foreground">
        Já tem conta? <Link href="/entrar" className="text-primary">Entrar</Link>
      </p>
    </AccountShell>
  );
}

export function AccountShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Logo />
          <span className="ml-auto rounded-full bg-primary px-3 py-1 text-sm font-semibold text-white">Sempre grátis</span>
        </div>
      </header>
      <div className="grid flex-1 place-items-center px-4 py-12">{children}</div>
    </div>
  );
}
