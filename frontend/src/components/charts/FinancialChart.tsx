"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatAxisMillionsTR,
  formatMillionsWithUnitTR,
  formatPercentTR,
  formatRatioTR,
  formatShortPeriod,
} from "@/lib/format";

export type ChartUnit = "tl" | "pct" | "ratio";

export interface BarSeries {
  id: string;
  label: string;
  color: string;
  values: (number | null)[];
  nestedIn?: string;
}

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  values: (number | null)[];
  dashed?: boolean;
  dashArray?: string;
  unit?: ChartUnit;
  signed?: boolean;
  axis?: "left" | "right";
}

export interface ReferenceLine {
  value: number;
  label: string;
  color?: string;
  axis?: "left" | "right";
}

export interface ExtraTooltipRow {
  label: string;
  values: (number | null)[];
  unit: ChartUnit;
}

export interface FinancialChartConfig {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  formulaHint?: string;
  spanFull?: boolean;
  barMode?: "grouped" | "stacked" | "nested";
  leftUnit?: ChartUnit;
  leftDomain?: [number, number];
  rightUnit?: ChartUnit;
  bars?: BarSeries[];
  lines?: LineSeries[];
  referenceLines?: ReferenceLine[];
  extraTooltipRows?: ExtraTooltipRow[];
}

interface FinancialChartProps {
  periods: string[];
  config: FinancialChartConfig;
}

function niceStep(rawStep: number): number {
  if (rawStep <= 0 || !Number.isFinite(rawStep)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const frac = rawStep / pow;
  if (frac <= 1) return 1 * pow;
  if (frac <= 2) return 2 * pow;
  if (frac <= 2.5) return 2.5 * pow;
  if (frac <= 5) return 5 * pow;
  return 10 * pow;
}

function computeNiceAxis(
  values: number[],
  options: { includeZero?: boolean; tickCount?: number; unit: ChartUnit }
): { min: number; max: number; ticks: number[] } {
  const tickCount = options.tickCount ?? 4;
  if (!values.length) {
    return { min: 0, max: 10, ticks: [0, 5, 10] };
  }

  let dataMin = Math.min(...values);
  let dataMax = Math.max(...values);

  if (options.includeZero) {
    dataMin = Math.min(dataMin, 0);
    dataMax = Math.max(dataMax, 0);
  }

  if (dataMin === dataMax) {
    if (dataMin === 0) {
      dataMax = options.unit === "ratio" ? 2 : options.unit === "pct" ? 10 : 1_000_000;
    } else {
      const pad = Math.abs(dataMin) * 0.25;
      dataMin = options.includeZero ? Math.min(0, dataMin - pad) : dataMin - pad;
      dataMax = options.includeZero ? Math.max(0, dataMax + pad) : dataMax + pad;
    }
  } else {
    const span = dataMax - dataMin;
    const pad = span * (options.includeZero ? 0.1 : 0.15);
    if (!options.includeZero || dataMin < 0) dataMin -= pad;
    if (!options.includeZero || dataMax > 0) dataMax += pad;
  }

  const rawStep = (dataMax - dataMin) / tickCount;
  const step = niceStep(rawStep);
  const niceMin = Math.floor(dataMin / step) * step;
  const niceMax = Math.ceil(dataMax / step) * step;

  const ticks: number[] = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    // Eliminate floating-point artifacts like -0 or 0.30000000000000004
    const cleaned = Math.abs(v) < step * 1e-6 ? 0 : Number(v.toFixed(6));
    ticks.push(cleaned);
  }
  return { min: niceMin, max: niceMax, ticks };
}

