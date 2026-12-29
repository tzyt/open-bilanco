import Link from "next/link";
import { CompanyLogo } from "@/components/CompanyLogo";
import { HomeDirectory } from "@/components/HomeDirectory";
import { HomeHeroSearch, type QuickTicker } from "@/components/HomeHeroSearch";
import { getHealth, getLatestDisclosures, getSectors, searchCompanies } from "@/lib/api";
import { formatDateTR, formatMillionsTR, formatPercentTR } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [health, latest, sectors, directory] = await Promise.all([
    getHealth(),
    getLatestDisclosures(12),
    getSectors(),
    searchCompanies({ page: 1, pageSize: 60 }),
  ]);

  const seenTickers = new Set<string>();
  const quickTickers: QuickTicker[] = [];
  const sourceList = latest.length > 0 ? latest : directory.items;
  for (const item of sourceList) {
    if (seenTickers.has(item.ticker)) continue;
    seenTickers.add(item.ticker);
    quickTickers.push({ ticker: item.ticker, name: item.name });
    if (quickTickers.length >= 6) break;
  }

  const companyCount = health?.company_count || directory.total;
  const disclosureCount = health?.disclosure_count ?? 0;

  return (
    <div className="space-y-12">
      {/* Colorful Hero with Centerpiece Search */}
      <section className="relative rounded-2xl border border-sky-200/80 bg-gradient-to-br from-[#EFF8FF] via-white to-[#ECFDF5] p-6 shadow-sm sm:p-9">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#56B4E9]/20 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#009E73]/15 blur-3xl" />
        </div>

        <div className="relative z-10 space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/90 px-3 py-1 text-xs font-medium text-brand shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#009E73]" />
              KAP Verileri · Kayıtsız &amp; Ücretsiz
            </span>

            <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-ink sm:text-4xl sm:leading-tight">
              BIST bilançoları,{" "}
              <span className="bg-gradient-to-r from-[#0072B2] to-[#009E73] bg-clip-text text-transparent">
                sade ve okunur.
              </span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
              Tüm BIST şirketlerinin kamuya açık bilançolarından üretilen finansal rasyolar ve
              karşılaştırmalı grafikler — kayıt gerektirmeden, sade ve okunur tek ekranda.
            </p>
          </div>

          <HomeHeroSearch quickTickers={quickTickers} />

          <div className="flex flex-wrap gap-2.5 pt-1 text-xs">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/85 px-3 py-1.5 shadow-sm">
              <span className="font-bold tabular-nums text-brand">
                {companyCount.toLocaleString("tr-TR")}
              </span>
              <span className="text-ink-secondary">BIST Şirketi</span>
            </div>
            {disclosureCount > 0 && (
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/85 px-3 py-1.5 shadow-sm">
                <span className="font-bold tabular-nums text-positive-dark">
                  {disclosureCount.toLocaleString("tr-TR")}
                </span>
                <span className="text-ink-secondary">Bilanço Bildirimi</span>
              </div>
            )}
            {sectors.length > 0 && (
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/80 bg-white/85 px-3 py-1.5 shadow-sm">
                <span className="font-bold tabular-nums text-[#B45309]">
                  {sectors.length.toLocaleString("tr-TR")}
                </span>
                <span className="text-ink-secondary">Sektör</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Latest Published Disclosures */}
      <section id="son-bilancolar" className="scroll-mt-20 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-gradient-to-b from-[#0072B2] to-[#009E73]" />
            <h2 className="text-base font-semibold tracking-tight text-ink">
              Son Açıklanan Bilançolar
            </h2>
          </div>
          <span className="rounded-full border border-sky-200/70 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand">
            Rakamlar Milyon TL
          </span>
        </div>

        {latest.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface-subtle/60 px-4 py-8 text-center text-sm text-ink-muted">
            Henüz yüklenmiş bilanço bulunmuyor. Veri pipeline çalıştırıldığında burada
            otomatik listelenecektir.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-gradient-to-r from-slate-50 via-sky-50/60 to-emerald-50/40 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                    <th className="px-4 py-2.5">Hisse</th>
                    <th className="px-4 py-2.5">Dönem</th>
                    <th className="px-4 py-2.5 text-right">Satışlar / Ana Gelir</th>
                    <th className="px-4 py-2.5 text-right">Net Dönem Kârı</th>
                    <th className="px-4 py-2.5 text-right">Tarih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {latest.map((item) => (
                    <tr
                      key={`${item.ticker}-${item.period_code}`}
                      className="transition-colors hover:bg-sky-50/40"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/hisse/${item.ticker}`}
                          className="group inline-flex items-center gap-2"
                        >
                          <CompanyLogo
                            ticker={item.ticker}
                            name={item.name}
                            size="sm"
                          />
                          <span className="rounded-md bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand transition-colors group-hover:bg-brand group-hover:text-white">
                            {item.ticker}
                          </span>
                          <span className="hidden max-w-[220px] truncate text-xs text-ink-muted sm:inline">
                            {item.name}
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md border border-emerald-200/70 bg-positive-soft px-2 py-0.5 text-xs font-medium tabular-nums text-positive-dark">
                          {item.period_code}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className="font-medium text-ink">
                          {formatMillionsTR(item.headline_amount_tl)}
                        </span>
                        {item.headline_yoy_pct !== null && (
                          <span
                            className={`ml-2 inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${
                              item.headline_yoy_pct >= 0
                                ? "bg-sky-50 text-[#0072B2]"
                                : "bg-orange-50 text-[#D55E00]"
                            }`}
                          >
                            {formatPercentTR(item.headline_yoy_pct, true)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span
                          className={`font-medium ${
                            (item.net_income_tl ?? 0) < 0 ? "text-[#D55E00]" : "text-ink"
                          }`}
                        >
                          {formatMillionsTR(item.net_income_tl)}
                        </span>
                        {item.net_income_yoy_pct !== null && (
                          <span
                            className={`ml-2 inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${
                              item.net_income_yoy_pct >= 0
                                ? "bg-sky-50 text-[#0072B2]"
                                : "bg-orange-50 text-[#D55E00]"
                            }`}
                          >
                            {formatPercentTR(item.net_income_yoy_pct, true)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-ink-subtle">
                        {formatDateTR(item.published_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Full BIST Directory */}
      <HomeDirectory
        initialItems={directory.items}
        initialTotal={directory.total}
        sectors={sectors}
      />
    </div>
  );
}
