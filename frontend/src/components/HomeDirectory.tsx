"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { searchCompanies } from "@/lib/api";
import { templateLabelTR } from "@/lib/format";
import type { CompanyListItem, SectorCount } from "@/lib/types";
import { CompanyLogo } from "./CompanyLogo";

interface HomeDirectoryProps {
  initialItems: CompanyListItem[];
  initialTotal: number;
  sectors: SectorCount[];
}

function templateBadgeClass(tpl: string): string {
  if (tpl === "bank") {
    return "border-sky-200/80 bg-sky-50 text-[#0072B2]";
  }
  if (tpl === "insurance") {
    return "border-fuchsia-200/80 bg-fuchsia-50 text-[#AA3377]";
  }
  return "border-emerald-200/80 bg-emerald-50 text-[#007B5A]";
}

export function HomeDirectory({
  initialItems,
  initialTotal,
  sectors,
}: HomeDirectoryProps) {
  const [selectedSector, setSelectedSector] = useState<string>("Tümü");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CompanyListItem[]>(initialItems);
  const [total, setTotal] = useState<number>(initialTotal);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const pageSize = 60;

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      if (selectedSector === "Tümü" && !query.trim() && page === 1) {
        setItems(initialItems);
        setTotal(initialTotal);
        return;
      }
      setLoading(true);
      const data = await searchCompanies({
        q: query.trim() || undefined,
        sector: selectedSector === "Tümü" ? undefined : selectedSector,
        page,
        pageSize,
      });
      setItems(data.items);
      setTotal(data.total);
      setLoading(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [selectedSector, query, page, initialItems, initialTotal]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section id="tum-sirketler" className="scroll-mt-20 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="h-5 w-1 rounded-full bg-gradient-to-b from-[#009E73] to-[#56B4E9]" />
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Tüm BIST Şirketleri
          </h2>
          <span className="rounded-full bg-positive-soft px-2.5 py-0.5 text-xs font-medium text-positive-dark">
            {total} şirket listeleniyor
          </span>
        </div>
        <div className="relative w-full sm:w-80">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Tabloda filtrele (kod veya isim)..."
            className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3.5 text-sm text-ink placeholder:text-ink-subtle transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
        </div>
      </div>

      {/* Sector Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSelectedSector("Tümü");
            setPage(1);
          }}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
            selectedSector === "Tümü"
              ? "border-brand bg-brand text-white shadow-sm"
              : "border-line bg-surface text-ink-secondary hover:border-sky-300 hover:bg-brand-soft/70 hover:text-brand"
          }`}
        >
          Tümü
        </button>
        {sectors.slice(0, 14).map((s) => (
          <button
            key={s.sector}
            type="button"
            onClick={() => {
              setSelectedSector(s.sector);
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              selectedSector === s.sector
                ? "border-brand bg-brand text-white shadow-sm"
                : "border-line bg-surface text-ink-secondary hover:border-sky-300 hover:bg-brand-soft/70 hover:text-brand"
            }`}
          >
            {s.sector}{" "}
            <span className={selectedSector === s.sector ? "text-sky-100" : "text-ink-subtle"}>
              {s.count}
            </span>
          </button>
        ))}
      </div>

      {/* Directory Table */}
      <div
        className={`overflow-hidden rounded-xl border border-line bg-surface shadow-sm transition-opacity ${
          loading ? "opacity-60" : ""
        }`}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-gradient-to-r from-slate-50 via-sky-50/50 to-emerald-50/40 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <th className="w-[130px] px-4 py-2.5">Kod</th>
                <th className="px-4 py-2.5">Şirket Adı</th>
                <th className="px-4 py-2.5">Sektör</th>
                <th className="px-4 py-2.5">Şablon</th>
                <th className="px-4 py-2.5 text-right">Son Dönem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-ink-muted">
                    Filtreye uygun şirket bulunamadı.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.ticker}
                    className="transition-colors hover:bg-sky-50/40"
                  >
                    <td className="px-4 py-2.5 font-bold text-brand">
                      <Link
                        href={`/hisse/${item.ticker}`}
                        className="inline-flex items-center gap-2 hover:underline"
                      >
                        <CompanyLogo
                          ticker={item.ticker}
                          name={item.name}
                          size="sm"
                        />
                        <span>{item.ticker}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-ink-secondary">
                      <Link href={`/hisse/${item.ticker}`} className="hover:text-ink">
                        {item.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-muted">{item.sector}</td>
                    <td className="px-4 py-2.5 text-xs">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${templateBadgeClass(
                          item.template_type
                        )}`}
                      >
                        {templateLabelTR(item.template_type)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-xs">
                      {item.latest_period_code ? (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-ink">
                          {item.latest_period_code}
                        </span>
                      ) : (
                        <span className="text-ink-subtle">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-xs text-ink-muted">
          <span>
            Sayfa {page} / {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-ink transition hover:border-brand hover:bg-brand-soft hover:text-brand disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-surface disabled:hover:text-ink"
            >
              Önceki
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-ink transition hover:border-brand hover:bg-brand-soft hover:text-brand disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-surface disabled:hover:text-ink"
            >
              Sonraki
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
