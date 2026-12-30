import type { PeriodMeta, StatementsResponse } from "@/lib/types";
import type { FinancialChartConfig } from "./FinancialChart";

export interface RatioMeta {
  shortLabel?: string;
  formula: string;
  higherIsBetter: boolean;
}

export const RATIO_META: Record<string, RatioMeta> = {
  // Standard
  gross_margin: {
    shortLabel: "Brüt Kâr Marjı",
    formula: "Brüt Kâr / Satışlar",
    higherIsBetter: true,
  },
  cost_to_revenue: {
    shortLabel: "Maliyet / Satış",
    formula: "Satışların Maliyeti / Satışlar",
    higherIsBetter: false,
  },
  ebitda_margin: {
    shortLabel: "FAVÖK Marjı",
    formula: "FAVÖK / Satışlar",
    higherIsBetter: true,
  },
  operating_margin: {
    shortLabel: "Faaliyet Marjı",
    formula: "Esas Faaliyet Kârı / Satışlar",
    higherIsBetter: true,
  },
  net_margin: {
    shortLabel: "Net Kâr Marjı",
    formula: "Net Kâr / Ana Gelir",
    higherIsBetter: true,
  },
  roe: {
    shortLabel: "ROE",
    formula: "Yıllıklandırılmış Net Kâr / Özkaynak",
    higherIsBetter: true,
  },
  roa: {
    shortLabel: "ROA",
    formula: "Yıllıklandırılmış Net Kâr / Toplam Varlıklar",
    higherIsBetter: true,
  },
  current_ratio: {
    shortLabel: "Cari Oran",
    formula: "Dönen Varlıklar / Kısa Vadeli Yükümlülük",
    higherIsBetter: true,
  },
  quick_ratio: {
    shortLabel: "Asit-Test",
    formula: "(Dönen Varlıklar − Stoklar) / K.V. Yükümlülük",
    higherIsBetter: true,
  },
  cash_ratio: {
    shortLabel: "Nakit Oran",
    formula: "Nakit ve Benzerleri / K.V. Yükümlülük",
    higherIsBetter: true,
  },
  net_debt: {
    shortLabel: "Net Borç",
    formula: "Toplam Finansal Borç − Nakit ve Benzerleri",
    higherIsBetter: false,
  },
  net_debt_to_ebitda: {
    shortLabel: "Net Borç / FAVÖK",
    formula: "Net Borç / Yıllıklandırılmış FAVÖK",
    higherIsBetter: false,
  },
  net_debt_to_equity: {
    shortLabel: "Net Borç / Özkaynak",
    formula: "Net Borç / Özkaynaklar",
    higherIsBetter: false,
  },
  leverage_ratio: {
    shortLabel: "Finansal Kaldıraç",
    formula: "Toplam Yükümlülük / Toplam Varlıklar",
    higherIsBetter: false,
  },
  equity_ratio: {
    shortLabel: "Özkaynak Oranı",
    formula: "Özkaynaklar / Toplam Varlıklar",
    higherIsBetter: true,
  },
  fcf_margin: {
    shortLabel: "FCF Marjı",
    formula: "Serbest Nakit Akışı / Satışlar",
    higherIsBetter: true,
  },
  cash_conversion: {
    shortLabel: "Nakit Dönüşümü",
    formula: "İşletme Nakit Akışı / Net Kâr",
    higherIsBetter: true,
  },
  asset_turnover: {
    shortLabel: "Aktif Devir Hızı",
    formula: "Yıllıklandırılmış Satışlar / Toplam Varlıklar",
    higherIsBetter: true,
  },
  // Bank
  loans_to_deposits: {
    shortLabel: "Kredi / Mevduat",
    formula: "Krediler / Mevduatlar",
    higherIsBetter: false,
  },
  net_interest_share: {
    shortLabel: "Net Faiz Payı",
    formula: "Net Faiz Geliri / Faiz Gelirleri",
    higherIsBetter: true,
  },
  // Insurance
  technical_margin: {
    shortLabel: "Teknik Marj",
    formula: "Teknik Bölüm Dengesi / Kazanılmış Primler",
    higherIsBetter: true,
  },
  claims_ratio: {
    shortLabel: "Hasar / Prim",
    formula: "Teknik Giderler / Kazanılmış Primler",
    higherIsBetter: false,
  },
};

export function findComparablePeriodCode(
  periods: PeriodMeta[],
  index: number
): string | null {
  const current = periods[index];
  if (!current) return null;
  const sameMonthPriorYear = periods.find(
    (p) =>
      p.period_year === current.period_year - 1 &&
      p.period_month === current.period_month
  );
  if (sameMonthPriorYear) return sameMonthPriorYear.period_code;
  return periods[index + 1]?.period_code ?? null;
}

function getLineValues(
  data: StatementsResponse,
  stmtType: string,
  lineCode: string,
  chronoPeriods: PeriodMeta[],
  options?: { abs?: boolean }
): (number | null)[] {
  const rows = data.statements[stmtType];
  const row = rows?.find((r) => r.line_code === lineCode);
  if (!row) return chronoPeriods.map(() => null);
  return chronoPeriods.map((p) => {
    const val = row.values[p.period_code]?.amount_tl;
    if (val === null || val === undefined) return null;
    return options?.abs ? Math.abs(val) : val;
  });
}

function getLineYoyValues(
  data: StatementsResponse,
  stmtType: string,
  lineCode: string,
  chronoPeriods: PeriodMeta[]
): (number | null)[] {
  const rows = data.statements[stmtType];
  const row = rows?.find((r) => r.line_code === lineCode);
  if (!row) return chronoPeriods.map(() => null);
  return chronoPeriods.map((p) => {
    const val = row.values[p.period_code]?.yoy_pct;
    return val === null || val === undefined ? null : val;
  });
}

function getRatioValues(
  data: StatementsResponse,
  ratioCode: string,
  chronoPeriods: PeriodMeta[]
): (number | null)[] {
  const row = data.ratios.find((r) => r.ratio_code === ratioCode);
  if (!row) return chronoPeriods.map(() => null);
  return chronoPeriods.map((p) => {
    const val = row.values[p.period_code];
    return val === null || val === undefined ? null : val;
  });
}

function hasAnyValue(arr: (number | null)[]): boolean {
  return arr.some((v) => v !== null && v !== undefined);
}

function hasNonZeroValue(arr: (number | null)[]): boolean {
  return arr.some((v) => v !== null && v !== undefined && v !== 0);
}

function hasAnyChartData(chart: FinancialChartConfig): boolean {
  for (const b of chart.bars ?? []) {
    if (hasAnyValue(b.values)) return true;
  }
  for (const l of chart.lines ?? []) {
    if (hasAnyValue(l.values)) return true;
  }
  return false;
}

export interface DashboardSectionMeta {
  id: string;
  title: string;
  shortTitle: string;
  question: string;
  guidance: string;
  defaultOpen?: boolean;
}

export interface DashboardConfig {
  periods: string[];
  sections: DashboardSectionMeta[];
  kpiCodes: string[];
  charts: FinancialChartConfig[];
}

// Okabe-Ito & Paul Tol colorblind-safe palette (deuteranopia, protanopia, tritanopia safe)
const CB = {
  ink: "#0F172A",
  blue: "#0072B2",
  sky: "#56B4E9",
  teal: "#009E73",
  vermilion: "#D55E00",
  amber: "#E69F00",
  purple: "#AA3377",
  slate: "#64748B",
  slateLight: "#94A3B8",
} as const;

