"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  getCompanyMarket,
  getCompanyOwnership,
  getCompanyStatements,
} from "@/lib/api";
import { formatDateTR, templateLabelTR } from "@/lib/format";
import type {
  CompanyMarket,
  CompanyOwnership,
  StatementsResponse,
} from "@/lib/types";
import { CompanyLogo } from "./CompanyLogo";
import { buildDashboardConfig, type DashboardSectionMeta } from "./charts/dashboardConfig";
import { FinancialChart, type FinancialChartConfig } from "./charts/FinancialChart";
import { KpiStrip } from "./charts/KpiStrip";
import { MarketOwnershipCard } from "./charts/MarketOwnershipCard";
import { RatioOverviewGrid } from "./charts/RatioOverviewGrid";

type AccordionSection = DashboardSectionMeta & {
  kind: "charts" | "ratios";
  charts: FinancialChartConfig[];
  countLabel: string;
};

interface CompanyViewProps {
  initialData: StatementsResponse;
}

export function CompanyView({ initialData }: CompanyViewProps) {
  const [data, setData] = useState<StatementsResponse>(initialData);
  const [view, setView] = useState<"all" | "annual">(
    initialData.view === "annual" ? "annual" : "all"
  );
  const [limit, setLimit] = useState<number>(
    initialData.view === "annual" ? 15 : 20
  );
  const [loadingView, setLoadingView] = useState(false);
  const [market, setMarket] = useState<CompanyMarket | null>(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [ownership, setOwnership] = useState<CompanyOwnership | null>(null);
  const [ownershipLoading, setOwnershipLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const ticker = data.company.ticker;
    setMarketLoading(true);
    setOwnershipLoading(true);

    getCompanyMarket(ticker)
      .then((res) => {
        if (active) setMarket(res);
      })
      .finally(() => {
        if (active) setMarketLoading(false);
      });

    getCompanyOwnership(ticker)
      .then((res) => {
        if (active) setOwnership(res);
      })
      .finally(() => {
        if (active) setOwnershipLoading(false);
      });

    return () => {
      active = false;
    };
  }, [data.company.ticker]);

  const dashboard = useMemo(() => buildDashboardConfig(data), [data]);

  const [openSections, setOpenSections] = useState<Set<string>>(() => {
    const defaults = dashboard.sections
      .filter((s) => s.defaultOpen)
      .map((s) => s.id);
    if (defaults.length > 0) return new Set(defaults);
    if (dashboard.sections.length > 0) return new Set([dashboard.sections[0].id]);
    return new Set();
  });

  const latestPeriod = data.periods[0];
  const oldestPeriod = data.periods[data.periods.length - 1];
  const rangeOptions =
    view === "annual"
      ? [
          { label: "5 Yıl", limit: 5 },
          { label: "10 Yıl", limit: 15 },
        ]
      : [
          { label: "2 Yıl", limit: 8 },
          { label: "5 Yıl", limit: 20 },
          { label: "10 Yıl", limit: 40 },
        ];

  const accordionSections = useMemo<AccordionSection[]>(() => {
    const list: AccordionSection[] = dashboard.sections
      .map((meta): AccordionSection => {
        const charts = dashboard.charts.filter((c) => c.category === meta.id);
        return {
          ...meta,
          kind: "charts",
          charts,
          countLabel: `${charts.length} grafik`,
        };
      })
      .filter((s) => s.charts.length > 0);

    if (data.ratios.length > 0 && data.periods.length > 0) {
      list.push({
        id: "all-ratios",
        title: "Tüm Finansal Rasyolar Özeti",
        shortTitle: "Tüm Rasyolar",
        question: "Tek bakışta tüm finansal oranlar ve son dönem değişimleri neler?",
        guidance:
          "Son dönem oranlarının bir önceki yıl aynı dönemine göre yönüne ve mini trend çizgilerinin istikrarına bakın.",
        defaultOpen: false,
        kind: "ratios",
        charts: [],
        countLabel: `${data.ratios.length} rasyo`,
      });
    }

    return list;
  }, [dashboard.charts, dashboard.sections, data.periods.length, data.ratios.length]);

  const allOpen =
    accordionSections.length > 0 &&
    accordionSections.every((s) => openSections.has(s.id));

  const toggleSection = (id: string) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const jumpToSection = (id: string) => {
    setOpenSections((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`section-${id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const toggleAll = () => {
    if (allOpen) {
      setOpenSections(new Set());
    } else {
      setOpenSections(new Set(accordionSections.map((s) => s.id)));
    }
  };

  const handleToggleView = async (nextView: "all" | "annual") => {
    if (nextView === view) return;
    const nextLimit = nextView === "annual" ? 15 : 20;
    setView(nextView);
    setLimit(nextLimit);
    setLoadingView(true);
    const next = await getCompanyStatements(data.company.ticker, nextView, nextLimit);
    setLoadingView(false);
    if (next) {
      setData(next);
    }
  };

  const handleChangeLimit = async (nextLimit: number) => {
    if (nextLimit === limit) return;
    setLimit(nextLimit);
    setLoadingView(true);
    const next = await getCompanyStatements(data.company.ticker, view, nextLimit);
    setLoadingView(false);
    if (next) {
      setData(next);
    }
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Company Header */}
      <div className="space-y-3 border-b border-line pb-4">
        <div className="text-xs text-ink-muted">
          <Link href="/" className="hover:text-ink">
            Tüm Hisseler
          </Link>
          <span className="mx-1.5 text-ink-subtle">/</span>
          <span className="font-medium text-ink">{data.company.ticker}</span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <CompanyLogo
                ticker={data.company.ticker}
                name={data.company.name}
                size="lg"
              />
              <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                {data.company.ticker}
              </h1>
              <span className="text-base font-normal text-ink-muted">
                {data.company.name}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
              {latestPeriod && (
                <span>
                  Son dönem:{" "}
                  <strong className="font-medium text-ink">
                    {latestPeriod.period_code}
                  </strong>{" "}
                  ({formatDateTR(latestPeriod.published_at)})
                </span>
              )}
              {oldestPeriod && latestPeriod && data.periods.length > 1 && (
                <>
                  <span>·</span>
                  <span className="tabular-nums">
                    {oldestPeriod.period_code} – {latestPeriod.period_code} ({data.periods.length} dönem)
                  </span>
                </>
              )}
              <span>·</span>
              <span>Finansal Rasyolar &amp; Karşılaştırmalı Grafikler</span>
              {latestPeriod?.tms29_applied && (
                <>
                  <span>·</span>
                  <span
                    className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800"
                    title="Bu dönemde TMS 29 yüksek enflasyonlu ekonomilerde finansal raporlama standardı uygulanmıştır."
                  >
                    TMS 29 uygulanmıştır
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <span className="rounded-md border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary">
              {data.company.sector}
            </span>
            {data.company.template_type !== "standard" && (
              <span className="rounded-md border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-muted">
                {templateLabelTR(data.company.template_type)}
              </span>
            )}
            {(latestPeriod?.kap_url || data.company.kap_profile_url) && (
              <a
                href={latestPeriod?.kap_url || data.company.kap_profile_url || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink transition hover:border-line-strong hover:bg-surface-subtle"
              >
                KAP
                <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
        </div>

        <MarketOwnershipCard
          market={market}
          marketLoading={marketLoading}
          ownership={ownership}
          ownershipLoading={ownershipLoading}
        />

        <div
          className={
            loadingView ? "opacity-60 transition-opacity" : "transition-opacity"
          }
        >
          <KpiStrip data={data} ratioCodes={dashboard.kpiCodes} />
        </div>
      </div>

      {/* Quick-Jump Shortcuts + Period Toggle */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {accordionSections.map((sec, idx) => {
            const isOpen = openSections.has(sec.id);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => jumpToSection(sec.id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                  isOpen
                    ? "border-line-strong bg-surface-subtle text-ink"
                    : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                {idx + 1}. {sec.shortTitle}
              </button>
            );
          })}
          {accordionSections.length > 0 && (
            <button
              type="button"
              onClick={toggleAll}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-[#0072B2] transition hover:bg-sky-50"
            >
              {allOpen ? "Tümünü Kapat" : "Tümünü Aç"}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="inline-flex rounded-md border border-line bg-surface-subtle p-0.5 text-xs">
            {rangeOptions.map((opt) => (
              <button
                key={opt.limit}
                type="button"
                onClick={() => handleChangeLimit(opt.limit)}
                className={`rounded px-2.5 py-1 font-medium transition ${
                  limit === opt.limit
                    ? "bg-surface text-ink shadow-sm"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-md border border-line bg-surface-subtle p-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleToggleView("all")}
              className={`rounded px-2.5 py-1 font-medium transition ${
                view === "all"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Tüm Dönemler
            </button>
            <button
              type="button"
              onClick={() => handleToggleView("annual")}
              className={`rounded px-2.5 py-1 font-medium transition ${
                view === "annual"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Sadece Yıllık
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard Body */}
      <div
        className={`space-y-6 ${
          loadingView ? "opacity-60 transition-opacity" : "transition-opacity"
        }`}
      >
        {accordionSections.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface-subtle/50 px-4 py-12 text-center text-sm text-ink-muted">
            Bu şirket için görselleştirilecek yeterli dönem verisi bulunamadı.
          </div>
        ) : (
          <div className="space-y-4">
            {accordionSections.map((sec, idx) => {
              const isOpen = openSections.has(sec.id);
              return (
                <section
                  key={sec.id}
                  id={`section-${sec.id}`}
                  className="scroll-mt-20 overflow-hidden rounded-xl border border-line bg-surface"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(sec.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-surface-subtle/60 sm:items-center sm:px-5 sm:py-4"
                  >
                    <div className="flex min-w-0 items-start gap-3 sm:items-center">
                      <span
                        className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums sm:mt-0 ${
                          isOpen
                            ? "bg-ink text-white"
                            : "border border-line bg-surface-subtle text-ink-secondary"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold tracking-tight text-ink">
                          {sec.title}
                        </h2>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {sec.question}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5 pt-0.5 sm:pt-0">
                      <span className="rounded-full border border-line bg-surface-subtle px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink-secondary">
                        {sec.countLabel}
                      </span>
                      <svg
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className={`h-4 w-4 text-ink-muted transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      >
                        <path d="m5 7.5 5 5 5-5" />
                      </svg>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="space-y-4 border-t border-line bg-surface-subtle/40 p-4 sm:p-5">
                      <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary sm:flex-row sm:items-baseline sm:gap-2.5">
                        <span className="inline-flex w-fit shrink-0 items-center rounded bg-sky-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#0072B2]">
                          Neye bakmalı?
                        </span>
                        <span>{sec.guidance}</span>
                      </div>

                      {sec.kind === "charts" ? (
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                          {sec.charts.map((cfg) => (
                            <FinancialChart
                              key={`${cfg.id}-${view}`}
                              periods={dashboard.periods}
                              config={cfg}
                            />
                          ))}
                        </div>
                      ) : (
                        <RatioOverviewGrid data={data} embedded />
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-ink-subtle">
        İpucu: Grafiklerin üzerine gelerek (mobilde dokunarak) dönem detaylarını görebilir,
        üstteki seri etiketlerine tıklayarak serileri gizleyip açabilirsiniz. Ara dönemler
        (03/06/09) kümülatif gelirleri gösterir; ROE, ROA, Aktif Devir Hızı ve Net Borç / FAVÖK
        hesaplanırken dönem kârlılıkları yıllığa dönüştürülür.
      </p>
    </div>
  );
}
