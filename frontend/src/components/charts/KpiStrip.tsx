"use client";

import { formatRatioDeltaTR, formatRatioTR } from "@/lib/format";
import type { StatementsResponse } from "@/lib/types";
import { Sparkline } from "@/components/Sparkline";
import { findComparablePeriodCode, RATIO_META } from "./dashboardConfig";

interface KpiStripProps {
  data: StatementsResponse;
  ratioCodes: string[];
}

export function KpiStrip({ data, ratioCodes }: KpiStripProps) {
  const latestPeriod = data.periods[0];
  if (!latestPeriod) return null;

  const compPeriodCode = findComparablePeriodCode(data.periods, 0);
  const ratioMap = new Map(data.ratios.map((r) => [r.ratio_code, r]));
  const visibleCodes = ratioCodes.filter((code) => ratioMap.has(code));

  if (!visibleCodes.length) return null;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {visibleCodes.map((code) => {
        const row = ratioMap.get(code)!;
        const meta = RATIO_META[code];
        const latestVal = row.values[latestPeriod.period_code] ?? null;
        const prevVal = compPeriodCode
          ? row.values[compPeriodCode] ?? null
          : null;
        const delta = formatRatioDeltaTR(latestVal, prevVal, row.unit);
        const higherIsBetter = meta?.higherIsBetter ?? true;

        const deltaColor = (() => {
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
            key={code}
            className="flex flex-col justify-between rounded-xl border border-line bg-surface p-3.5 transition hover:border-line-strong"
            title={meta?.formula}
          >
            <div className="text-[11px] font-medium leading-snug text-ink-muted">
              {meta?.shortLabel ?? row.label_tr}
            </div>

            <div className="mt-2 text-lg font-semibold tracking-tight tabular-nums text-ink sm:text-[19px]">
              {formatRatioTR(latestVal, row.unit)}
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              {delta ? (
                <span
                  className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums ${deltaColor}`}
                  title={
                    compPeriodCode
                      ? `${compPeriodCode} dönemine göre değişim`
                      : "Önceki döneme göre değişim"
                  }
                >
                  {delta.text}
                </span>
              ) : (
                <span className="text-[10px] text-ink-subtle">—</span>
              )}
              <Sparkline points={row.sparkline} width={58} height={20} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
