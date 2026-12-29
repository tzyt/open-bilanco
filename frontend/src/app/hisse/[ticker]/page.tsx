import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompanyView } from "@/components/CompanyView";
import { getCompanyStatements } from "@/lib/api";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ ticker: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { ticker } = await params;
  const code = ticker.toUpperCase();
  const data = await getCompanyStatements(code, "all", 20);
  if (!data) {
    return { title: `${code} bulunamadı` };
  }
  return {
    title: `${data.company.ticker} — ${data.company.name} Finansal Rasyolar & Grafikler`,
    description: `${data.company.name} (${data.company.ticker}) satış/maliyet karşılaştırması, kârlılık marjları, likidite, borçluluk ve nakit akışı grafikleri.`,
  };
}

export default async function CompanyPage({ params }: PageProps) {
  const { ticker } = await params;
  const data = await getCompanyStatements(ticker.toUpperCase(), "all", 20);

  if (!data) {
    notFound();
  }

  return <CompanyView initialData={data} />;
}
