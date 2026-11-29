import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="grid flex-1 place-items-center px-4 py-16">
      <div className="max-w-md text-center">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold">Página não encontrada</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          O endereço não corresponde a uma vistoria ou a uma página deste aplicativo.
        </p>
        <Link href="/" className="mt-4 inline-flex text-primary">
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
