export interface HealthResponse {
  status: string;
  db: string;
  company_count: number;
  disclosure_count: number;
  last_ingested_at: string | null;
}

export interface SectorCount {
  sector: string;
  count: number;
}

export interface CompanyListItem {
  ticker: string;
  name: string;
  sector: string;
  template_type: "standard" | "bank" | "insurance" | string;
  latest_period_code: string | null;
  latest_published_at: string | null;
  kap_oid: string | null;
}

export interface CompanyListResponse {
  items: CompanyListItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface LatestDisclosureItem {
  ticker: string;
  name: string;
  sector: string;
  template_type: string;
  period_code: string;
  published_at: string;
  kap_url: string;
  tms29_applied: boolean;
  headline_label: string;
  headline_amount_tl: number | null;
  headline_yoy_pct: number | null;
  net_income_tl: number | null;
  net_income_yoy_pct: number | null;
}

export interface PeriodMeta {
  period_code: string;
  period_year: number;
  period_month: number;
  kap_disclosure_id: string;
  kap_url: string;
  published_at: string;
  tms29_applied: boolean;
}

export interface CompanyDetail {
  ticker: string;
  name: string;
  sector: string;
  template_type: string;
  kap_oid: string | null;
  kap_profile_url: string | null;
  periods: PeriodMeta[];
}

export interface CellValue {
  amount_tl: number;
  vertical_pct: number | null;
  yoy_pct: number | null;
}

export interface SparklinePoint {
  period_code: string;
  amount_tl: number;
}

export interface StatementRow {
  line_code: string;
  label_tr: string;
  display_order: number;
  is_subtotal: boolean;
  is_negative: boolean;
  bar_base_code: string | null;
  values: Record<string, CellValue | null>;
  sparkline: SparklinePoint[];
}

export interface RatioRow {
  ratio_code: string;
  label_tr: string;
  category: string;
  unit: "pct" | "ratio" | "tl" | string;
  values: Record<string, number | null>;
  sparkline: SparklinePoint[];
}

export interface StatementsResponse {
  company: CompanyDetail;
  view: "all" | "annual" | string;
  periods: PeriodMeta[];
  statements: Record<string, StatementRow[]>;
  ratios: RatioRow[];
}

export interface CompanyMarket {
  ticker: string;
  price_tl: number | null;
  price_usd: number | null;
  prev_close_tl: number | null;
  daily_change_pct: number | null;
  market_cap_tl: number | null;
  market_cap_usd: number | null;
  free_float_pct: number | null;
  usd_try_rate: number | null;
  updated_at: string | null;
}

export interface ShareholderItem {
  name: string;
  share_pct: number;
  is_other: boolean;
}

export interface CompanyOwnership {
  ticker: string;
  free_float_pct: number | null;
  market_cap_tl: number | null;
  shareholders: ShareholderItem[];
}
