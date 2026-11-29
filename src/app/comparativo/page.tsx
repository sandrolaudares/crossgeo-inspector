import Link from "next/link";
import pricing from "@/data/pricing.json";
import { Logo } from "@/components/logo";

export const metadata = { title: "Preços públicos" };

const features = [
  ["Mapa com campanhas e fotos", "Sim"],
  ["Vídeo vira sequência no navegador", "Sim"],
  ["Anotação em várias imagens", "Sim"],
  ["Relatório e exportação GeoJSON, KML, CSV", "Sim"],
  ["Cadastro para criar projeto", "Sim, sempre grátis"],
  ["Preço", "Sempre grátis"],
];

export default function ComparePage() {
  const rows = pricing.items.filter((item) => item.app !== "Mapillary");
  return (
    <div className="min-h-full bg-background">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-4">
          <Logo href="/" />
          <Link href="/cadastro" className="ml-auto text-sm font-medium text-primary">
            Criar conta — sempre grátis
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-10">
        <p className="text-xs font-semibold tracking-wide text-primary uppercase">Preços públicos consultados em 22/11/2026</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">O que cada produto publica</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
          A coluna de preço usa a página oficial de cada produto. Onde não há número, fica “sob consulta”.
          Estimativas em real usam a cotação de 5,937879 USD/BRL (ExchangeRate-API, 22/11/2026), não a PTAX.
          O Mapillary fica de fora desta tabela: é plataforma de imagem, não um produto de gestão de obra.
        </p>
        <div className="mt-6 overflow-x-auto rounded-2xl bg-white ring-1 ring-border">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-accent text-xs tracking-wide uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Produto</th>
                <th className="px-4 py-3 font-medium">Plano de entrada</th>
                <th className="px-4 py-3 font-medium">Preço</th>
                <th className="px-4 py-3 font-medium">Unidade</th>
                <th className="px-4 py-3 font-medium">Fonte</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.app} className={item.app === "CrossGeo Inspector" ? "bg-accent font-medium" : "border-t border-border"}>
                  <td className="px-4 py-3">{item.app}</td>
                  <td className="px-4 py-3">{item.entry_plan}</td>
                  <td className="px-4 py-3">{item.price_table}</td>
                  <td className="px-4 py-3">{item.unit}</td>
                  <td className="px-4 py-3">
                    <a className="underline" href={item.source_url}>Página oficial</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2 className="mt-10 text-xl font-semibold">O que o Inspector entrega</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {features.map(([name, value]) => (
            <li key={name} className="flex justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm ring-1 ring-border">
              <span>{name}</span>
              <span className="font-medium text-primary">{value}</span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
