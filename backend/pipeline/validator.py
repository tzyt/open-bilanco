from __future__ import annotations

from dataclasses import dataclass
from typing import Optional


@dataclass
class ValidationResult:
    status: str  # 'ok' | 'warning' | 'error'
    messages: list[str]


def _within_tolerance(expected: int, actual: int, rel_tol: float = 0.02, abs_tol: int = 2_000_000) -> bool:
    diff = abs(expected - actual)
    limit = max(abs_tol, int(abs(expected) * rel_tol))
    return diff <= limit


def validate_statement(
    template_type: str,
    mapped: dict[str, dict[str, int]],
) -> ValidationResult:
    warnings: list[str] = []
    errors: list[str] = []

    inc = mapped.get("income", {})
    bal = mapped.get("balance", {})

    if not inc and not bal:
        return ValidationResult(status="error", messages=["Boş mali tablo: hiçbir kanonik kalem eşleşmedi."])

    if template_type == "standard":
        rev = inc.get("revenue")
        cos = inc.get("cost_of_sales")
        gp = inc.get("gross_profit")
        if rev is not None and cos is not None and gp is not None:
            expected_gp = rev - abs(cos)
            if not _within_tolerance(expected_gp, gp):
                warnings.append(
                    f"Brüt kâr tutarlılık uyarısı: beklenen={expected_gp:,}, bulunan={gp:,}"
                )

        ta = bal.get("total_assets")
        tcl = bal.get("total_current_liabilities")
        tncl = bal.get("total_non_current_liabilities")
        eq = bal.get("equity")
        if ta is not None and tcl is not None and tncl is not None and eq is not None:
            # Note: equity may be parent-only while total_assets includes non-controlling interests
            rhs = abs(tcl) + abs(tncl) + eq
            if not _within_tolerance(ta, rhs, rel_tol=0.10):
                warnings.append(
                    f"Bilanço denklik uyarısı: aktif={ta:,}, pasif+özkaynak={rhs:,}"
                )

        if "revenue" not in inc and "net_income" not in inc:
            warnings.append("Gelir tablosunda satışlar ve net kâr bulunamadı.")

    elif template_type == "bank":
        ii = inc.get("interest_income")
        ie = inc.get("interest_expense")
        nii = inc.get("net_interest_income")
        if ii is not None and ie is not None and nii is not None:
            expected_nii = ii - abs(ie)
            if not _within_tolerance(expected_nii, nii):
                warnings.append(
                    f"Net faiz geliri uyarısı: beklenen={expected_nii:,}, bulunan={nii:,}"
                )
        if "total_assets" not in bal:
            warnings.append("Banka bilançosunda toplam aktifler bulunamadı.")

    elif template_type == "insurance":
        if "net_income" not in inc:
            warnings.append("Sigorta gelir tablosunda net dönem kârı bulunamadı.")
        if "total_assets" not in bal:
            warnings.append("Sigorta bilançosunda toplam aktifler bulunamadı.")

    if errors:
        return ValidationResult(status="error", messages=errors + warnings)
    if warnings:
        return ValidationResult(status="warning", messages=warnings)
    return ValidationResult(status="ok", messages=["Tüm muhasebe denklik kontrolleri geçti."])
