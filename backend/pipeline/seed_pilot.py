from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models import Company, Disclosure, FinancialLine, FinancialRatio, IngestionLog
from pipeline.mapper import compute_ratios, compute_vertical_pcts
from pipeline.fetcher import recompute_yoy_for_ticker
from pipeline.seed_definitions import seed_line_definitions


PILOT_COMPANIES = [
    ("THYAO", "Türk Hava Yolları A.O.", "Ulaştırma", "standard", "8a69d03d3c47f717013c47f717840001"),
    ("TUPRS", "Tüpraş Türkiye Petrol Rafinerileri A.Ş.", "Enerji", "standard", "8a69d03d3c47f717013c47f717840002"),
    ("BIMAS", "BİM Birleşik Mağazalar A.Ş.", "Perakende & Gıda", "standard", "8a69d03d3c47f717013c47f717840003"),
    ("ASELS", "Aselsan Elektronik Sanayi ve Ticaret A.Ş.", "Teknoloji", "standard", "8a69d03d3c47f717013c47f717840004"),
    ("FROTO", "Ford Otomotiv Sanayi A.Ş.", "Otomotiv", "standard", "8a69d03d3c47f717013c47f717840005"),
    ("KCHOL", "Koç Holding A.Ş.", "Holding", "standard", "8a69d03d3c47f717013c47f717840006"),
    ("GARAN", "Türkiye Garanti Bankası A.Ş.", "Bankacılık", "bank", "8a69d03d3c47f717013c47f717840007"),
    ("AKBNK", "Akbank T.A.Ş.", "Bankacılık", "bank", "8a69d03d3c47f717013c47f717840008"),
    ("TURSG", "Türkiye Sigorta A.Ş.", "Sigorta", "insurance", "8a69d03d3c47f717013c47f717840009"),
]


def _build_standard_snapshot(base_rev_b: float, growth_idx: int, month: int) -> dict[str, dict[str, int]]:
    scale = (month / 12.0) * (1.0 + 0.38 * growth_idx) * 1_000_000_000
    rev = int(base_rev_b * scale)
    cos = -int(rev * 0.74)
    gp = rev + cos
    mkt = -int(rev * 0.06)
    adm = -int(rev * 0.03)
    rd = -int(rev * 0.015)
    op = gp + mkt + adm + rd
    ebitda = int(op * 1.24)
    fin_inc = int(rev * 0.03)
    fin_exp = -int(rev * 0.055)
    net_fin = fin_inc + fin_exp
    pbt = op + net_fin
    ni = int(pbt * 0.85)

    ta = int(base_rev_b * (1.0 + 0.38 * growth_idx) * 1.35 * 1_000_000_000)
    ca = int(ta * 0.42)
    nca = ta - ca
    tcl = -int(ta * 0.28)
    tncl = -int(ta * 0.26)
    eq = ta + tcl + tncl

    op_cf = int(ebitda * 0.92)
    capex = -int(rev * 0.09)
    inv_cf = capex - int(rev * 0.01)
    fin_cf = -int(rev * 0.03)
    fcf = op_cf + capex
    ending_cash = int(ta * 0.14)

    return {
        "income": {
            "revenue": rev,
            "cost_of_sales": cos,
            "gross_profit": gp,
            "marketing_expenses": mkt,
            "admin_expenses": adm,
            "rd_expenses": rd,
            "operating_profit": op,
            "ebitda": ebitda,
            "financial_income": fin_inc,
            "financial_expense": fin_exp,
            "net_financial_income": net_fin,
            "profit_before_tax": pbt,
            "tax_expense": ni - pbt,
            "net_income": ni,
        },
        "balance": {
            "cash_and_equivalents": ending_cash,
            "short_term_financial_investments": int(ca * 0.14),
            "trade_receivables": int(ca * 0.36),
            "inventories": int(ca * 0.24),
            "other_current_assets": int(ca * 0.12),
            "total_current_assets": ca,
            "long_term_financial_investments": int(nca * 0.08),
            "right_of_use_assets": int(nca * 0.12),
            "tangible_assets": int(nca * 0.72),
            "intangible_assets": int(nca * 0.14),
            "other_non_current_assets": int(nca * 0.06),
            "total_non_current_assets": nca,
            "total_assets": ta,
            "short_term_debt": -int(abs(tcl) * 0.32),
            "trade_payables": -int(abs(tcl) * 0.48),
            "short_term_deferred_income": -int(abs(tcl) * 0.10),
            "short_term_provisions": -int(abs(tcl) * 0.04),
            "other_current_liabilities": -int(abs(tcl) * 0.06),
            "total_current_liabilities": tcl,
            "long_term_debt": -int(abs(tncl) * 0.70),
            "long_term_provisions": -int(abs(tncl) * 0.10),
            "deferred_tax_liability": -int(abs(tncl) * 0.08),
            "long_term_deferred_income": -int(abs(tncl) * 0.06),
            "other_non_current_liabilities": -int(abs(tncl) * 0.06),
            "total_non_current_liabilities": tncl,
            "equity": eq,
            "paid_in_capital": int(eq * 0.05),
            "fx_translation_reserves": int(eq * 0.06),
            "restricted_reserves": int(eq * 0.07),
            "retained_earnings": int(eq * 0.52),
            "other_equity_items": int(eq * 0.15),
        },
        "cashflow": {
            "operating_cf": op_cf,
            "investing_cf": inv_cf,
            "capex": capex,
            "financing_cf": fin_cf,
            "free_cash_flow": fcf,
            "ending_cash": ending_cash,
        },
    }


