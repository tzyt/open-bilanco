"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { searchCompanies } from "@/lib/api";
import type { CompanyListItem } from "@/lib/types";
import { CompanyLogo } from "./CompanyLogo";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CompanyListItem[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  const isHome = pathname === "/";
  const showSearch = !isHome || scrolled;

  useEffect(() => {
    if (!isHome) {
      setScrolled(false);
      return;
    }
    const onScroll = () => {
      setScrolled(window.scrollY > 240);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isHome]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (!showSearch) return;
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSearch]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const data = await searchCompanies({ q: trimmed, pageSize: 8 });
      setResults(data.items);
      setActiveIdx(0);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  const navigate = (ticker: string) => {
    setOpen(false);
    setQuery("");
    router.push(`/hisse/${ticker}`);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#0072B2] via-[#56B4E9] to-[#009E73]" />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 text-[15px] font-semibold tracking-tight text-ink"
        >
          <svg
            className="h-7 w-7 shrink-0 rounded-md shadow-sm"
            viewBox="0 0 64 64"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ab-header-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0072B2" />
                <stop offset="100%" stopColor="#009E73" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="14" fill="url(#ab-header-grad)" />
            <text
              x="32"
              y="25"
              textAnchor="middle"
              dominantBaseline="central"
              fill="#FFFFFF"
              fontSize="27"
              fontWeight="700"
              letterSpacing="-0.8"
            >
              AB
            </text>
            <line
              x1="13"
              y1="52"
              x2="51"
              y2="43"
              stroke="#FFFFFF"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeOpacity="0.95"
            />
          </svg>
          <span>AÇIK BİLANÇO</span>
        </Link>

        {!showSearch ? (
          <nav className="hidden items-center gap-2 sm:flex">
            <a
              href="#son-bilancolar"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-secondary transition hover:bg-brand-soft hover:text-brand"
            >
              Son Bilançolar
            </a>
            <a
              href="#tum-sirketler"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-secondary transition hover:bg-brand-soft hover:text-brand"
            >
              Tüm Şirketler
            </a>
          </nav>
        ) : (
          <div ref={containerRef} className="relative w-full max-w-md lg:max-w-lg">
            <div className="flex items-center rounded-lg border border-line-strong/80 bg-surface-subtle px-3.5 py-2 transition focus-within:border-brand focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand/15">
              <svg
                className="mr-2.5 h-4 w-4 shrink-0 text-brand"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpen(true);
                }}
                onKeyDown={(e) => {
                  if (!results.length) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveIdx((i) => Math.min(i + 1, results.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIdx((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    navigate(results[activeIdx].ticker);
                  }
                }}
                placeholder="Hisse ara... (THYAO, Garanti)"
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-subtle focus:outline-none sm:text-[15px]"
              />
              <kbd className="hidden rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-muted sm:inline-block">
                ⌘K
              </kbd>
            </div>

            {open && query.trim().length > 0 && (
              <div className="absolute right-0 mt-1.5 w-full overflow-hidden rounded-lg border border-line bg-surface shadow-lg">
                {results.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-ink-muted">
                    Eşleşen şirket bulunamadı.
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {results.map((item, idx) => (
                      <li key={item.ticker}>
                        <button
                          type="button"
                          onClick={() => navigate(item.ticker)}
                          onMouseEnter={() => setActiveIdx(idx)}
                          className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition ${
                            idx === activeIdx ? "bg-brand-soft/70" : "bg-surface"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <CompanyLogo
                              ticker={item.ticker}
                              name={item.name}
                              size="xs"
                            />
                            <span className="shrink-0 rounded bg-brand-soft px-1.5 py-0.5 text-xs font-semibold text-brand">
                              {item.ticker}
                            </span>
                            <span className="truncate text-xs text-ink-muted">{item.name}</span>
                          </div>
                          <span className="shrink-0 text-[11px] text-ink-subtle">
                            {item.latest_period_code ?? item.sector}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
