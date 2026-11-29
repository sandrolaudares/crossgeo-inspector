"use client";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Não foi possível abrir esta tela</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        O aplicativo encontrou um erro ao ler os dados locais. Tente de novo.
      </p>
      <button type="button" className="mt-4 text-primary" onClick={() => reset()}>
        Tentar de novo
      </button>
    </div>
  );
}