def _build_bank_snapshot(base_ii_b: float, growth_idx: int, month: int) -> dict[str, dict[str, int]]:
    scale = (month / 12.0) * (1.0 + 0.44 * growth_idx) * 1_000_000_000
    ii = int(base_ii_b * scale)
    ie = -int(ii * 0.62)
    nii = ii + ie
    fee = int(ii * 0.20)
    trading = int(ii * 0.06)
    ecl = -int(ii * 0.09)
    opex = -int(ii * 0.21)
    ni = int((nii + fee + trading + ecl + opex) * 0.78)

    ta = int(base_ii_b * (1.0 + 0.40 * growth_idx) * 8.5 * 1_000_000_000)
    loans = int(ta * 0.58)
    deposits = -int(ta * 0.64)
    eq = int(ta * 0.12)
    return {
        "income": {
            "interest_income": ii,
            "interest_expense": ie,
            "net_interest_income": nii,
            "net_fee_income": fee,
            "trading_income": trading,
            "expected_credit_loss": ecl,
            "operating_expenses": opex,
            "net_income": ni,
        },
        "balance": {
            "cash_and_cb": int(ta * 0.16),
            "securities": int(ta * 0.20),
            "loans": loans,
            "total_assets": ta,
            "deposits": deposits,
            "borrowings": -int(ta * 0.14),
            "equity": eq,
        },
    }


def _build_insurance_snapshot(base_prem_b: float, growth_idx: int, month: int) -> dict[str, dict[str, int]]:
    scale = (month / 12.0) * (1.0 + 0.46 * growth_idx) * 1_000_000_000
    ep = int(base_prem_b * scale)
    te = -int(ep * 0.84)
    tb = ep + te
    inv = int(ep * 0.22)
    ni = int((tb + inv) * 0.75)

    ta = int(base_prem_b * (1.0 + 0.42 * growth_idx) * 1.9 * 1_000_000_000)
    return {
        "income": {
            "earned_premiums": ep,
            "technical_expenses": te,
            "technical_balance": tb,
            "investment_income": inv,
            "net_income": ni,
        },
        "balance": {
            "cash_and_investments": int(ta * 0.72),
            "technical_provisions": -int(ta * 0.62),
            "total_assets": ta,
            "equity": int(ta * 0.26),
        },
    }


def seed_pilot_data(db: Session) -> int:
    """Offline realistic seed script for development/testing ONLY."""
    seed_line_definitions(db)
    bases = {
        "THYAO": 180.0,
        "TUPRS": 240.0,
        "BIMAS": 110.0,
        "ASELS": 28.0,
        "FROTO": 125.0,
        "KCHOL": 480.0,
        "GARAN": 95.0,
        "AKBNK": 82.0,
        "TURSG": 18.0,
    }
    inserted = 0
    for ticker, name, sector, tpl, kap_oid in PILOT_COMPANIES:
        comp = db.get(Company, ticker)
        if comp is None:
            comp = Company(
                ticker=ticker,
                name=name,
                sector=sector,
                template_type=tpl,
                kap_oid=kap_oid,
                is_active=True,
            )
            db.add(comp)
            db.flush()

        for y_idx, year in enumerate((2021, 2022, 2023, 2024, 2025)):
            for month in (3, 6, 9, 12):
                disc_id = f"PILOT-{ticker}-{year}{month:02d}"
                if db.query(Disclosure).filter_by(kap_disclosure_id=disc_id).first():
                    continue
                if tpl == "standard":
                    mapped = _build_standard_snapshot(bases[ticker], y_idx, month)
                elif tpl == "bank":
                    mapped = _build_bank_snapshot(bases[ticker], y_idx, month)
                else:
                    mapped = _build_insurance_snapshot(bases[ticker], y_idx, month)

                pub = datetime(year + (1 if month == 12 else 0), 3 if month == 12 else month + 2, 10, 18, 0, tzinfo=timezone.utc)
                disc = Disclosure(
                    ticker=ticker,
                    period_year=year,
                    period_month=month,
                    period_code=f"{year}/{month:02d}",
                    kap_disclosure_id=disc_id,
                    kap_url=f"https://www.kap.org.tr/tr/sirket-bilgileri/ozet/{kap_oid}",
                    published_at=pub,
                    is_latest_version=True,
                    tms29_applied=(tpl == "standard" and (year > 2023 or (year == 2023 and month == 12))),
                    raw_hash=f"{disc_id:0<64}"[:64],
                )
                db.add(disc)
                db.flush()
                vpcts = compute_vertical_pcts(tpl, mapped)
                for stmt_name, lines in mapped.items():
                    for code, amount in lines.items():
                        db.add(
                            FinancialLine(
                                disclosure_id=disc.id,
                                statement_type=stmt_name,
                                line_code=code,
                                amount_tl=amount,
                                vertical_pct=vpcts.get(stmt_name, {}).get(code),
                            )
                        )
                for rc, rv in compute_ratios(tpl, mapped, month).items():
                    db.add(FinancialRatio(disclosure_id=disc.id, ratio_code=rc, value=rv))
                inserted += 1

        recompute_yoy_for_ticker(db, ticker)
        db.add(
            IngestionLog(
                ticker=ticker,
                period_code="2025/12",
                status="ok",
                message="Pilot seed verisi yüklendi.",
            )
        )
        db.commit()
    return inserted
