import type {
  CompanyListResponse,
  CompanyMarket,
  CompanyOwnership,
  HealthResponse,
  LatestDisclosureItem,
  SectorCount,
  StatementsResponse,
} from "./types";

function getBaseUrl(): string {
  if (typeof window === "undefined") {
    return `${process.env.INTERNAL_API_URL || "http://api:8000"}/api/v1`;
  }
  return process.env.NEXT_PUBLIC_API_URL || "/api/v1";
}

async function fetchJson<T>(path: string, revalidate = 300): Promise<T | null> {
  try {
    const res = await fetch(`${getBaseUrl()}${path}`, {
      ...(revalidate === 0
        ? { cache: "no-store" as const }
        : { next: typeof window === "undefined" ? { revalidate } : undefined }),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getHealth(): Promise<HealthResponse | null> {
  return fetchJson<HealthResponse>("/health", 60);
}

export async function getSectors(): Promise<SectorCount[]> {
  return (await fetchJson<SectorCount[]>("/sectors", 300)) ?? [];
}

export async function getLatestDisclosures(limit = 15): Promise<LatestDisclosureItem[]> {
  return (await fetchJson<LatestDisclosureItem[]>(`/companies/latest?limit=${limit}`, 120)) ?? [];
}

export async function searchCompanies(params: {
  q?: string;
  sector?: string;
  page?: number;
  pageSize?: number;
}): Promise<CompanyListResponse> {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.sector && params.sector !== "Tümü") qs.set("sector", params.sector);
  qs.set("page", String(params.page ?? 1));
  qs.set("page_size", String(params.pageSize ?? 60));
  return (
    (await fetchJson<CompanyListResponse>(`/companies?${qs.toString()}`, 120)) ?? {
      items: [],
      total: 0,
      page: 1,
      page_size: params.pageSize ?? 60,
    }
  );
}

export async function getCompanyStatements(
  ticker: string,
  view: "all" | "annual" = "all",
  limit = 5
): Promise<StatementsResponse | null> {
  return fetchJson<StatementsResponse>(
    `/companies/${encodeURIComponent(ticker.toUpperCase())}/statements?view=${view}&limit=${limit}`,
    0
  );
}

export async function getCompanyMarket(ticker: string): Promise<CompanyMarket | null> {
  const path = `/companies/${encodeURIComponent(ticker.toUpperCase())}/market`;
  if (typeof window !== "undefined") {
    try {
      const res = await fetch(`${getBaseUrl()}${path}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      return (await res.json()) as CompanyMarket;
    } catch {
      return null;
    }
  }
  return fetchJson<CompanyMarket>(path, 60);
}

export async function getCompanyOwnership(ticker: string): Promise<CompanyOwnership | null> {
  return fetchJson<CompanyOwnership>(
    `/companies/${encodeURIComponent(ticker.toUpperCase())}/ownership`,
    3600
  );
}
