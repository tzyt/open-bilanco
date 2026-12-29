"use client";

import { useState } from "react";
import {
  formatMarketCapTL,
  formatMarketCapUSD,
  formatPercentTR,
  formatPriceTL,
  formatPriceUSD,
  formatTimeTR,
} from "@/lib/format";
import type { CompanyMarket, CompanyOwnership } from "@/lib/types";

interface MarketOwnershipCardProps {
  market: CompanyMarket | null;
  marketLoading: boolean;
  ownership: CompanyOwnership | null;
  ownershipLoading: boolean;
}

const OWNER_COLORS = [
  "#0F172A",
  "#0072B2",
  "#009E73",
  "#E69F00",
  "#AA3377",
  "#56B4E9",
];

function getOwnerColor(isOther: boolean, namedIdx: number): string {
  if (isOther) return "#CBD5E1";
  return OWNER_COLORS[namedIdx % OWNER_COLORS.length];
}

export function MarketOwnershipCard({
  market,
  marketLoading,
  ownership,
  ownershipLoading,
}: MarketOwnershipCardProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const marketCapTl = market?.market_cap_tl ?? ownership?.market_cap_tl ?? null;
  const fxRate = market?.usd_try_rate ?? null;
  const marketCapUsd =
    market?.market_cap_usd ??
    (marketCapTl !== null && fxRate !== null && fxRate > 0
      ? marketCapTl / fxRate
      : null);
  const freeFloatPct = market?.free_float_pct ?? ownership?.free_float_pct ?? null;
  const dailyPct = market?.daily_change_pct ?? null;
  const updatedTime = formatTimeTR(market?.updated_at);

  const dailyBadgeCls = (() => {
    if (dailyPct === null || Math.abs(dailyPct) < 0.01) {
      return "bg-surface-hover text-ink-muted";
    }
    return dailyPct > 0
      ? "bg-sky-50 text-[#0072B2]"
      : "bg-orange-50 text-[#D55E00]";
  })();

  const rawShareholders = ownership?.shareholders ?? [];

  let namedColorIdx = 0;
  const shareholders = rawShareholders.map((s) => {
    const color = getOwnerColor(s.is_other, namedColorIdx);
    if (!s.is_other) namedColorIdx += 1;
    const normName = s.name.trim().toLocaleLowerCase("tr-TR");
    const displayLabel =
      s.is_other && (normName === "diğer" || normName === "diger")
        ? "Diğer (Halka Açık)"
        : s.name;
    return { ...s, color, displayLabel };
  });

  const totalShare = shareholders.reduce(
    (sum, s) => sum + Math.max(s.share_pct, 0),
    0
  );

  const cx = 50;
  const cy = 50;
  const r = 46;

  let cumulativeAngle = -Math.PI / 2;
  const slices = shareholders.map((s, idx) => {
    const val = Math.max(s.share_pct, 0);
    const fraction = totalShare > 0 ? val / totalShare : 0;
    const startAngle = cumulativeAngle;
    const sweepAngle = fraction * Math.PI * 2;
    const endAngle = startAngle + sweepAngle;
    cumulativeAngle = endAngle;

    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = sweepAngle > Math.PI ? 1 : 0;

    return {
      idx,
      fraction,
      path: `M ${cx} ${cy} L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`,
      ...s,
    };
  });

  return (
    <div className="grid grid-cols-1 divide-y divide-line rounded-xl border border-line bg-surface lg:grid-cols-12 lg:divide-x lg:divide-y-0">
      {/* Left pane: Live Price & Market Cap (TL / USD) */}
      <div className="px-3.5 py-3 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-tight text-ink">
            Piyasa Özeti
          </span>
          {(fxRate !== null || updatedTime) && (
            <span className="text-[11px] tabular-nums text-ink-subtle">
              {fxRate !== null
                ? `USD/TRY: ${fxRate.toLocaleString("tr-TR", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
                : ""}
              {fxRate !== null && updatedTime ? " · " : ""}
              {updatedTime || ""}
            </span>
          )}
        </div>

        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* 1. Anlık Fiyat */}
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-ink-muted">
              Anlık Fiyat
            </div>
            {marketLoading && !market ? (
              <div className="space-y-1.5 animate-pulse">
                <div className="h-5 w-20 rounded bg-slate-100" />
                <div className="h-4 w-16 rounded bg-slate-100" />
              </div>
            ) : (
              <>
                <div className="text-lg font-semibold tracking-tight tabular-nums text-ink">
                  {formatPriceTL(market?.price_tl)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {dailyPct !== null && (
                    <span
                      className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums ${dailyBadgeCls}`}
                      title="Günlük fiyat değişimi"
                    >
                      {formatPercentTR(dailyPct, true)}
                    </span>
                  )}
                  <span className="text-xs font-medium tabular-nums text-ink-secondary">
                    {formatPriceUSD(market?.price_usd)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* 2. Piyasa Değeri (TL) */}
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-ink-muted">
              Piyasa Değeri (TL)
            </div>
            {marketLoading && !market && !ownership ? (
              <div className="space-y-1.5 animate-pulse">
                <div className="h-5 w-20 rounded bg-slate-100" />
                <div className="h-3.5 w-14 rounded bg-slate-100" />
              </div>
            ) : (
              <>
                <div className="text-lg font-semibold tracking-tight tabular-nums text-ink">
                  {formatMarketCapTL(marketCapTl)}
                </div>
                <div className="text-[11px] text-ink-subtle">Anlık PD</div>
              </>
            )}
          </div>

          {/* 3. Piyasa Değeri (USD) */}
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-ink-muted">
              Piyasa Değeri (USD)
            </div>
            {marketLoading && !market && !ownership ? (
              <div className="space-y-1.5 animate-pulse">
                <div className="h-5 w-20 rounded bg-slate-100" />
                <div className="h-3.5 w-16 rounded bg-slate-100" />
              </div>
            ) : (
              <>
                <div className="text-lg font-semibold tracking-tight tabular-nums text-ink">
                  {formatMarketCapUSD(marketCapUsd)}
                </div>
                <div className="text-[11px] text-ink-subtle">USD bazlı PD</div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right pane: Ownership & Free-Float Pie Chart */}
      <div className="px-3.5 py-3 lg:col-span-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-tight text-ink">
            Ortaklık Yapısı
          </span>
          {freeFloatPct !== null && (
            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#0072B2]">
              Halka Açıklık: {formatPercentTR(freeFloatPct)}
            </span>
          )}
        </div>

        {ownershipLoading && !ownership ? (
          <div className="flex items-center gap-3 animate-pulse">
            <div className="h-[76px] w-[76px] shrink-0 rounded-full bg-slate-100" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-32 rounded bg-slate-100" />
              <div className="h-3 w-24 rounded bg-slate-100" />
              <div className="h-3 w-28 rounded bg-slate-100" />
            </div>
          </div>
        ) : slices.length > 0 ? (
          <div className="flex items-center gap-3">
            <svg
              width={76}
              height={76}
              viewBox="0 0 100 100"
              className="shrink-0"
              role="img"
              aria-label="Ortaklık yapısı pasta grafiği"
              onMouseLeave={() => setHoverIdx(null)}
            >
              {slices.map((s) => {
                if (s.fraction <= 0) return null;
                const opacity = hoverIdx === null || hoverIdx === s.idx ? 1 : 0.4;
                if (s.fraction >= 0.9999) {
                  return (
                    <circle
                      key={`${s.name}-${s.idx}`}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={s.color}
                      opacity={opacity}
                      className="cursor-pointer transition-opacity duration-150"
                      onMouseEnter={() => setHoverIdx(s.idx)}
                    >
                      <title>
                        {s.displayLabel}: {formatPercentTR(s.share_pct)}
                      </title>
                    </circle>
                  );
                }
                return (
                  <path
                    key={`${s.name}-${s.idx}`}
                    d={s.path}
                    fill={s.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                    opacity={opacity}
                    className="cursor-pointer transition-opacity duration-150"
                    onMouseEnter={() => setHoverIdx(s.idx)}
                  >
                    <title>
                      {s.displayLabel}: {formatPercentTR(s.share_pct)}
                    </title>
                  </path>
                );
              })}
            </svg>

            <ul
              className="min-w-0 flex-1 space-y-1 text-[11.5px]"
              onMouseLeave={() => setHoverIdx(null)}
            >
              {slices.map((s) => {
                const isDimmed = hoverIdx !== null && hoverIdx !== s.idx;
                return (
                  <li
                    key={`${s.name}-${s.idx}`}
                    onMouseEnter={() => setHoverIdx(s.idx)}
                    className={`flex cursor-pointer items-center justify-between gap-2 transition-opacity duration-150 ${
                      isDimmed ? "opacity-45" : "opacity-100"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate text-ink-secondary" title={s.displayLabel}>
                        {s.displayLabel}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-ink">
                      {formatPercentTR(s.share_pct)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="py-4 text-xs text-ink-subtle">
            Ortaklık yapısı verisi bulunamadı.
          </p>
        )}
      </div>
    </div>
  );
}
