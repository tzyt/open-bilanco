const numFmtInt = new Intl.NumberFormat("tr-TR", {
  maximumFractionDigits: 0,
});

const numFmtOne = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const numFmtTwo = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMillionsTR(amountTl: number | null | undefined): string {
  if (amountTl === null || amountTl === undefined || Number.isNaN(amountTl)) {
    return "—";
  }
  const millions = amountTl / 1_000_000;
  if (Math.abs(millions) < 10 && Math.abs(millions) > 0) {
    return numFmtOne.format(millions);
  }
  return numFmtInt.format(Math.round(millions));
}

export function formatPercentTR(val: number | null | undefined, signed = false): string {
  if (val === null || val === undefined || Number.isNaN(val)) {
    return "—";
  }
  const absFormatted =
    Math.abs(val) >= 100 ? numFmtInt.format(Math.round(Math.abs(val))) : numFmtOne.format(Math.abs(val));
  if (val > 0) return signed ? `+%${absFormatted}` : `%${absFormatted}`;
  if (val < 0) return `-%${absFormatted}`;
  return `%0`;
}

export function formatVerticalPctTR(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "";
  if (Math.abs(val) >= 100) return `%${Math.round(val)}`;
  if (Math.abs(val) >= 10) return `%${numFmtInt.format(Math.round(val))}`;
  return `%${numFmtOne.format(val)}`;
}

export function formatRatioTR(val: number | null | undefined, unit: string): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  if (unit === "pct") return formatPercentTR(val, false);
  if (unit === "ratio") return `${numFmtTwo.format(val)}x`;
  if (unit === "tl") return `${numFmtInt.format(Math.round(val))} M ₺`;
  return numFmtTwo.format(val);
}

export function formatDateTR(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

export function templateLabelTR(tpl: string): string {
  if (tpl === "bank") return "Banka / Finans";
  if (tpl === "insurance") return "Sigorta";
  return "Standart";
}

export function formatAxisMillionsTR(amountTl: number): string {
  if (amountTl === 0 || Number.isNaN(amountTl)) return "0";
  const sign = amountTl < 0 ? "-" : "";
  const abs = Math.abs(amountTl);
  if (abs >= 1_000_000_000_000) {
    const val = abs / 1_000_000_000_000;
    return `${sign}${val >= 10 ? numFmtInt.format(Math.round(val)) : numFmtOne.format(val)} Tn`;
  }
  if (abs >= 1_000_000_000) {
    const val = abs / 1_000_000_000;
    return `${sign}${val >= 10 ? numFmtInt.format(Math.round(val)) : numFmtOne.format(val)} Mr`;
  }
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    return `${sign}${val >= 10 ? numFmtInt.format(Math.round(val)) : numFmtOne.format(val)} M`;
  }
  return `${sign}${numFmtInt.format(Math.round(abs))}`;
}

export function formatMillionsWithUnitTR(amountTl: number | null | undefined): string {
  if (amountTl === null || amountTl === undefined || Number.isNaN(amountTl)) {
    return "—";
  }
  return `${formatMillionsTR(amountTl)} M ₺`;
}

export function formatShortPeriod(periodCode: string): string {
  if (!periodCode) return "";
  const match = periodCode.match(/^20(\d{2})\/(\d{2})$/);
  if (match) return `${match[1]}/${match[2]}`;
  return periodCode;
}

export function formatRatioDeltaTR(
  current: number | null | undefined,
  previous: number | null | undefined,
  unit: string
): { text: string; diff: number } | null {
  if (
    current === null ||
    current === undefined ||
    previous === null ||
    previous === undefined ||
    Number.isNaN(current) ||
    Number.isNaN(previous)
  ) {
    return null;
  }
  const diff = current - previous;
  const sign = diff > 0 ? "+" : diff < 0 ? "-" : "";
  const absDiff = Math.abs(diff);

  if (unit === "pct") {
    const formatted =
      absDiff >= 100 ? numFmtInt.format(Math.round(absDiff)) : numFmtOne.format(absDiff);
    return { text: `${sign}${formatted} p`, diff };
  }
  if (unit === "ratio") {
    return { text: `${sign}${numFmtTwo.format(absDiff)}x`, diff };
  }
  if (unit === "tl") {
    if (previous !== 0) {
      const pctChange = (diff / Math.abs(previous)) * 100;
      const pctSign = pctChange > 0 ? "+" : pctChange < 0 ? "-" : "";
      const absPct = Math.abs(pctChange);
      const formatted =
        absPct >= 100 ? numFmtInt.format(Math.round(absPct)) : numFmtOne.format(absPct);
      return { text: `${pctSign}%${formatted}`, diff };
    }
    return { text: `${sign}${numFmtInt.format(Math.round(absDiff))} M ₺`, diff };
  }
  return { text: `${sign}${numFmtTwo.format(absDiff)}`, diff };
}

const numFmtThree = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

export function formatPriceTL(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return `${numFmtTwo.format(val)} ₺`;
}

export function formatPriceUSD(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  if (Math.abs(val) > 0 && Math.abs(val) < 0.1) {
    return `$${numFmtThree.format(val)}`;
  }
  return `$${numFmtTwo.format(val)}`;
}

export function formatMarketCapTL(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000_000_000) {
    return `${sign}${numFmtTwo.format(abs / 1_000_000_000_000)} Tn ₺`;
  }
  if (abs >= 1_000_000_000) {
    const mr = abs / 1_000_000_000;
    return `${sign}${mr >= 100 ? numFmtInt.format(Math.round(mr)) : numFmtOne.format(mr)} Mr ₺`;
  }
  if (abs >= 1_000_000) {
    const mn = abs / 1_000_000;
    return `${sign}${mn >= 100 ? numFmtInt.format(Math.round(mn)) : numFmtOne.format(mn)} Mn ₺`;
  }
  return `${sign}${numFmtInt.format(Math.round(abs))} ₺`;
}

export function formatMarketCapUSD(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000_000_000) {
    return `${sign}$${numFmtTwo.format(abs / 1_000_000_000_000)} Tn`;
  }
  if (abs >= 1_000_000_000) {
    const mr = abs / 1_000_000_000;
    return `${sign}$${mr >= 100 ? numFmtInt.format(Math.round(mr)) : numFmtTwo.format(mr)} Mr`;
  }
  if (abs >= 1_000_000) {
    const mn = abs / 1_000_000;
    return `${sign}$${mn >= 100 ? numFmtInt.format(Math.round(mn)) : numFmtOne.format(mn)} Mn`;
  }
  return `${sign}$${numFmtInt.format(Math.round(abs))}`;
}

export function formatTimeTR(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Istanbul",
    }).format(d);
  } catch {
    return "";
  }
}
