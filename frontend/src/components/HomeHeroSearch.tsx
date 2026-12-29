"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { searchCompanies } from "@/lib/api";
import type { CompanyListItem } from "@/lib/types";
import { CompanyLogo } from "./CompanyLogo";

export interface QuickTicker {
  ticker: string;
  name: string;
}

interface HomeHeroSearchProps {
  quickTickers: QuickTicker[];
}

export function HomeHeroSearch({ quickTickers }: HomeHeroSearchProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CompanyListItem[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        const el = inputRef.current;
        if (el && el.getBoundingClientRect().bottom > 64) {
          e.preventDefault();
          el.focus();
          setOpen(true);
        }
      } else if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const data = await searchCompanies({ q: trimmed, pageSize: 8 });
      if (cancelled) return;
      setResults(data.items);
      setActiveIdx(0);
      setLoading(false);
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const navigate = (ticker: string) => {
    setOpen(false);
    setQuery("");
    router.push(`/hisse/${ticker}`);
  };

  const handleSubmit = async () => {
    if (results.length > 0) {
      navigate((results[activeIdx] ?? results[0]).ticker);
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }
    setLoading(true);
    setOpen(true);
    const data = await searchCompanies({ q: trimmed, pageSize: 1 });
    setLoading(false);
    if (data.items.length > 0) {
      navigate(data.items[0].ticker);
    } else {
      setResults([]);
    }
  };

  return (
    <div className="w-full max-w-2xl">
      <div ref={containerRef} className="relative">
        <div className="flex items-center gap-2.5 rounded-xl border-2 border-sky-200/90 bg-white py-2 pl-4 pr-2 shadow-md shadow-sky-900/5 transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15 sm:py-2.5">
          <svg
            className="h-5 w-5 shrink-0 text-brand"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            id="hero-company-search"
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                if (!results.length) return;
                e.preventDefault();
                setActiveIdx((i) => Math.min(i + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                if (!results.length) return;
                e.preventDefault();
                setActiveIdx((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Hisse kodu veya şirket adı ara... (örn. THYAO, ASELS, Garanti)"
            className="w-full bg-transparent py-1.5 text-[15px] text-ink placeholder:text-ink-subtle focus:outline-none sm:text-base"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults([]);
                inputRef.current?.focus();
              }}
              aria-label="Aramayı temizle"
              className="rounded-md p-1 text-ink-subtle transition hover:bg-surface-hover hover:text-ink"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
          <kbd className="hidden rounded-md border border-line bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-muted sm:inline-block">
            ⌘K
          </kbd>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            className="shrink-0 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/40"
          >
            Ara
          </button>
        </div>

        {open && query.trim().length > 0 && (
          <div className="absolute left-0 right-0 z-20 mt-2 overflow-hidden rounded-xl border border-sky-100 bg-white shadow-xl shadow-slate-900/10">
            {loading && results.length === 0 ? (
              <div className="px-4 py-3 text-sm text-ink-muted">Aranıyor...</div>
            ) : !loading && results.length === 0 ? (
              <div className="px-4 py-3 text-sm text-ink-muted">Eşleşen şirket bulunamadı.</div>
            ) : (
              <ul className="divide-y divide-line">
                {results.map((item, idx) => (
                  <li key={item.ticker}>
                    <button
                      type="button"
                      onClick={() => navigate(item.ticker)}
                      onMouseEnter={() => setActiveIdx(idx)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition ${
                        idx === activeIdx ? "bg-brand-soft/70" : "bg-white"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CompanyLogo
                          ticker={item.ticker}
                          name={item.name}
                          size="xs"
                        />
                        <span className="shrink-0 rounded-md bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">
                          {item.ticker}
                        </span>
                        <span className="truncate text-sm text-ink">{item.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="hidden text-xs text-ink-muted sm:inline">
                          {item.sector}
                        </span>
                        {item.latest_period_code && (
                          <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-ink-secondary">
                            {item.latest_period_code}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {quickTickers.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 font-medium text-ink-muted">Hızlı erişim:</span>
          {quickTickers.slice(0, 6).map((t) => (
            <Link
              key={t.ticker}
              href={`/hisse/${t.ticker}`}
              title={t.name}
              className="rounded-full border border-sky-200/80 bg-white/90 px-3 py-1 font-semibold text-ink-secondary shadow-sm transition hover:border-brand hover:bg-brand-soft hover:text-brand"
            >
              {t.ticker}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
