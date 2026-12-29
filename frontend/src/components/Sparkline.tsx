"use client";

import type { SparklinePoint } from "@/lib/types";

interface SparklineProps {
  points: SparklinePoint[];
  isNegative?: boolean;
  width?: number;
  height?: number;
}

export function Sparkline({
  points,
  isNegative = false,
  width = 88,
  height = 24,
}: SparklineProps) {
  if (!points || points.length < 2) {
    return <span className="text-xs text-ink-subtle">—</span>;
  }

  const values = points.map((p) => (isNegative ? Math.abs(p.amount_tl) : p.amount_tl));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const padX = 3;
  const padY = 4;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = values.map((v, idx) => {
    const x = padX + (idx / (values.length - 1)) * innerW;
    const y = padY + innerH - ((v - min) / span) * innerH;
    return { x, y, v, period: points[idx].period_code };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const last = coords[coords.length - 1];
  const strokeColor = isNegative ? "#D55E00" : last.v < 0 ? "#D55E00" : "#334155";
  const hasZeroLine = !isNegative && min < 0 && max > 0;
  const zeroY = hasZeroLine ? padY + innerH - ((0 - min) / span) * innerH : null;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="inline-block overflow-visible"
      aria-label={`Trend: ${points[0].period_code} – ${points[points.length - 1].period_code}`}
    >
      {zeroY !== null && (
        <line
          x1={padX}
          y1={zeroY}
          x2={width - padX}
          y2={zeroY}
          stroke="#CBD5E1"
          strokeWidth={1}
          strokeDasharray="2 2"
        />
      )}
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      <circle cx={last.x} cy={last.y} r={2.2} fill={strokeColor} />
    </svg>
  );
}