export function buildDashboardConfig(data: StatementsResponse): DashboardConfig {
  const chronoPeriods = [...data.periods].reverse();
  const periodLabels = chronoPeriods.map((p) => p.period_code);
  const tpl = data.company.template_type;

  if (tpl === "bank") {
    const ii = getLineValues(data, "income", "interest_income", chronoPeriods);
    const ie = getLineValues(data, "income", "interest_expense", chronoPeriods, { abs: true });
    const nii = getLineValues(data, "income", "net_interest_income", chronoPeriods);
    const fee = getLineValues(data, "income", "net_fee_income", chronoPeriods);
    const ni = getLineValues(data, "income", "net_income", chronoPeriods);
    const loans = getLineValues(data, "balance", "loans", chronoPeriods);
    const deposits = getLineValues(data, "balance", "deposits", chronoPeriods, { abs: true });
    const borrowings = getLineValues(data, "balance", "borrowings", chronoPeriods, { abs: true });
    const equity = getLineValues(data, "balance", "equity", chronoPeriods);

    const netInterestShare = getRatioValues(data, "net_interest_share", chronoPeriods);
    const netMargin = getRatioValues(data, "net_margin", chronoPeriods);
    const loansToDeposits = getRatioValues(data, "loans_to_deposits", chronoPeriods);
    const leverage = getRatioValues(data, "leverage_ratio", chronoPeriods);
    const roe = getRatioValues(data, "roe", chronoPeriods);
    const roa = getRatioValues(data, "roa", chronoPeriods);

    const sections: DashboardSectionMeta[] = [
      {
        id: "bank-profitability",
        title: "Gelir & Kârlılık",
        shortTitle: "Gelir & Kârlılık",
        question: "Banka faiz makasından ve komisyonlardan güçlü kâr üretebiliyor mu?",
        guidance:
          "Net faiz payının seyrine, ücret/komisyon gelirlerinin kâra katkısına ve ROE/ROA'nın enflasyon karşısındaki gücüne bakın.",
        defaultOpen: true,
      },
      {
        id: "bank-balance",
        title: "Bilanço & Kredi Yapısı",
        shortTitle: "Bilanço & Kredi",
        question: "Mevduatlar krediye nasıl dönüşüyor, kaynak yapısı ne kadar dengeli?",
        guidance:
          "Kredi/mevduat oranının %100 civarındaki dengesine, özkaynak tabanına ve finansal kaldıraç seyrine bakın.",
      },
    ];

    const charts: FinancialChartConfig[] = [
      {
        id: "bank-interest",
        category: "bank-profitability",
        title: "Faiz Gelirleri vs. Faiz Giderleri & Net Faiz Payı",
        subtitle: "Faiz geliri sütunu içinde faiz gideri payı ve net faiz marjı (Milyon TL / %)",
        formulaHint: "Net Faiz Payı = Net Faiz Geliri / Faiz Gelirleri",
        spanFull: true,
        barMode: "nested",
        leftUnit: "tl",
        rightUnit: "pct",
        bars: [
          { id: "ii", label: "Faiz Gelirleri", color: CB.ink, values: ii },
          { id: "ie", label: "Faiz Giderleri", color: CB.vermilion, values: ie },
        ],
        lines: [
          { id: "nis", label: "Net Faiz Payı", color: CB.teal, values: netInterestShare, unit: "pct" },
        ],
        extraTooltipRows: [{ label: "Net Faiz Geliri", values: nii, unit: "tl" }],
      },
      {
        id: "bank-income-mix",
        category: "bank-profitability",
        title: "Gelir Bileşenleri",
        subtitle: "Net faiz, ücret/komisyon ve dönem net kârı karşılaştırması",
        barMode: "grouped",
        leftUnit: "tl",
        rightUnit: "pct",
        bars: [
          { id: "nii", label: "Net Faiz", color: CB.slate, values: nii },
          { id: "fee", label: "Ücret ve Komisyon", color: CB.blue, values: fee },
          { id: "ni", label: "Net Dönem Kârı", color: CB.teal, values: ni },
        ],
        lines: [
          { id: "nm", label: "Net Kâr / Faiz Geliri", color: CB.ink, values: netMargin, dashed: true, unit: "pct" },
        ],
      },
      {
        id: "bank-roe-roa",
        category: "bank-profitability",
        title: "Sermaye & Aktif Kârlılığı (ROE & ROA)",
        subtitle: "Yıllıklandırılmış özkaynak ve aktif getirisi (%)",
        formulaHint: "Ara dönemler (3/6/9 ay) yıllığa dönüştürülerek hesaplanır.",
        leftUnit: "pct",
        lines: [
          { id: "roe", label: "ROE", color: CB.ink, values: roe, unit: "pct" },
          { id: "roa", label: "ROA", color: CB.blue, values: roa, unit: "pct", dashArray: "6 3" },
        ],
        referenceLines: [{ value: 0, label: "0%", color: "#CBD5E1", axis: "left" }],
      },
      {
        id: "bank-loans-deposits",
        category: "bank-balance",
        title: "Krediler vs. Mevduatlar & Kredi/Mevduat Oranı",
        subtitle: "Mevduatın krediye dönüşme oranı (Milyon TL / %)",
        formulaHint: "Kredi / Mevduat = Krediler / Mevduatlar × 100",
        barMode: "grouped",
        leftUnit: "tl",
        rightUnit: "pct",
        bars: [
          { id: "loans", label: "Krediler", color: CB.blue, values: loans },
          { id: "deposits", label: "Mevduatlar", color: CB.teal, values: deposits },
        ],
        lines: [
          { id: "ltd", label: "Kredi / Mevduat", color: CB.ink, values: loansToDeposits, unit: "pct" },
        ],
        referenceLines: [{ value: 100, label: "%100", color: CB.slateLight, axis: "right" }],
      },
      {
        id: "bank-funding",
        category: "bank-balance",
        title: "Bilanço Kaynak Yapısı & Kaldıraç",
        subtitle: "Özkaynak, mevduat ve alınan kredilerin dağılımı",
        barMode: "stacked",
        leftUnit: "tl",
        rightUnit: "pct",
        bars: [
          { id: "eq", label: "Özkaynaklar", color: CB.teal, values: equity },
          { id: "dep", label: "Mevduatlar", color: CB.blue, values: deposits },
          { id: "bor", label: "Alınan Krediler", color: CB.vermilion, values: borrowings },
        ],
        lines: [
          { id: "lev", label: "Finansal Kaldıraç", color: CB.ink, values: leverage, unit: "pct" },
        ],
      },
    ];

    const visibleCharts = charts.filter(hasAnyChartData);
    const presentSections = new Set(visibleCharts.map((c) => c.category));

    return {
      periods: periodLabels,
      sections: sections.filter((s) => presentSections.has(s.id)),
      kpiCodes: ["net_interest_share", "net_margin", "loans_to_deposits"],
      charts: visibleCharts,
    };
  }

  if (tpl === "insurance") {
    const ep = getLineValues(data, "income", "earned_premiums", chronoPeriods);
    const te = getLineValues(data, "income", "technical_expenses", chronoPeriods, { abs: true });
    const tb = getLineValues(data, "income", "technical_balance", chronoPeriods);
    const inv = getLineValues(data, "income", "investment_income", chronoPeriods);
    const ni = getLineValues(data, "income", "net_income", chronoPeriods);
    const cashInv = getLineValues(data, "balance", "cash_and_investments", chronoPeriods);
    const techProv = getLineValues(data, "balance", "technical_provisions", chronoPeriods, { abs: true });
    const equity = getLineValues(data, "balance", "equity", chronoPeriods);

    const techMargin = getRatioValues(data, "technical_margin", chronoPeriods);
    const claimsRatio = getRatioValues(data, "claims_ratio", chronoPeriods);
    const netMargin = getRatioValues(data, "net_margin", chronoPeriods);
    const equityRatio = getRatioValues(data, "equity_ratio", chronoPeriods);
    const roe = getRatioValues(data, "roe", chronoPeriods);
    const roa = getRatioValues(data, "roa", chronoPeriods);

    const sections: DashboardSectionMeta[] = [
      {
        id: "ins-profitability",
        title: "Prim & Kârlılık",
        shortTitle: "Prim & Kârlılık",
        question: "Sigorta teknik faaliyetinden kâr yazıyor mu, yatırım gelirleri ne kadar destekliyor?",
        guidance:
          "Teknik marjın pozitif ve istikrarlı kalmasına, net kârın teknik denge ve yatırım gelirleriyle desteklenmesine bakın.",
        defaultOpen: true,
      },
      {
        id: "ins-balance",
        title: "Bilanço & Karşılık Yapısı",
        shortTitle: "Bilanço Yapısı",
        question: "Yatırım portföyü ayrılan teknik karşılıkları rahatça karşılıyor mu?",
        guidance:
          "Nakit ve finansal varlıkların teknik karşılıkları karşılama gücüne ve özkaynak/aktif oranının sağlamlığına bakın.",
      },
    ];

    const charts: FinancialChartConfig[] = [
      {
        id: "ins-premiums",
        category: "ins-profitability",
        title: "Kazanılmış Primler vs. Teknik Giderler & Teknik Marj",
        subtitle: "Kazanılmış prim sütunu içinde teknik gider payı ve teknik marj (Milyon TL / %)",
        formulaHint: "Teknik Marj = Teknik Bölüm Dengesi / Kazanılmış Primler",
        spanFull: true,
        barMode: "nested",
        leftUnit: "tl",
        rightUnit: "pct",
        bars: [
          { id: "ep", label: "Kazanılmış Primler", color: CB.ink, values: ep },
          { id: "te", label: "Teknik Giderler", color: CB.vermilion, values: te },
        ],
        lines: [
          { id: "tm", label: "Teknik Marj", color: CB.teal, values: techMargin, unit: "pct" },
        ],
        extraTooltipRows: [
          { label: "Teknik Denge", values: tb, unit: "tl" },
          { label: "Gider / Prim Oranı", values: claimsRatio, unit: "pct" },
        ],
      },
      {
        id: "ins-profit-sources",
        category: "ins-profitability",
        title: "Kârlılık Kaynakları",
        subtitle: "Teknik bölüm dengesi, yatırım gelirleri ve net dönem kârı",
        barMode: "grouped",
        leftUnit: "tl",
        rightUnit: "pct",
        bars: [
          { id: "tb", label: "Teknik Denge", color: CB.slate, values: tb },
          { id: "inv", label: "Yatırım Gelirleri", color: CB.blue, values: inv },
          { id: "ni", label: "Net Dönem Kârı", color: CB.teal, values: ni },
        ],
        lines: [
          { id: "nm", label: "Net Kâr / Prim", color: CB.ink, values: netMargin, dashed: true, unit: "pct" },
        ],
      },
      {
        id: "ins-roe-roa",
        category: "ins-profitability",
        title: "Sermaye & Aktif Kârlılığı (ROE & ROA)",
        subtitle: "Yıllıklandırılmış özkaynak ve aktif getirisi (%)",
        formulaHint: "Ara dönemler (3/6/9 ay) yıllığa dönüştürülerek hesaplanır.",
        leftUnit: "pct",
        lines: [
          { id: "roe", label: "ROE", color: CB.ink, values: roe, unit: "pct" },
          { id: "roa", label: "ROA", color: CB.blue, values: roa, unit: "pct", dashArray: "6 3" },
        ],
        referenceLines: [{ value: 0, label: "0%", color: "#CBD5E1", axis: "left" }],
      },
      {
        id: "ins-assets-provisions",
        category: "ins-balance",
        title: "Nakit & Finansal Varlıklar vs. Teknik Karşılıklar",
        subtitle: "Portföy büyüklüğünün ayrılan karşılıkları karşılama gücü",
        barMode: "grouped",
        leftUnit: "tl",
        bars: [
          { id: "ci", label: "Nakit & Finansal Varlık", color: CB.blue, values: cashInv },
          { id: "tp", label: "Teknik Karşılıklar", color: CB.vermilion, values: techProv },
        ],
      },
      {
        id: "ins-equity-structure",
        category: "ins-balance",
        title: "Özkaynak & Karşılık Yapısı",
        subtitle: "Kaynak dağılımı ve özkaynak / aktif oranı",
        barMode: "stacked",
        leftUnit: "tl",
        rightUnit: "pct",
        bars: [
          { id: "eq", label: "Özkaynaklar", color: CB.teal, values: equity },
          { id: "tp", label: "Teknik Karşılıklar", color: CB.vermilion, values: techProv },
        ],
        lines: [
          { id: "eqr", label: "Özkaynak / Aktif", color: CB.ink, values: equityRatio, unit: "pct" },
        ],
      },
    ];

    const visibleCharts = charts.filter(hasAnyChartData);
    const presentSections = new Set(visibleCharts.map((c) => c.category));

    return {
      periods: periodLabels,
      sections: sections.filter((s) => presentSections.has(s.id)),
      kpiCodes: ["technical_margin", "claims_ratio", "net_margin"],
      charts: visibleCharts,
    };
  }

  // Standard template (sanayi, ticaret, hizmet, holding, GYO)
  const rev = getLineValues(data, "income", "revenue", chronoPeriods);
  const cos = getLineValues(data, "income", "cost_of_sales", chronoPeriods, { abs: true });
  const grossProfit = getLineValues(data, "income", "gross_profit", chronoPeriods);
  const op = getLineValues(data, "income", "operating_profit", chronoPeriods);
  const opYoy = getLineYoyValues(data, "income", "operating_profit", chronoPeriods);
  const ebitda = getLineValues(data, "income", "ebitda", chronoPeriods);
  const ebitdaYoy = getLineYoyValues(data, "income", "ebitda", chronoPeriods);
  const netFinInc = getLineValues(data, "income", "net_financial_income", chronoPeriods);
  const finInc = getLineValues(data, "income", "financial_income", chronoPeriods);
  const finExp = getLineValues(data, "income", "financial_expense", chronoPeriods);
  const invInc = getLineValues(data, "income", "investment_income", chronoPeriods);
  const invExp = getLineValues(data, "income", "investment_expense", chronoPeriods);
  const eqMethodInc = getLineValues(data, "income", "equity_method_income", chronoPeriods);
  const netInvInc = getLineValues(data, "income", "net_investment_income", chronoPeriods);
  const hasInvData =
    hasNonZeroValue(netInvInc) ||
    hasNonZeroValue(invInc) ||
    hasNonZeroValue(invExp) ||
    hasNonZeroValue(eqMethodInc);
  const tax = getLineValues(data, "income", "tax_expense", chronoPeriods);
  const ni = getLineValues(data, "income", "net_income", chronoPeriods);

  const cash = getLineValues(data, "balance", "cash_and_equivalents", chronoPeriods);
  const stFinInv = getLineValues(data, "balance", "short_term_financial_investments", chronoPeriods);
  const tradeRec = getLineValues(data, "balance", "trade_receivables", chronoPeriods);
  const inventories = getLineValues(data, "balance", "inventories", chronoPeriods);
  const otherCa = getLineValues(data, "balance", "other_current_assets", chronoPeriods);
  const tangible = getLineValues(data, "balance", "tangible_assets", chronoPeriods);
  const rou = getLineValues(data, "balance", "right_of_use_assets", chronoPeriods);
  const ltFinInv = getLineValues(data, "balance", "long_term_financial_investments", chronoPeriods);
  const intangible = getLineValues(data, "balance", "intangible_assets", chronoPeriods);
  const otherNca = getLineValues(data, "balance", "other_non_current_assets", chronoPeriods);
  const stDebt = getLineValues(data, "balance", "short_term_debt", chronoPeriods, { abs: true });
  const tradePayables = getLineValues(data, "balance", "trade_payables", chronoPeriods, { abs: true });
  const netTradeWorkingCapital = chronoPeriods.map((_, i) => {
    const tr = tradeRec[i];
    const inv = inventories[i];
    const tp = tradePayables[i];
    if (tr === null && inv === null && tp === null) return null;
    return (tr ?? 0) + (inv ?? 0) - (tp ?? 0);
  });
  const tradeBalance = chronoPeriods.map((_, i) => {
    const tr = tradeRec[i];
    const tp = tradePayables[i];
    if (tr === null && tp === null) return null;
    return (tr ?? 0) - (tp ?? 0);
  });
  const tradeRecToPayables = chronoPeriods.map((_, i) => {
    const tr = tradeRec[i];
    const tp = tradePayables[i];
    if (tr === null || tp === null || tp === 0) return null;
    return Number((tr / tp).toFixed(2));
  });
  const stDeferredInc = getLineValues(data, "balance", "short_term_deferred_income", chronoPeriods, { abs: true });
  const stProvisions = getLineValues(data, "balance", "short_term_provisions", chronoPeriods, { abs: true });
  const otherCurrentLiab = getLineValues(data, "balance", "other_current_liabilities", chronoPeriods, { abs: true });
  const ltDebt = getLineValues(data, "balance", "long_term_debt", chronoPeriods, { abs: true });
  const ltProvisions = getLineValues(data, "balance", "long_term_provisions", chronoPeriods, { abs: true });
  const deferredTaxLiab = getLineValues(data, "balance", "deferred_tax_liability", chronoPeriods, { abs: true });
  const ltDeferredInc = getLineValues(data, "balance", "long_term_deferred_income", chronoPeriods, { abs: true });
  const otherNonCurrentLiab = getLineValues(data, "balance", "other_non_current_liabilities", chronoPeriods, { abs: true });
  const totalDebt = chronoPeriods.map((_, i) => {
    const s = stDebt[i];
    const l = ltDebt[i];
    if (s === null && l === null) return null;
    return (s ?? 0) + (l ?? 0);
  });
  const netDebtTl = chronoPeriods.map((_, i) => {
    const d = totalDebt[i];
    const c = cash[i];
    if (d === null || c === null) return null;
    return d - c;
  });
  const cashMinusStDebt = chronoPeriods.map((_, i) => {
    const c = cash[i];
    const s = stDebt[i];
    if (c === null || s === null) return null;
    return c - s;
  });
  const cashToStDebt = chronoPeriods.map((_, i) => {
    const c = cash[i];
    const s = stDebt[i];
    if (c === null || s === null || s === 0) return null;
    return Number((c / s).toFixed(2));
  });
  const equity = getLineValues(data, "balance", "equity", chronoPeriods);
  const equityYoy = getLineYoyValues(data, "balance", "equity", chronoPeriods);
  const paidInCapital = getLineValues(data, "balance", "paid_in_capital", chronoPeriods);
  const fxReserves = getLineValues(data, "balance", "fx_translation_reserves", chronoPeriods);
  const restrictedReserves = getLineValues(data, "balance", "restricted_reserves", chronoPeriods);
  const retainedEarnings = getLineValues(data, "balance", "retained_earnings", chronoPeriods);
  const otherEquity = getLineValues(data, "balance", "other_equity_items", chronoPeriods);
  const tcl = getLineValues(data, "balance", "total_current_liabilities", chronoPeriods, { abs: true });
  const tncl = getLineValues(data, "balance", "total_non_current_liabilities", chronoPeriods, { abs: true });
  const tca = getLineValues(data, "balance", "total_current_assets", chronoPeriods);
  const tnca = getLineValues(data, "balance", "total_non_current_assets", chronoPeriods);
  const tcaExInv = chronoPeriods.map((_, i) => {
    const ca = tca[i];
    if (ca === null) return null;
    return ca - (inventories[i] ?? 0);
  });
  const totalLiabilities = chronoPeriods.map((_, i) => {
    const c = tcl[i];
    const nc = tncl[i];
    if (c === null && nc === null) return null;
    return (c ?? 0) + (nc ?? 0);
  });
  const totalAssets = getLineValues(data, "balance", "total_assets", chronoPeriods);
  const assetToDebtRatio = chronoPeriods.map((_, i) => {
    const ta = totalAssets[i];
    const tl = totalLiabilities[i];
    if (ta === null || tl === null || tl === 0) return null;
    return Number((ta / tl).toFixed(2));
  });
  const debtToAssetPct = chronoPeriods.map((_, i) => {
    const ta = totalAssets[i];
    const tl = totalLiabilities[i];
    if (ta === null || tl === null || ta === 0) return null;
    return Number(Math.min(Math.max((tl / ta) * 100, 0), 100).toFixed(1));
  });
  const equitySharePct = debtToAssetPct.map((v) =>
    v === null ? null : Number((100 - v).toFixed(1))
  );
  const netWorkingCapital = chronoPeriods.map((_, i) => {
    const ca = tca[i];
    const c = tcl[i];
    if (ca === null || c === null) return null;
    return ca - c;
  });

  const opCf = getLineValues(data, "cashflow", "operating_cf", chronoPeriods);
  const hasOpCf = hasAnyValue(opCf);
  const opCfMinusOp = chronoPeriods.map((_, i) => {
    const c = opCf[i];
    const p = op[i];
    if (c === null || p === null) return null;
    return c - p;
  });
  const opCfToOpPct = chronoPeriods.map((_, i) => {
    const c = opCf[i];
    const p = op[i];
    if (c === null || p === null || p <= 0) return null;
    return Number(((c / p) * 100).toFixed(1));
  });
  const fcf = getLineValues(data, "cashflow", "free_cash_flow", chronoPeriods);
  const fcfYoy = getLineYoyValues(data, "cashflow", "free_cash_flow", chronoPeriods);
  const capex = getLineValues(data, "cashflow", "capex", chronoPeriods);

  const grossMargin = getRatioValues(data, "gross_margin", chronoPeriods);
  const ebitdaMargin = getRatioValues(data, "ebitda_margin", chronoPeriods);
  const opMargin = getRatioValues(data, "operating_margin", chronoPeriods);
  const netMargin = getRatioValues(data, "net_margin", chronoPeriods);
  const roe = getRatioValues(data, "roe", chronoPeriods);
  const roa = getRatioValues(data, "roa", chronoPeriods);
  const currentRatio = getRatioValues(data, "current_ratio", chronoPeriods);
  const quickRatio = getRatioValues(data, "quick_ratio", chronoPeriods);
  const cashRatio = getRatioValues(data, "cash_ratio", chronoPeriods);
  const netDebtToEbitda = getRatioValues(data, "net_debt_to_ebitda", chronoPeriods);
  const equityRatio = getRatioValues(data, "equity_ratio", chronoPeriods);
  const fcfMargin = getRatioValues(data, "fcf_margin", chronoPeriods);
  const cashConversion = getRatioValues(data, "cash_conversion", chronoPeriods);

  const sections: DashboardSectionMeta[] = [
    {
      id: "std-growth-profit",
      title: "Satış, Büyüme & Kârlılık",
      shortTitle: "Satış & Kârlılık",
      question: "Şirket işini büyütüyor mu, satışlardan kâr çıkarabiliyor mu?",
      guidance:
        "Ciro artışı ile brüt ve faaliyet marjlarının aynı yönde gitmesine, FAVÖK ve esas faaliyet kârının istikrarlı yükselmesine ve net kârın vergi/tek seferlik etkilerden bağımsız büyümesine bakın.",
      defaultOpen: true,
    },
    {
      id: "std-debt-liquidity",
      title: "Borçluluk & Ödeme Gücü",
      shortTitle: "Borç & Likidite",
      question: "Şirket borçlarını rahatça çevirebilir mi, likidite riski var mı?",
      guidance:
        "Nakdin finansal borcu karşılama gücüne, cari oranın 1,5x üstünde kalmasına ve alacak-stok-ticari borç dengesinin nakit kilitlememesine bakın.",
    },
    {
      id: "std-operations-return",
      title: "Finansman & Sermaye Getirisi",
      shortTitle: "Finansman & Getiri",
      question: "Finansman yükü kârı eritiyor mu, özkaynak ve aktif getirisi ne düzeyde?",
      guidance:
        "Esas faaliyet dışı finansman gelir/gider dengesinin ve yatırım faaliyetlerinden gelen kâr/zararın net kâra etkisine, ayrıca yıllıklandırılmış ROE/ROA eğilimine bakın.",
    },
    {
      id: "std-cashflow",
      title: "Nakit Üretimi & Kâr Kalitesi",
      shortTitle: "Nakit Akışı",
      question: "Kâğıt üstündeki kâr gerçekten kasaya nakit olarak giriyor mu?",
      guidance:
        "İşletme nakit akışının net kârı desteklemesine ve yatırım harcamaları (CapEx) sonrası pozitif serbest nakit akışı (FCF) üretmesine bakın.",
    },
    {
      id: "std-balance-details",
      title: "Bilanço Kalemleri & Özkaynak Yapısı",
      shortTitle: "Bilanço Kalemleri",
      question: "Varlıklar, yükümlülükler ve özkaynaklar hangi alt kalemlerden oluşuyor?",
      guidance:
        "Özkaynakların yıllar içinde düzenli büyümesine ve dönen/duran varlıklar ile kısa/uzun vadeli borçlardaki ağırlık değişimlerine bakın.",
    },
  ];

  const charts: FinancialChartConfig[] = [
    // 1. Satış, Büyüme & Kârlılık
    {
      id: "std-sales-vs-cost",
      category: "std-growth-profit",
      title: "Satış Gelirleri & Satışların Maliyeti",
      subtitle: "Satış gelirleri (sütun) ve satışların maliyeti (çizgi) · Milyon TL",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "rev", label: "Satış Gelirleri", color: CB.ink, values: rev },
      ],
      lines: [
        { id: "cos", label: "Satışların Maliyeti", color: CB.vermilion, values: cos, unit: "tl", axis: "left" },
      ],
    },
    {
      id: "std-profitability-margins",
      category: "std-growth-profit",
      title: "Kârlılık (Brüt, Esas Faaliyet & Net Kâr)",
      subtitle: "Brüt kâr (sütun), esas faaliyet kârı ve dönem net kârı (çizgi) · Milyon / Milyar TL",
      formulaHint:
        "Brüt Kâr = Satışlar − Satışların Maliyeti · Esas Faaliyet Kârı = Brüt Kâr − Faaliyet Giderleri · Net Kâr = Ana Ortaklık Dönem Kârı",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "gp_bar", label: "Brüt Kâr", color: CB.sky, values: grossProfit },
      ].filter((b) => hasAnyValue(b.values)),
      lines: [
        { id: "op_line", label: "Esas Faaliyet Kârı", color: CB.ink, values: op, unit: "tl" as const, axis: "left" as const },
        { id: "ni_line", label: "Net Dönem Kârı", color: CB.vermilion, values: ni, unit: "tl" as const, axis: "left" as const, dashArray: "6 3" },
      ].filter((l) => hasAnyValue(l.values)),
      referenceLines: [{ value: 0, label: "0", color: "#CBD5E1", axis: "left" }],
      extraTooltipRows: [
        { label: "Brüt Kâr Marjı", values: grossMargin, unit: "pct" },
        { label: "Esas Faaliyet Marjı", values: opMargin, unit: "pct" },
        { label: "Net Kâr Marjı", values: netMargin, unit: "pct" },
      ],
    },
    {
      id: "std-net-income-vs-tax",
      category: "std-growth-profit",
      title: "Dönem Kârı & Vergi",
      subtitle: "Dönem net kârı (sütun) ve vergi geliri / gideri (çizgi) · Milyon TL",
      formulaHint: "Eksi değerler vergi giderini, artı değerler ertelenmiş/dönem vergi gelirini gösterir.",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "ni", label: "Dönem Kârı", color: CB.teal, values: ni },
      ],
      lines: [
        { id: "tax", label: "Vergi Geliri / (Gideri)", color: CB.vermilion, values: tax, unit: "tl", axis: "left" },
      ],
    },

    {
      id: "std-ebitda",
      category: "std-growth-profit",
      title: "FAVÖK",
      subtitle: "Faiz, amortisman ve vergi öncesi kâr · Milyon TL",
      formulaHint: "FAVÖK = Esas Faaliyet Kârı + Amortisman ve İtfa Giderleri",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "ebitda_bar", label: "FAVÖK", color: CB.teal, values: ebitda },
      ],
      extraTooltipRows: [
        { label: "FAVÖK Marjı", values: ebitdaMargin, unit: "pct" },
        { label: "Yıllık Değişim (YoY)", values: ebitdaYoy, unit: "pct" },
      ],
    },
    {
      id: "std-operating-profit",
      category: "std-growth-profit",
      title: hasOpCf
        ? "Esas Faaliyet Kârı & İşletme Nakit Akışı"
        : "Esas Faaliyet Kârı",
      subtitle: hasOpCf
        ? "Esas faaliyet kârı (sütun) ve işletme faaliyetlerinden nakit akışı (çizgi) · Milyon TL"
        : "Esas faaliyet kârı (zararı) · Milyon TL",
      formulaHint: hasOpCf
        ? "Esas Faaliyet Kârı (sütun) ile İşletme Faaliyetlerinden Nakit Akışı (çizgi) karşılaştırması · Çizginin sütunların üzerinde seyretmesi kârın güçlü şekilde nakde dönüştüğünü gösterir."
        : "Esas Faaliyet Kârı = Brüt Kâr − Faaliyet Giderleri ± Diğer Faaliyet Gelir/Giderleri",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "op_bar", label: "Esas Faaliyet Kârı", color: hasOpCf ? CB.sky : CB.blue, values: op },
      ],
      lines: [
        {
          id: "op_cf_line",
          label: "İşletme Nakit Akışı",
          color: CB.ink,
          values: opCf,
          unit: "tl" as const,
          axis: "left" as const,
        },
      ].filter((l) => hasAnyValue(l.values)),
      referenceLines: [{ value: 0, label: "0", color: "#CBD5E1", axis: "left" }],
      extraTooltipRows: [
        { label: "Faaliyet Kâr Marjı", values: opMargin, unit: "pct" },
        { label: hasOpCf ? "Faaliyet Kârı YoY" : "Yıllık Değişim (YoY)", values: opYoy, unit: "pct" },
        ...(hasOpCf
          ? [
              { label: "Nakit Akışı / Faaliyet Kârı", values: opCfToOpPct, unit: "pct" as const },
              { label: "Fark (Nakit − Faaliyet Kârı)", values: opCfMinusOp, unit: "tl" as const },
            ]
          : []),
      ],
    },

    // 2. Finansman & Sermaye Getirisi
    {
      id: "std-financial-income-expense",
      category: "std-operations-return",
      title: "Finansman Gelir & Giderleri",
      subtitle: "Net finansman gelir/gideri (sütun) ile esas faaliyet dışı finansal gelir ve giderler (çizgi) · Milyon TL",
      formulaHint: "Net Finansman Geliri / (Gideri) = Esas Faaliyet Dışı Finansal Gelirler + Esas Faaliyet Dışı Finansal Giderler",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "nfi_bar", label: "Net Finansman Gelir/Gideri", color: CB.ink, values: netFinInc },
      ],
      lines: [
        { id: "fi_line", label: "Esas Faaliyet Dışı Fin. Gelir", color: CB.teal, values: finInc, unit: "tl" as const, axis: "left" as const },
        { id: "fe_line", label: "Esas Faaliyet Dışı Fin. Gider", color: CB.vermilion, values: finExp, unit: "tl" as const, axis: "left" as const, dashArray: "6 3" },
      ].filter((l) => hasNonZeroValue(l.values)),
    },
    ...(hasInvData
      ? [
          {
            id: "std-investment-income-expense",
            category: "std-operations-return",
            title: "Yatırım Faaliyetleri Kâr / (Zarar)",
            subtitle: "Yatırım gelir/giderleri ve özkaynak yöntemiyle değerlenen yatırımlardan net kâr/(zarar) · Milyon TL",
            formulaHint:
              "Net Yatırım Kârı / (Zararı) = Yatırım Faaliyetlerinden Gelirler + Yatırım Faaliyetlerinden Giderler + Özkaynak Yöntemiyle Değerlenen Yatırımlardan Paylar",
            barMode: "grouped" as const,
            leftUnit: "tl" as const,
            bars: [
              { id: "ninv_bar", label: "Net Yatırım Kâr / (Zararı)", color: CB.blue, values: netInvInc },
            ],
            referenceLines: [{ value: 0, label: "0", color: "#CBD5E1", axis: "left" as const }],
            extraTooltipRows: [
              ...(hasNonZeroValue(invInc)
                ? [{ label: "Yatırım Gelirleri", values: invInc, unit: "tl" as const }]
                : []),
              ...(hasNonZeroValue(invExp)
                ? [{ label: "Yatırım Giderleri", values: invExp, unit: "tl" as const }]
                : []),
              ...(hasNonZeroValue(eqMethodInc)
                ? [{ label: "Özkaynak Yöntemi Payı", values: eqMethodInc, unit: "tl" as const }]
                : []),
            ],
          },
        ]
      : []),
    {
      id: "std-roe-roa",
      category: "std-operations-return",
      title: "Sermaye Getirisi (ROE & ROA)",
      subtitle: "Yıllıklandırılmış özkaynak ve aktif kârlılığı (%)",
      formulaHint: "Ara dönemler (3/6/9 ay) yıllığa dönüştürülerek hesaplanır.",
      leftUnit: "pct",
      lines: [
        { id: "roe", label: "ROE", color: CB.ink, values: roe, unit: "pct" },
        { id: "roa", label: "ROA", color: CB.blue, values: roa, unit: "pct", dashArray: "6 3" },
      ],
      referenceLines: [{ value: 0, label: "0%", color: "#CBD5E1", axis: "left" }],
    },

    // 3. Nakit Üretimi & Kâr Kalitesi
    {
      id: "std-cashflow",
      category: "std-cashflow",
      title: "Nakit Akışı Kalitesi",
      subtitle: "Kârın nakde dönüşümü ve serbest nakit akışı marjı",
      formulaHint: "FCF = İşletme Nakit Akışı − Yatırım Harcamaları (CapEx)",
      barMode: "grouped",
      leftUnit: "tl",
      rightUnit: "pct",
      bars: [
        { id: "ni", label: "Net Dönem Kârı", color: CB.slateLight, values: ni },
        { id: "ocf", label: "İşletme Nakit Akışı", color: CB.blue, values: opCf },
        { id: "fcf", label: "Serbest Nakit (FCF)", color: CB.teal, values: fcf },
      ],
      lines: [
        { id: "fcfm", label: "FCF Marjı", color: CB.ink, values: fcfMargin, dashed: true, unit: "pct" },
      ],
      extraTooltipRows: [{ label: "Nakit Dönüşüm Oranı", values: cashConversion, unit: "pct" }],
    },
    {
      id: "std-free-cash-flow",
      category: "std-cashflow",
      title: "Serbest Nakit Akışı (FCF)",
      subtitle: "İşletme nakit akışından yatırım harcamaları düşüldükten sonra kalan nakit · Milyon TL",
      formulaHint: "Serbest Nakit Akışı (FCF) = İşletme Faaliyetlerinden Nakit Akışı − Yatırım Harcamaları (CapEx)",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "fcf_bar", label: "Serbest Nakit Akışı", color: CB.teal, values: fcf },
      ],
      referenceLines: [{ value: 0, label: "0", color: "#CBD5E1", axis: "left" }],
      extraTooltipRows: [
        { label: "FCF Marjı", values: fcfMargin, unit: "pct" },
        { label: "Yıllık Değişim (YoY)", values: fcfYoy, unit: "pct" },
        { label: "İşletme Nakit Akışı", values: opCf, unit: "tl" },
        { label: "Yatırım Harcamaları (CapEx)", values: capex, unit: "tl" },
      ],
    },

    // 4. Borçluluk & Ödeme Gücü
    {
      id: "std-cash-vs-st-debt",
      category: "std-debt-liquidity",
      title: "Nakit vs. Kısa Vadeli Finansal Borç",
      subtitle: "Nakit ve nakit benzerleri ile dönem içi ödenmesi gereken finansal borçlar yan yana · Milyon TL",
      formulaHint:
        "Kısa Vadeli Finansal Borç = Kısa Vadeli Borçlanmalar + Uzun Vadeli Borçların Kısa Vadeli Kısımları · Nakit sütunu daha uzunsa şirket yakın vadeli finansal borcunu kasasındaki nakitle karşılayabilir.",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "cs_cash", label: "Nakit ve Benzerleri", color: CB.ink, values: cash },
        { id: "cs_st_debt", label: "K.V. Finansal Borç", color: CB.vermilion, values: stDebt },
      ],
      extraTooltipRows: [
        { label: "Nakit / K.V. Borç", values: cashToStDebt, unit: "ratio" },
        { label: "Nakit − K.V. Borç", values: cashMinusStDebt, unit: "tl" },
        { label: "Finansal Yatırımlar (K.V.)", values: stFinInv, unit: "tl" },
      ],
    },
    {
      id: "std-debt-cash",
      category: "std-debt-liquidity",
      title: "Toplam Finansal Borç & Nakit",
      subtitle: "Toplam finansal borç (sütun) ve nakit ve benzerleri (çizgi) · Milyon TL",
      formulaHint:
        "Toplam Finansal Borç = Kısa Vadeli + Uzun Vadeli Finansal Borçlar · Nakit çizgisi sütunun üzerindeyse şirket net nakit pozisyonundadır.",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "total_debt", label: "Toplam Finansal Borç", color: CB.amber, values: totalDebt },
      ].filter((b) => hasAnyValue(b.values)),
      lines: [
        { id: "cash", label: "Nakit ve Benzerleri", color: CB.ink, values: cash, unit: "tl" as const, axis: "left" as const },
      ].filter((l) => hasAnyValue(l.values)),
      extraTooltipRows: [
        { label: "Net Borç", values: netDebtTl, unit: "tl" },
        { label: "K.V. Finansal Borç", values: stDebt, unit: "tl" },
        { label: "U.V. Finansal Borç", values: ltDebt, unit: "tl" },
        { label: "Net Borç / FAVÖK", values: netDebtToEbitda, unit: "ratio" },
      ],
    },
    {
      id: "std-asset-to-debt",
      category: "std-debt-liquidity",
      title: "Borç / Varlık Oranı",
      subtitle: "Tek sütunda toplam varlıkların borç ve özkaynak dağılımı (%100)",
      formulaHint: "Borç Payı = Toplam Yükümlülük / Toplam Varlıklar · Özkaynak Payı = 100% − Borç Payı",
      barMode: "stacked",
      leftUnit: "pct",
      leftDomain: [0, 100],
      bars: [
        { id: "dta_debt", label: "Borç Payı (Borç / Varlık)", color: CB.vermilion, values: debtToAssetPct },
        { id: "dta_eq", label: "Özkaynak Payı", color: CB.blue, values: equitySharePct },
      ],
      referenceLines: [{ value: 50, label: "%50", color: CB.ink, axis: "left" }],
      extraTooltipRows: [
        { label: "Varlık / Borç Katı", values: assetToDebtRatio, unit: "ratio" },
        { label: "Toplam Varlıklar", values: totalAssets, unit: "tl" },
        { label: "Toplam Borç", values: totalLiabilities, unit: "tl" },
      ],
    },
    {
      id: "std-liquidity",
      category: "std-debt-liquidity",
      title: "Likidite Rasyoları",
      subtitle: "Kısa vadeli borç ödeme gücü (kat)",
      formulaHint: "Cari Oran ≥ 1,5x ve Asit-Test ≥ 1,0x genelde rahat likidite gösterir.",
      leftUnit: "ratio",
      lines: [
        { id: "cr", label: "Cari Oran", color: CB.ink, values: currentRatio, unit: "ratio" },
        { id: "qr", label: "Asit-Test", color: CB.blue, values: quickRatio, unit: "ratio", dashArray: "6 3" },
        { id: "car", label: "Nakit Oran", color: CB.teal, values: cashRatio, unit: "ratio", dashArray: "3 2.5" },
      ],
      referenceLines: [
        { value: 1.0, label: "1,0x", color: CB.amber, axis: "left" },
        { value: 1.5, label: "1,5x", color: CB.blue, axis: "left" },
      ],
    },
    {
      id: "std-working-capital-debt",
      category: "std-debt-liquidity",
      title: "İşletme Sermayesi",
      subtitle: "Dönen varlık (stok hariç) ve stoklar sütun; uzun vadeli borç ve borç toplamı çizgi · Milyon TL",
      formulaHint: "Dönen Varlıklar (Stok Hariç) + Stoklar = Toplam Dönen Varlıklar · Borç Toplamı = K.V. + U.V. Yükümlülükler",
      barMode: "stacked",
      leftUnit: "tl",
      bars: [
        { id: "wc_ca_ex_inv", label: "Dönen Varlık (Stok Hariç)", color: CB.blue, values: tcaExInv },
        { id: "wc_inv_bar", label: "Stoklar", color: CB.sky, values: inventories },
      ],
      lines: [
        { id: "wc_total_liab", label: "Borç Toplamı", color: CB.vermilion, values: totalLiabilities, unit: "tl", axis: "left" },
        { id: "wc_lt_liab", label: "Uzun Vadeli Borç", color: CB.ink, values: tncl, unit: "tl", axis: "left", dashArray: "6 3" },
      ],
      extraTooltipRows: [
        { label: "Toplam Dönen Varlıklar", values: tca, unit: "tl" },
        { label: "Kısa Vadeli Borç", values: tcl, unit: "tl" },
        { label: "Net İşletme Sermayesi", values: netWorkingCapital, unit: "tl" },
      ],
    },
    {
      id: "std-working-capital",
      category: "std-debt-liquidity",
      title: "Ticari Borç, Ticari Alacak & Stoklar",
      subtitle: "Ticari alacak ve ticari borç yan yana sütun, stoklar çizgi grafik · Milyon TL",
      formulaHint:
        "Net Ticari İşletme Sermayesi = Ticari Alacaklar + Stoklar − Ticari Borçlar · Borç sütunu alacak sütunundan uzunsa şirket tedarikçi finansmanı avantajı taşır.",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "wc_tr", label: "Ticari Alacaklar", color: CB.blue, values: tradeRec },
        { id: "wc_tp", label: "Ticari Borçlar", color: CB.vermilion, values: tradePayables },
      ],
      lines: [
        { id: "wc_inv", label: "Stoklar", color: CB.ink, values: inventories, unit: "tl" as const, axis: "left" as const },
      ].filter((l) => hasNonZeroValue(l.values)),
      extraTooltipRows: [
        { label: "Net Denge (Alacak − Borç)", values: tradeBalance, unit: "tl" },
        { label: "Alacak / Borç Oranı", values: tradeRecToPayables, unit: "ratio" },
        { label: "Alacak + Stok − Borç", values: netTradeWorkingCapital, unit: "tl" },
      ],
    },

    // 5. Bilanço Kalemleri & Özkaynak Yapısı
    {
      id: "std-equity-growth",
      category: "std-balance-details",
      title: "Özkaynaklar & Özkaynak Artışı",
      subtitle: "Özkaynaklar (sütun, Milyon TL) ve yıllık özkaynak artışı (çizgi, %)",
      formulaHint: "Özkaynak Artışı = Aynı döneme göre yıllık (YoY) ana ortaklığa ait özkaynak değişimi",
      barMode: "grouped",
      leftUnit: "tl",
      rightUnit: "pct",
      bars: [
        { id: "eq_growth_bar", label: "Özkaynaklar", color: CB.blue, values: equity },
      ],
      lines: [
        { id: "eq_yoy", label: "Özkaynak Artışı (YoY)", color: CB.amber, values: equityYoy, unit: "pct", signed: true, axis: "right", dashArray: "6 3" },
      ],
      referenceLines: [{ value: 0, label: "0%", color: "#CBD5E1", axis: "right" }],
      extraTooltipRows: [
        { label: "Özkaynak / Aktif", values: equityRatio, unit: "pct" },
        { label: "Özkaynak Kârlılığı (ROE)", values: roe, unit: "pct" },
      ],
    },
    {
      id: "std-current-assets",
      category: "std-balance-details",
      title: "Dönen Varlıklar & Kalemleri",
      subtitle: "Toplam dönen varlıklar (sütun) ve alt kalemleri (çizgi) · Milyon TL",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "tca", label: "Dönen Varlıklar", color: CB.ink, values: tca },
      ],
      lines: [
        { id: "ca_cash", label: "Nakit ve Benzerleri", color: CB.teal, values: cash, unit: "tl" as const, axis: "left" as const },
        { id: "ca_fin", label: "Finansal Yatırımlar", color: CB.blue, values: stFinInv, unit: "tl" as const, axis: "left" as const, dashArray: "6 3" },
        { id: "ca_tr", label: "Ticari Alacaklar", color: CB.amber, values: tradeRec, unit: "tl" as const, axis: "left" as const, dashArray: "3 2.5" },
        { id: "ca_inv", label: "Stoklar", color: CB.purple, values: inventories, unit: "tl" as const, axis: "left" as const, dashArray: "7 3 2 3" },
        { id: "ca_other", label: "Diğer Dönen Varlıklar", color: CB.vermilion, values: otherCa, unit: "tl" as const, axis: "left" as const, dashArray: "2 2.5" },
      ].filter((l) => hasNonZeroValue(l.values)),
    },
    {
      id: "std-non-current-assets",
      category: "std-balance-details",
      title: "Duran Varlıklar & Kalemleri",
      subtitle: "Toplam duran varlıklar (sütun) ve alt kalemleri (çizgi) · Milyon TL",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "tnca", label: "Duran Varlıklar", color: CB.ink, values: tnca },
      ],
      lines: [
        { id: "nca_tan", label: "Maddi Duran Varlıklar", color: CB.teal, values: tangible, unit: "tl" as const, axis: "left" as const },
        { id: "nca_rou", label: "Kullanım Hakkı Varlıkları", color: CB.blue, values: rou, unit: "tl" as const, axis: "left" as const, dashArray: "6 3" },
        { id: "nca_fin", label: "Finansal Yatırımlar (U.V.)", color: CB.amber, values: ltFinInv, unit: "tl" as const, axis: "left" as const, dashArray: "3 2.5" },
        { id: "nca_int", label: "Maddi Olmayan Duran Varlıklar", color: CB.purple, values: intangible, unit: "tl" as const, axis: "left" as const, dashArray: "7 3 2 3" },
        { id: "nca_other", label: "Diğer Duran Varlıklar", color: CB.vermilion, values: otherNca, unit: "tl" as const, axis: "left" as const, dashArray: "2 2.5" },
      ].filter((l) => hasNonZeroValue(l.values)),
    },
    {
      id: "std-current-liabilities",
      category: "std-balance-details",
      title: "Kısa Vadeli Yükümlülükler & Kalemleri",
      subtitle: "Toplam kısa vadeli yükümlülükler (sütun) ve alt kalemleri (çizgi) · Milyon TL",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "tcl_bar", label: "K.V. Yükümlülükler", color: CB.ink, values: tcl },
      ],
      lines: [
        { id: "cl_debt", label: "Finansal Borçlar", color: CB.vermilion, values: stDebt, unit: "tl" as const, axis: "left" as const },
        { id: "cl_tp", label: "Ticari Borçlar", color: CB.blue, values: tradePayables, unit: "tl" as const, axis: "left" as const, dashArray: "6 3" },
        { id: "cl_def", label: "Ertelenmiş Gelirler", color: CB.amber, values: stDeferredInc, unit: "tl" as const, axis: "left" as const, dashArray: "3 2.5" },
        { id: "cl_prov", label: "Borç Karşılıkları", color: CB.purple, values: stProvisions, unit: "tl" as const, axis: "left" as const, dashArray: "7 3 2 3" },
        { id: "cl_other", label: "Diğer K.V. Yükümlülükler", color: CB.teal, values: otherCurrentLiab, unit: "tl" as const, axis: "left" as const, dashArray: "2 2.5" },
      ].filter((l) => hasNonZeroValue(l.values)),
    },
    {
      id: "std-non-current-liabilities",
      category: "std-balance-details",
      title: "Uzun Vadeli Yükümlülükler & Kalemleri",
      subtitle: "Toplam uzun vadeli yükümlülükler (sütun) ve alt kalemleri (çizgi) · Milyon TL",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "tncl_bar", label: "U.V. Yükümlülükler", color: CB.ink, values: tncl },
      ],
      lines: [
        { id: "ncl_debt", label: "Finansal Borçlar (U.V.)", color: CB.vermilion, values: ltDebt, unit: "tl" as const, axis: "left" as const },
        { id: "ncl_prov", label: "Uzun Vadeli Karşılıklar", color: CB.purple, values: ltProvisions, unit: "tl" as const, axis: "left" as const, dashArray: "6 3" },
        { id: "ncl_dtl", label: "Ertelenmiş Vergi Yük.", color: CB.blue, values: deferredTaxLiab, unit: "tl" as const, axis: "left" as const, dashArray: "3 2.5" },
        { id: "ncl_def", label: "Ertelenmiş Gelirler (U.V.)", color: CB.amber, values: ltDeferredInc, unit: "tl" as const, axis: "left" as const, dashArray: "7 3 2 3" },
        { id: "ncl_other", label: "Diğer U.V. Yükümlülükler", color: CB.teal, values: otherNonCurrentLiab, unit: "tl" as const, axis: "left" as const, dashArray: "2 2.5" },
      ].filter((l) => hasNonZeroValue(l.values)),
    },
    {
      id: "std-equity-breakdown",
      category: "std-balance-details",
      title: "Özkaynaklar & Kalemleri",
      subtitle: "Ana ortaklığa ait özkaynaklar (sütun) ve alt kalemleri (çizgi) · Milyon TL",
      barMode: "grouped",
      leftUnit: "tl",
      bars: [
        { id: "eq_bar", label: "Özkaynaklar", color: CB.ink, values: equity },
      ],
      lines: [
        { id: "eq_ret", label: "Geçmiş Yıllar Kâr/Zararı", color: CB.blue, values: retainedEarnings, unit: "tl" as const, axis: "left" as const },
        { id: "eq_other", label: "Diğer Özsermaye Kalemleri", color: CB.purple, values: otherEquity, unit: "tl" as const, axis: "left" as const, dashArray: "6 3" },
        { id: "eq_ni", label: "Dönem Net Kârı", color: CB.teal, values: ni, unit: "tl" as const, axis: "left" as const, dashArray: "3 2.5" },
        { id: "eq_fx", label: "Yabancı Para Çevrim Farkları", color: CB.amber, values: fxReserves, unit: "tl" as const, axis: "left" as const, dashArray: "7 3 2 3" },
        { id: "eq_res", label: "Kısıtlanmış Yedekler", color: CB.vermilion, values: restrictedReserves, unit: "tl" as const, axis: "left" as const, dashArray: "2 2.5" },
        { id: "eq_cap", label: "Ödenmiş Sermaye", color: CB.sky, values: paidInCapital, unit: "tl" as const, axis: "left" as const, dashArray: "8 2 2 2 2 2" },
      ].filter((l) => hasNonZeroValue(l.values)),
    },
  ];

  const visibleCharts = charts.filter(hasAnyChartData);
  const presentSections = new Set(visibleCharts.map((c) => c.category));

  return {
    periods: periodLabels,
    sections: sections.filter((s) => presentSections.has(s.id)),
    kpiCodes: [
      "gross_margin",
      "ebitda_margin",
      "net_margin",
    ],
    charts: visibleCharts,
  };
}