function formatAxisTick(value: number, unit: ChartUnit): string {
  if (unit === "tl") return formatAxisMillionsTR(value);
  if (unit === "pct") {
    if (Math.abs(value) >= 100) return `%${Math.round(value)}`;
    if (Math.abs(value % 1) < 0.01) return `%${Math.round(value)}`;
    return `%${value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;
  }
  if (unit === "ratio") {
    if (Math.abs(value % 1) < 0.01) return `${Math.round(value)}x`;
    return `${value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}x`;
  }
  return String(value);
}

function formatValueByUnit(
  value: number | null | undefined,
  unit: ChartUnit,
  signed = false
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (unit === "tl") return formatMillionsWithUnitTR(value);
  if (unit === "pct") return formatPercentTR(value, signed);
  if (unit === "ratio") return formatRatioTR(value, "ratio");
  return String(value);
}

export function FinancialChart({ periods, config }: FinancialChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState<number>(560);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 100) setChartWidth(w);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const allBars = config.bars ?? [];
  const allLines = config.lines ?? [];
  const totalSeriesCount = allBars.length + allLines.length;

  const activeBars = useMemo(
    () => allBars.filter((b) => !hiddenIds.has(b.id)),
    [allBars, hiddenIds]
  );
  const activeLines = useMemo(
    () => allLines.filter((l) => !hiddenIds.has(l.id)),
    [allLines, hiddenIds]
  );

  const hasBarsAtAll = allBars.length > 0;
  const activeLeftLines = useMemo(
    () => activeLines.filter((l) => l.axis === "left" || !hasBarsAtAll || activeBars.length === 0),
    [activeBars.length, activeLines, hasBarsAtAll]
  );
  const activeRightLines = useMemo(
    () => activeLines.filter((l) => l.axis !== "left" && hasBarsAtAll && activeBars.length > 0),
    [activeBars.length, activeLines, hasBarsAtAll]
  );
  const linesUseRightAxis = activeRightLines.length > 0;
  const leftUnit: ChartUnit = config.leftUnit ?? (hasBarsAtAll ? "tl" : allLines[0]?.unit ?? "pct");
  const rightUnit: ChartUnit = config.rightUnit ?? activeRightLines[0]?.unit ?? "pct";
  const leftTickColor =
    linesUseRightAxis && leftUnit === rightUnit ? activeBars[0]?.color ?? "#64748B" : "#64748B";
  const rightTickColor =
    linesUseRightAxis && leftUnit === rightUnit ? activeRightLines[0]?.color ?? "#64748B" : "#64748B";

  const height = config.spanFull ? 300 : 250;
  const padTop = 18;
  const padBottom = 30;
  const padLeft = leftUnit === "tl" ? 58 : 48;
  const padRight = linesUseRightAxis ? 52 : 16;
  const plotW = Math.max(120, chartWidth - padLeft - padRight);
  const plotH = Math.max(100, height - padTop - padBottom);

  const n = periods.length;
  const slotW = n > 0 ? plotW / n : plotW;

  const { leftAxis, rightAxis } = useMemo(() => {
    const leftVals: number[] = [];
    if (activeBars.length > 0) {
      if (config.barMode === "stacked") {
        for (let i = 0; i < n; i++) {
          let posSum = 0;
          let negSum = 0;
          for (const b of activeBars) {
            const v = b.values[i];
            if (v === null || v === undefined) continue;
            if (v >= 0) posSum += v;
            else negSum += v;
          }
          leftVals.push(posSum, negSum);
        }
      } else {
        for (const b of activeBars) {
          for (const v of b.values) {
            if (v !== null && v !== undefined) leftVals.push(v);
          }
        }
      }
    }
    for (const l of activeLeftLines) {
      for (const v of l.values) {
        if (v !== null && v !== undefined) leftVals.push(v);
      }
    }

    for (const ref of config.referenceLines ?? []) {
      if ((ref.axis ?? "left") === "left") {
        leftVals.push(ref.value);
      }
    }

    const lAxis = config.leftDomain
      ? (() => {
          const [min, max] = config.leftDomain;
          const span = max - min;
          const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) =>
            Number((min + span * t).toFixed(6))
          );
          return { min, max, ticks };
        })()
      : computeNiceAxis(leftVals, {
          includeZero: activeBars.length > 0 || leftUnit === "ratio",
          tickCount: 4,
          unit: leftUnit,
        });

    const rightVals: number[] = [];
    if (linesUseRightAxis) {
      for (const l of activeRightLines) {
        for (const v of l.values) {
          if (v !== null && v !== undefined) rightVals.push(v);
        }
      }
      for (const ref of config.referenceLines ?? []) {
        if (ref.axis === "right") rightVals.push(ref.value);
      }
    }

    const rAxis = computeNiceAxis(rightVals, {
      includeZero: false,
      tickCount: 4,
      unit: rightUnit,
    });

    return { leftAxis: lAxis, rightAxis: rAxis };
  }, [
    activeBars,
    activeLeftLines,
    activeRightLines,
    config.barMode,
    config.leftDomain,
    config.referenceLines,
    leftUnit,
    linesUseRightAxis,
    n,
    rightUnit,
  ]);

  const yLeft = (v: number): number => {
    const span = leftAxis.max - leftAxis.min || 1;
    return padTop + plotH - ((v - leftAxis.min) / span) * plotH;
  };

  const yRight = (v: number): number => {
    const span = rightAxis.max - rightAxis.min || 1;
    return padTop + plotH - ((v - rightAxis.min) / span) * plotH;
  };

  const xCenter = (i: number): number => padLeft + i * slotW + slotW / 2;

  const toggleSeries = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        // Keep at least one series visible
        if (totalSeriesCount - next.size <= 1) return prev;
        next.add(id);
      }
      return next;
    });
  };

  const hasAnyData = useMemo(() => {
    for (const b of allBars) {
      if (b.values.some((v) => v !== null && v !== undefined)) return true;
    }
    for (const l of allLines) {
      if (l.values.some((v) => v !== null && v !== undefined)) return true;
    }
    return false;
  }, [allBars, allLines]);

  const zeroInLeft = leftAxis.min <= 0 && leftAxis.max >= 0;
  const zeroY = zeroInLeft ? yLeft(0) : yLeft(leftAxis.min);
  const useShortLabels = n >= 8 || chartWidth < 460;
  const showSingleArea = activeBars.length === 0 && activeLines.length === 1;

  const barColumns = useMemo<BarSeries[][]>(() => {
    if (config.barMode === "stacked") return [];
    const hasNestedIn = activeBars.some((b) => Boolean(b.nestedIn));
    if (config.barMode === "nested" && !hasNestedIn) {
      return activeBars.length ? [activeBars] : [];
    }
    const activeIds = new Set(activeBars.map((b) => b.id));
    const cols: BarSeries[][] = [];
    const colByParent = new Map<string, BarSeries[]>();
    for (const b of activeBars) {
      if (!b.nestedIn || !activeIds.has(b.nestedIn)) {
        const col: BarSeries[] = [b];
        cols.push(col);
        colByParent.set(b.id, col);
      }
    }
    for (const b of activeBars) {
      if (b.nestedIn && activeIds.has(b.nestedIn)) {
        const parentCol = colByParent.get(b.nestedIn);
        if (parentCol) {
          parentCol.push(b);
        } else {
          cols.push([b]);
        }
      }
    }
    return cols;
  }, [activeBars, config.barMode]);

  // Bar geometry
  const colCount = barColumns.length;
  const barGap = colCount > 1 ? (slotW < 18 ? 1 : 2) : 0;
  const maxGroupW = Math.min(slotW * 0.78, config.spanFull ? 64 : 46);
  const colW =
    colCount === 1
      ? Math.min(Math.max(6, slotW * 0.64), config.spanFull ? 52 : 38)
      : colCount > 1
        ? Math.max(2, (maxGroupW - barGap * (colCount - 1)) / colCount)
        : 0;
  const stackedBarW = Math.min(Math.max(4, slotW * 0.62), config.spanFull ? 54 : 38);

  const tooltipIsOnLeft = hoverIdx !== null && hoverIdx > n / 2 - 0.5;
  const tooltipX = hoverIdx !== null ? xCenter(hoverIdx) : 0;

  return (
    <div
      className={`rounded-xl border border-line bg-surface p-5 ${
        config.spanFull ? "lg:col-span-2" : ""
      }`}
    >
      {/* Header */}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[14px] font-semibold tracking-tight text-ink">
              {config.title}
            </h3>
            {config.formulaHint && (
              <span
                className="inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full border border-line text-[10px] font-medium text-ink-subtle"
                title={config.formulaHint}
                aria-label={config.formulaHint}
              >
                ?
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">{config.subtitle}</p>
        </div>

        {/* Interactive Legend */}
        <div className="flex flex-wrap items-center gap-1.5">
          {allBars.map((b) => {
            const hidden = hiddenIds.has(b.id);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => toggleSeries(b.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                  hidden
                    ? "border-line bg-surface text-ink-subtle line-through opacity-60"
                    : "border-line bg-surface-subtle text-ink-secondary hover:border-line-strong hover:text-ink"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: b.color }}
                />
                <span>{b.label}</span>
              </button>
            );
          })}
          {allLines.map((l) => {
            const hidden = hiddenIds.has(l.id);
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => toggleSeries(l.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                  hidden
                    ? "border-line bg-surface text-ink-subtle line-through opacity-60"
                    : "border-line bg-surface-subtle text-ink-secondary hover:border-line-strong hover:text-ink"
                }`}
              >
                <svg width="16" height="6" viewBox="0 0 16 6" aria-hidden="true" className="shrink-0">
                  <line
                    x1="0"
                    y1="3"
                    x2="16"
                    y2="3"
                    stroke={l.color}
                    strokeWidth="2.2"
                    strokeDasharray={l.dashArray ?? (l.dashed ? "4 3" : undefined)}
                  />
                </svg>
                <span>{l.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Canvas */}
      {!hasAnyData || n === 0 ? (
        <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed border-line bg-surface-subtle/50 text-xs text-ink-muted">
          Bu grafik için yeterli dönem verisi bulunamadı.
        </div>
      ) : (
        <div
          ref={wrapRef}
          className="relative w-full select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <svg
            width={chartWidth}
            height={height}
            viewBox={`0 0 ${chartWidth} ${height}`}
            className="block w-full overflow-visible"
          >
            {/* Horizontal gridlines + left ticks */}
            {leftAxis.ticks.map((tick) => {
              const ty = yLeft(tick);
              const isZero = tick === 0 && zeroInLeft;
              return (
                <g key={`l-${tick}`}>
                  <line
                    x1={padLeft}
                    y1={ty}
                    x2={chartWidth - padRight}
                    y2={ty}
                    stroke={isZero ? "#CBD5E1" : "#F1F5F9"}
                    strokeWidth={isZero ? 1.2 : 1}
                  />
                  <text
                    x={padLeft - 8}
                    y={ty + 3.5}
                    textAnchor="end"
                    fontSize={10.5}
                    fill={leftTickColor}
                    className="tabular-nums"
                  >
                    {formatAxisTick(tick, leftUnit)}
                  </text>
                </g>
              );
            })}

            {/* Right ticks for combo charts */}
            {linesUseRightAxis &&
              rightAxis.ticks.map((tick) => {
                const ty = yRight(tick);
                return (
                  <text
                    key={`r-${tick}`}
                    x={chartWidth - padRight + 8}
                    y={ty + 3.5}
                    textAnchor="start"
                    fontSize={10.5}
                    fill={rightTickColor}
                    className="tabular-nums"
                  >
                    {formatAxisTick(tick, rightUnit)}
                  </text>
                );
              })}

            {/* Hover column highlight */}
            {hoverIdx !== null && (
              <rect
                x={padLeft + hoverIdx * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                fill="#F1F5F9"
                fillOpacity={0.75}
                rx={4}
              />
            )}

            {/* Reference threshold lines */}
            {(config.referenceLines ?? []).map((ref, idx) => {
              const useRight = ref.axis === "right" && linesUseRightAxis;
              const ry = useRight ? yRight(ref.value) : yLeft(ref.value);
              if (ry < padTop - 4 || ry > padTop + plotH + 4) return null;
              return (
                <g key={`ref-${idx}`}>
                  <line
                    x1={padLeft}
                    y1={ry}
                    x2={chartWidth - padRight}
                    y2={ry}
                    stroke={ref.color ?? "#94A3B8"}
                    strokeWidth={1}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={chartWidth - padRight - 4}
                    y={ry - 3.5}
                    textAnchor="end"
                    fontSize={9.5}
                    fontWeight={500}
                    fill={ref.color ?? "#64748B"}
                  >
                    {ref.label}
                  </text>
                </g>
              );
            })}

            {/* Bars */}
            {config.barMode === "stacked"
              ? periods.map((p, i) => {
                  const cx = xCenter(i);
                  const bx = cx - stackedBarW / 2;
                  let posAcc = 0;
                  let negAcc = 0;
                  return (
                    <g key={`stk-${p}`}>
                      {activeBars.map((b) => {
                        const v = b.values[i];
                        if (v === null || v === undefined || v === 0) return null;
                        if (v > 0) {
                          const yBottom = yLeft(posAcc);
                          posAcc += v;
                          const yTop = yLeft(posAcc);
                          return (
                            <rect
                              key={b.id}
                              x={bx}
                              y={yTop}
                              width={stackedBarW}
                              height={Math.max(1, yBottom - yTop)}
                              fill={b.color}
                              fillOpacity={hoverIdx === null || hoverIdx === i ? 0.92 : 0.65}
                            />
                          );
                        }
                        const yTop = yLeft(negAcc);
                        negAcc += v;
                        const yBottom = yLeft(negAcc);
                        return (
                          <rect
                            key={b.id}
                            x={bx}
                            y={yTop}
                            width={stackedBarW}
                            height={Math.max(1, yBottom - yTop)}
                            fill={b.color}
                            fillOpacity={hoverIdx === null || hoverIdx === i ? 0.92 : 0.65}
                          />
                        );
                      })}
                    </g>
                  );
                })
              : periods.map((p, i) => {
                  const cx = xCenter(i);
                  const totalW = colCount * colW + Math.max(0, colCount - 1) * barGap;
                  const startX = cx - totalW / 2;
                  return (
                    <g key={`col-${p}`}>
                      {barColumns.map((col, cIdx) => {
                        const colCx = startX + cIdx * (colW + barGap) + colW / 2;
                        const isNestedCol = col.length > 1;
                        return col.map((b, bIdx) => {
                          const v = b.values[i];
                          if (v === null || v === undefined) return null;
                          const yVal = yLeft(v);
                          const yTop = Math.min(yVal, zeroY);
                          const barH = Math.max(1.5, Math.abs(zeroY - yVal));
                          const inset =
                            bIdx === 0 ? 0 : Math.max(1.2, Math.min(4.5, colW * 0.17)) * bIdx;
                          const width = Math.max(2, colW - inset * 2);
                          const bx = colCx - width / 2;
                          const rx = isNestedCol ? (bIdx === 0 ? 2.5 : 1.5) : 2;
                          const opacity = isNestedCol
                            ? bIdx === 0
                              ? hoverIdx === null || hoverIdx === i
                                ? 0.9
                                : 0.55
                              : hoverIdx === null || hoverIdx === i
                                ? 0.96
                                : 0.65
                            : hoverIdx === null || hoverIdx === i
                              ? 0.92
                              : 0.6;
                          return (
                            <rect
                              key={b.id}
                              x={bx}
                              y={yTop}
                              width={width}
                              height={barH}
                              rx={rx}
                              fill={b.color}
                              fillOpacity={opacity}
                            />
                          );
                        });
                      })}
                    </g>
                  );
                })}

            {/* Lines */}
            {activeLines.map((l) => {
              const yFn = l.axis === "left" || !linesUseRightAxis ? yLeft : yRight;
              const segments: string[] = [];
              let currentPts: { x: number; y: number }[] = [];

              const flushSegment = () => {
                if (currentPts.length >= 2) {
                  segments.push(
                    currentPts
                      .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
                      .join(" ")
                  );
                }
                currentPts = [];
              };

              const dots: { i: number; x: number; y: number }[] = [];
              for (let i = 0; i < n; i++) {
                const v = l.values[i];
                if (v === null || v === undefined || Number.isNaN(v)) {
                  flushSegment();
                  continue;
                }
                const pt = { x: xCenter(i), y: yFn(v) };
                currentPts.push(pt);
                dots.push({ i, x: pt.x, y: pt.y });
              }
              flushSegment();

              let areaPath = "";
              if (showSingleArea && dots.length >= 2) {
                const first = dots[0];
                const last = dots[dots.length - 1];
                const baseY = zeroInLeft ? zeroY : padTop + plotH;
                areaPath =
                  `M${first.x.toFixed(1)},${baseY.toFixed(1)} ` +
                  dots.map((d) => `L${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(" ") +
                  ` L${last.x.toFixed(1)},${baseY.toFixed(1)} Z`;
              }

              return (
                <g key={l.id}>
                  {areaPath && <path d={areaPath} fill={l.color} fillOpacity={0.08} />}
                  {segments.map((d, sIdx) => (
                    <path
                      key={sIdx}
                      d={d}
                      fill="none"
                      stroke={l.color}
                      strokeWidth={2}
                      strokeDasharray={l.dashArray ?? (l.dashed ? "5 4" : undefined)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {dots.map((d) => {
                    const isActive = hoverIdx === d.i;
                    return (
                      <circle
                        key={d.i}
                        cx={d.x}
                        cy={d.y}
                        r={isActive ? 4.5 : n >= 24 ? 1.8 : 2.6}
                        fill={isActive ? l.color : "#FFFFFF"}
                        stroke={l.color}
                        strokeWidth={isActive ? 2 : 1.75}
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* X-axis labels */}
            {(() => {
              const minLabelPx = useShortLabels ? 44 : 58;
              const maxLabels = Math.max(2, Math.floor(plotW / minLabelPx));
              const showEvery = Math.max(1, Math.ceil(n / maxLabels));
              return periods.map((p, i) => {
                const isLast = i === n - 1;
                if (!isLast && (i % showEvery !== 0 || (n - 1 - i) * slotW < minLabelPx * 0.75)) {
                  return null;
                }
                return (
                  <text
                    key={`xl-${p}`}
                    x={xCenter(i)}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={hoverIdx === i ? 600 : 400}
                    fill={hoverIdx === i ? "#0F172A" : "#64748B"}
                    className="tabular-nums"
                  >
                    {useShortLabels ? formatShortPeriod(p) : p}
                  </text>
                );
              });
            })()}

            {/* Full-height invisible hit areas for hover/tap */}
            {periods.map((p, i) => (
              <rect
                key={`hit-${p}`}
                x={padLeft + i * slotW}
                y={padTop}
                width={slotW}
                height={plotH + padBottom}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(i)}
                onClick={() => setHoverIdx((cur) => (cur === i ? null : i))}
              />
            ))}
          </svg>

          {/* Floating Tooltip */}
          {hoverIdx !== null && (
            <div
              className="pointer-events-none absolute top-3 z-20 min-w-[190px] max-w-[260px] rounded-lg border border-line bg-surface/95 p-3 shadow-md backdrop-blur-sm"
              style={
                tooltipIsOnLeft
                  ? { right: Math.max(8, chartWidth - tooltipX + 12) }
                  : { left: Math.max(8, Math.min(chartWidth - 205, tooltipX + 12)) }
              }
            >
              <div className="mb-1.5 border-b border-line pb-1 text-xs font-semibold tabular-nums text-ink">
                {periods[hoverIdx]}
              </div>
              <div className="space-y-1 text-[11.5px]">
                {activeBars.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-ink-secondary">
                      <span
                        className="h-2 w-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: b.color }}
                      />
                      <span className="truncate">{b.label}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-ink">
                      {formatValueByUnit(b.values[hoverIdx], leftUnit)}
                    </span>
                  </div>
                ))}
                {activeLines.map((l) => {
                  const unit = l.unit ?? (l.axis === "left" || !linesUseRightAxis ? leftUnit : rightUnit);
                  return (
                    <div key={l.id} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-ink-secondary">
                        <svg width="16" height="6" viewBox="0 0 16 6" aria-hidden="true" className="shrink-0">
                          <line
                            x1="0"
                            y1="3"
                            x2="16"
                            y2="3"
                            stroke={l.color}
                            strokeWidth="2.2"
                            strokeDasharray={l.dashArray ?? (l.dashed ? "4 3" : undefined)}
                          />
                        </svg>
                        <span className="truncate">{l.label}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-ink">
                        {formatValueByUnit(l.values[hoverIdx], unit, l.signed)}
                      </span>
                    </div>
                  );
                })}
                {(config.extraTooltipRows ?? []).map((extra, eIdx) => {
                  const val = extra.values[hoverIdx];
                  if (val === null || val === undefined) return null;
                  return (
                    <div
                      key={eIdx}
                      className={`flex items-center justify-between gap-3 ${
                        eIdx === 0 ? "mt-1 border-t border-line pt-1" : ""
                      }`}
                    >
                      <span className="text-ink-muted">{extra.label}</span>
                      <span className="shrink-0 font-medium tabular-nums text-ink-secondary">
                        {formatValueByUnit(val, extra.unit)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
