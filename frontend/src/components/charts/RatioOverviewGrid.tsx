"use client";

import { formatRatioDeltaTR, formatRatioTR } from "@/lib/format";
import type { RatioRow, StatementsResponse } from "@/lib/types";
import { Sparkline } from "@/components/Sparkline";
import { findComparablePeriodCode, RATIO_META } from "./dashboardConfig";

interface RatioOverviewGridProps {
  data: StatementsResponse;
  embedded?: boolean;
}

function computeGaugeProps(row: RatioRow, val: number | null): { widthPct: number; colorCls: string } {
  if (val === null || Number.isNaN(val)) {
    return { widthPct: 0, colorCls: "bg-slate-200" };
  }
  if (row.unit === "pct") {
    const abs = Math.min(Math.max(Math.abs(val), 0), 100);
    const meta = RATIO_META[row.ratio_code];
    const higherIsBetter = meta?.higherIsBetter ?? true;
    const isNeg = val < 0;
    const colorCls =
      isNeg
        ? "bg-[#D55E00]"
        : higherIsBetter
          ? "bg-[#0072B2]"
          : val > 70
            ? "bg-[#D55E00]"
            : "bg-slate-600";
    return { widthPct: abs, colorCls };
  }
  if (row.unit === "ratio") {
    if (row.ratio_code === "current_ratio" || row.ratio_code === "quick_ratio") {
      const pct = Math.min(Math.max((val / 3) * 100, 0), 100);
      return {
        widthPct: pct,
        colorCls: val >= 1.5 ? "bg-[#0072B2]" : val >= 1.0 ? "bg-[#E69F00]" : "bg-[#D55E00]",
      };
    }
    if (row.ratio_code === "cash_ratio") {
      const pct = Math.min(Math.max((val / 1.5) * 100, 0), 100);
      return {
        widthPct: pct,
        colorCls: val >= 0.5 ? "bg-[#0072B2]" : val >= 0.2 ? "bg-[#E69F00]" : "bg-[#D55E00]",
      };
    }
    if (row.ratio_code === "net_debt_to_ebitda" || row.ratio_code === "net_debt_to_equity") {
      if (val <= 0) return { widthPct: 100, colorCls: "bg-[#0072B2]" };
      const maxScale = row.ratio_code === "net_debt_to_ebitda" ? 5 : 2;
      const pct = Math.min(Math.max((val / maxScale) * 100, 6), 100);
      return {
        widthPct: pct,
        colorCls: val <= maxScale * 0.4 ? "bg-[#0072B2]" : val <= maxScale * 0.7 ? "bg-[#E69F00]" : "bg-[#D55E00]",
      };
    }
    const pct = Math.min(Math.max((Math.abs(val) / 2.5) * 100, 6), 100);
    return { widthPct: pct, colorCls: val < 0 ? "bg-[#D55E00]" : "bg-slate-700" };
  }
  // tl (net_debt): <= 0 means net cash (good)
  return {
    widthPct: 100,
    colorCls: val <= 0 ? "bg-[#0072B2]" : "bg-[#D55E00]",
  };
}

export function RatioOverviewGrid({
  data,
  embedded = false,
}: RatioOverviewGridProps) {
  const latestPeriod = data.periods[0];
  if (!latestPeriod || !data.ratios.length) return null;

  const compPeriodCode = findComparablePeriodCode(data.periods, 0);

  const grouped = new Map<string, RatioRow[]>();
  for (const r of data.ratios) {
    const list = grouped.get(r.category) ?? [];
    list.push(r);
    grouped.set(r.category, list);
  }

  if (grouped.size === 0) return null;

  return (
    <div className={embedded ? "space-y-5" : "space-y-6 pt-4"}>
      {embedded ? (
        <div className="flex justify-end text-xs text-ink-muted">
          <span>
            Odak dönem:{" "}
            <strong className="font-medium text-ink">
              {latestPeriod.period_code}
            </strong>
            {compPeriodCode ? ` (karşılaştırma: ${compPeriodCode})` : ""}
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2.5">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">
            Tüm Rasyolar Özeti
          </h2>
          <span className="text-xs text-ink-muted">
            Odak dönem:{" "}
            <strong className="font-medium text-ink">
              {latestPeriod.period_code}
            </strong>
            {compPeriodCode ? ` (karşılaştırma: ${compPeriodCode})` : ""}
          </span>
        </div>
      )}

      <div className="space-y-6">
        {Array.from(grouped.entries()).map(([catName, items]) => (
          <div key={catName} className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {catName}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((row) => {
                const meta = RATIO_META[row.ratio_code];
                const val = row.values[latestPeriod.period_code] ?? null;
                const prev = compPeriodCode ? row.values[compPeriodCode] ?? null : null;
                const delta = formatRatioDeltaTR(val, prev, row.unit);
                const higherIsBetter = meta?.higherIsBetter ?? true;
                const gauge = computeGaugeProps(row, val);

                const deltaCls = (() => {
                  if (!delta || Math.abs(delta.diff) < 0.05) {
                    return "bg-surface-hover text-ink-muted";
                  }
                  const isGood = higherIsBetter ? delta.diff > 0 : delta.diff < 0;
                  return isGood
                    ? "bg-sky-50 text-[#0072B2]"
                    : "bg-orange-50 text-[#D55E00]";
                })();

                return (
                  <div
                    key={row.ratio_code}
                    className="rounded-xl border border-line bg-surface p-4 transition hover:border-line-strong"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-ink">
                          {row.label_tr}
                        </div>
                        {meta?.formula && (
                          <div className="mt-0.5 text-[11px] text-ink-subtle">
                            {meta.formula}
                          </div>
                        )}
                      </div>
                      {delta && (
                        <span
                          className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums ${deltaCls}`}
                        >
                          {delta.text}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div className="text-lg font-semibold tabular-nums text-ink">
                        {row.ratio_code === "net_debt" && val !== null && val < 0
                          ? `${formatRatioTR(Math.abs(val), "tl")} Net Nakit`
                          : formatRatioTR(val, row.unit)}
                      </div>
                      <Sparkline points={row.sparkline} width={78} height={22} />
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${gauge.colorCls}`}
                        style={{ width: `${gauge.widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
