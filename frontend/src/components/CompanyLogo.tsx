"use client";

import { useEffect, useRef, useState } from "react";

interface CompanyLogoProps {
  ticker: string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP: Record<NonNullable<CompanyLogoProps["size"]>, string> = {
  xs: "h-5 w-5 text-[9px] rounded",
  sm: "h-6 w-6 text-[10px] rounded-md",
  md: "h-8 w-8 text-xs rounded-lg",
  lg: "h-10 w-10 text-sm rounded-lg",
};

const MONOGRAM_STYLES = [
  "bg-sky-50 text-[#0072B2] border-sky-200/70",
  "bg-emerald-50 text-[#007B5A] border-emerald-200/70",
  "bg-amber-50 text-[#B45309] border-amber-200/70",
  "bg-fuchsia-50 text-[#AA3377] border-fuchsia-200/70",
  "bg-slate-100 text-slate-700 border-slate-200",
  "bg-orange-50 text-[#D55E00] border-orange-200/70",
];

function getMonogramStyle(ticker: string): string {
  let hash = 0;
  for (let i = 0; i < ticker.length; i += 1) {
    hash = (hash * 31 + ticker.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_STYLES[hash % MONOGRAM_STYLES.length];
}

export function CompanyLogo({
  ticker,
  name,
  size = "sm",
  className = "",
}: CompanyLogoProps) {
  const code = ticker.toUpperCase().trim();
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
  const src = `${baseUrl}/companies/${encodeURIComponent(code)}/logo`;

  const imgRef = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [code]);

  const sizeCls = SIZE_MAP[size];
  const fallbackCls = getMonogramStyle(code);
  const monogram = code.slice(0, 2);

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border font-bold uppercase select-none ${sizeCls} ${
        loaded && !failed ? "border-line bg-white p-0.5" : fallbackCls
      } ${className}`}
      aria-hidden="true"
    >
      <span className="leading-none">{monogram}</span>
      {!failed && (
        <img
          ref={imgRef}
          src={src}
          alt={name ? `${name} logosu` : `${code} logosu`}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full bg-white object-contain p-[2px]"
        />
      )}
    </span>
  );
}
