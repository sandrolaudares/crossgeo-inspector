import Link from "next/link";
import { Logo } from "./logo";
import { ModuleIcon } from "./module-icon";
import { buttonVariants } from "@/components/ui/button";
import { CONTACT_EMAIL, GEOLAUDO_URL, MODULES, MODULE_IDS, WHATSAPP_URL } from "@/lib/modules";

const steps = [
  {
    n: "01",
    title: "Grave",
    text: "Vídeo com o GPS do celular, fotos já georreferenciadas ou a câmera do navegador enquanto a equipe caminha o trecho.",
  },
  {
    n: "02",
    title: "Processe",
    text: "O navegador extrai um quadro a cada tantos metros e posiciona cada foto na trilha. O vídeo inteiro não precisa ir para o servidor.",
  },
  {
    n: "03",
    title: "Compartilhe",
    text: "Marque observações, compare campanhas e envie um link somente leitura, com relatório e arquivos para o GIS.",
  },
];

const benefits = [
  "Quadro, coordenada, data e hora no mesmo registro.",
  "Várias campanhas no mesmo projeto, para ver o que mudou.",
  "Observações com categoria do módulo e severidade.",
  "Link somente leitura para cliente, banco ou contador.",
  "Exportação GeoJSON, KML e CSV.",
  "Relatório para impressão ou PDF, com mapa esquemático e fotos.",
];

export function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B5D3B] text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Logo href="/" inverted />
          <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-primary">Sempre grátis</span>
          <nav className="ml-auto hidden items-center gap-5 text-sm text-white/85 md:flex">
            <a href="#como-funciona">Como funciona</a>
            <a href="#modulos">Módulos</a>
            <a href="#contato">Contato</a>
            <a href="/comparativo">Preços</a>
          </nav>
          <Link href="/cadastro" className={`${buttonVariants({ variant: "secondary" })} ml-auto h-9 md:ml-2`}>
            Criar conta — sempre grátis
          </Link>
        </div>
      </header>

      <section className="topo-grid bg-[#0B5D3B] text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div>
            <p className="inline-flex rounded-full bg-white px-4 py-2 text-lg font-semibold text-primary">Sempre grátis</p>
            <p className="mt-3 text-sm tracking-wide text-white/80 uppercase">100% gratuito · CROSSGEO LTDA · Belo Horizonte</p>
            <h1 className="mt-3 max-w-xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
              Acompanhe a obra no mapa, com a foto de cada campanha.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-white/85">
              O CrossGeo Inspector guarda o mesmo ponto ao longo do tempo. A equipe compara antes e depois,
              marca pendências e entrega o relatório. O uso é sempre grátis.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/cadastro" className={`${buttonVariants({ variant: "secondary" })} h-11 px-4`}>
                Criar conta — sempre grátis
              </Link>
              <Link href="/app/inspecao/demo-obra" className={`${buttonVariants({ variant: "outline" })} h-11 border-white/30 bg-transparent px-4 text-white hover:bg-white/10`}>
                Ver a demonstração de obra
              </Link>
              <Link href="/app/inspecao/demo-infra" className={`${buttonVariants({ variant: "outline" })} h-11 border-white/30 bg-transparent px-4 text-white hover:bg-white/10`}>
                Ver a infraestrutura
              </Link>
            </div>
          </div>
          <figure className="overflow-hidden rounded-2xl bg-[#073d27] p-3 shadow-2xl ring-1 ring-white/15">
            <img
              src="/obra/08-2012-07-12-aerea-overhead.jpg"
              alt="Vista aérea da Arena de Pernambuco em julho de 2012"
              className="aspect-[4/3] w-full rounded-xl object-cover"
            />
            <figcaption className="px-2 pt-3 text-xs leading-5 text-white/75">
              Demonstração. Gustavo Maia / Ministério do Esporte · CC BY 2.0 · Arena de Pernambuco, julho de 2012.
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="como-funciona" className="mx-auto w-full max-w-6xl px-4 py-16">
        <h2 className="text-3xl font-semibold tracking-tight">Grave, processe, compartilhe</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map((step) => (
            <article key={step.n} className="rounded-2xl bg-white p-5 ring-1 ring-border">
              <p className="font-heading text-sm text-primary">{step.n}</p>
              <h3 className="mt-2 text-xl font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="modulos" className="bg-white py-16">
        <div className="mx-auto w-full max-w-6xl px-4">
          <h2 className="text-3xl font-semibold tracking-tight">Um aplicativo, cinco módulos</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            A categoria da observação muda conforme o trabalho. O mapa, as campanhas e o compartilhamento são os mesmos.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {MODULE_IDS.map((id) => {
              const info = MODULES[id];
              const href =
                id === "obra"
                  ? "/app/inspecao/demo-obra"
                  : id === "infraestrutura"
                    ? "/app/inspecao/demo-infra"
                    :                 id === "rural"
                      ? "/app/nova?modulo=rural"
                      : `/app/nova?modulo=${id}`;
              return (
                <article key={id} className="flex flex-col rounded-2xl border border-border p-5">
                  <span className="grid size-10 place-items-center rounded-lg bg-accent text-primary">
                    <ModuleIcon id={id} />
                  </span>
                  <p className="mt-4 text-xs tracking-wide text-primary uppercase">{info.kicker}</p>
                  <h3 className="mt-1 text-xl font-semibold">{info.title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{info.summary}</p>
                  <Link href={href} className="mt-4 text-sm font-medium text-primary">
                    {id === "obra" || id === "infraestrutura" ? "Abrir a demonstração" : "Abrir o módulo"}
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="text-sm font-medium text-primary">Rural</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Anexo para o GeoLaudo Rural</h2>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            A equipe sobe ou desenha o perímetro do imóvel, caminha a área e o aplicativo indica quais fotos caíram dentro e quais ficaram fora.
            O relatório sai como anexo de vistoria de campo, com link para o banco ou o contador.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/app/nova?modulo=rural" className={`${buttonVariants()} h-10 px-4`}>
              Abrir o módulo rural
            </Link>
            <a href={GEOLAUDO_URL} className={`${buttonVariants({ variant: "outline" })} h-10 px-4`}>
              Abrir o GeoLaudo Rural
            </a>
          </div>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {benefits.map((benefit) => (
            <li key={benefit} className="rounded-xl bg-white px-4 py-4 text-sm leading-6 ring-1 ring-border">
              {benefit}
            </li>
          ))}
        </ul>
      </section>

      <section id="contato" className="bg-[#0B5D3B] text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-14 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-3xl font-semibold">Fale com a CrossGeo</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/80">
              Engenharia, infraestrutura e crédito rural. Belo Horizonte, MG.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={WHATSAPP_URL} className={`${buttonVariants({ variant: "secondary" })} h-11 px-4`}>
              WhatsApp
            </a>
            <a href={`mailto:${CONTACT_EMAIL}`} className={`${buttonVariants({ variant: "outline" })} h-11 border-white/30 bg-transparent px-4 text-white hover:bg-white/10`}>
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:justify-between">
          <p>CROSSGEO LTDA · Belo Horizonte, MG · Sempre grátis</p>
          <p>Fotos de demonstração têm licença aberta. Veja CREDITS.md.</p>
        </div>
      </footer>
    </div>
  );
}

