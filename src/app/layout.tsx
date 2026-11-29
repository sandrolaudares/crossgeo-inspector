import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { Outfit, Source_Sans_3 } from "next/font/google";
import "./globals.css";

const source = Source_Sans_3({
  subsets: ["latin", "latin-ext"],
  variable: "--font-source",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "CrossGeo Inspector",
    template: "%s · CrossGeo Inspector",
  },
  description:
    "Plataforma de vistoria de campo da CROSSGEO LTDA. Grave o percurso, extraia os quadros no mapa e compartilhe a evidência com a equipe e o cliente.",
  applicationName: "CrossGeo Inspector",
  appleWebApp: { capable: true, title: "CrossGeo Coletor", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0B5D3B",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${source.variable} ${outfit.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
