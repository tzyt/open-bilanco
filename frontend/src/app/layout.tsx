import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { getHealth } from "@/lib/api";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "AÇIK BİLANÇO — Sade ve Okunur BIST Finansal Tabloları",
    template: "%s | AÇIK BİLANÇO",
  },
  description:
    "Kayıt gerektirmeyen, reklamsız, tablo içi görselleştirme odaklı BIST gelir tablosu, bilanço, nakit akış ve finansal oran platformu.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const health = await getHealth();

  return (
    <html lang="tr" className={inter.variable}>
      <body className="flex min-h-screen flex-col font-sans text-ink antialiased">
        <Header />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
        <Footer lastIngestedAt={health?.last_ingested_at} />
      </body>
    </html>
  );
}
