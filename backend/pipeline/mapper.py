from __future__ import annotations

import re
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

from pipeline.seed_definitions import load_taxonomy


def normalize_tr(text: str) -> str:
    """Turkish-safe normalization for financial statement line matching."""
    if not text:
        return ""
    s = text.replace("İ", "i").replace("I", "ı").lower()
    s = s.replace("â", "a").replace("î", "i").replace("û", "u")
    s = s.replace("(-)", "").replace("(+)", "")
    s = re.sub(r"\s+", " ", s)
    return s.strip(" .:-–—")


def _safe_div_pct(num: Optional[int], den: Optional[int]) -> Optional[Decimal]:
    if num is None or den is None or den == 0:
        return None
    val = (Decimal(num) / Decimal(abs(den))) * Decimal(100)
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_yoy_pct(current: Optional[int], prior: Optional[int]) -> Optional[Decimal]:
    if current is None or prior is None or prior == 0:
        return None
    val = ((Decimal(current) - Decimal(prior)) / Decimal(abs(prior))) * Decimal(100)
    # Cap extreme outlier percentages caused by near-zero bases so NUMERIC(10,2) never overflows
    if val > Decimal("9999999.99"):
        val = Decimal("9999999.99")
    elif val < Decimal("-9999999.99"):
        val = Decimal("-9999999.99")
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _match_alias(normalized_label: str, aliases: list[str]) -> bool:
    for alias in aliases:
        na = normalize_tr(alias)
        if not na:
            continue
        if normalized_label == na:
            return True
    return False


def _match_alias_contains(normalized_label: str, aliases: list[str]) -> bool:
    for alias in aliases:
        na = normalize_tr(alias)
        if not na or len(na) < 5:
            continue
        if na in normalized_label:
            return True
    return False


def map_raw_statement(
    template_type: str,
    raw_rows: list[dict[str, Any]],
) -> dict[str, dict[str, int]]:
    """Map raw statement rows ({itemCode, itemDescTr, section, amount}) to canonical line_codes.

    `section` is an optional hint: 'income' | 'balance' | 'cashflow' | None.
    When `section` is present, matching stays strictly within that statement section
    so identically named rows (e.g. 'Finansal Borçlar' in short vs long term) don't collide.
    """
    taxonomy = load_taxonomy()
    tpl = taxonomy["templates"][template_type]
    result: dict[str, dict[str, int]] = {stmt: {} for stmt in tpl["statements"].keys()}
    helpers: dict[str, int] = {}

    # Pre-normalize rows
    norm_rows: list[dict[str, Any]] = []
    for row in raw_rows:
        amt = row.get("amount")
        if amt is None:
            continue
        try:
            amt_int = int(round(float(amt)))
        except (TypeError, ValueError):
            continue
        norm_rows.append(
            {
                "label": normalize_tr(str(row.get("itemDescTr") or "")),
                "code": str(row.get("itemCode") or "").strip(),
                "section": row.get("section"),
                "sub_section": row.get("sub_section"),  # 'current_liab' | 'non_current_liab' | None
                "amount": amt_int,
            }
        )

    # First pass: exact normalized match; second pass: substring match for missing lines
    for stmt_name, stmt_cfg in tpl["statements"].items():
        # Filter candidates by section if any row specifies sections
        has_sections = any(r["section"] is not None for r in norm_rows)
        candidates = (
            [r for r in norm_rows if r["section"] == stmt_name or r["section"] is None]
            if has_sections
            else norm_rows
        )

        for line in stmt_cfg["lines"]:
            if line.get("derived"):
                continue
            code = line["code"]
            aliases = line.get("aliases", [])
            if not aliases:
                continue

            # Guard short-term vs long-term debt when sub_section hint is available
            scoped = candidates
            if code in (
                "short_term_debt",
                "trade_payables",
                "short_term_deferred_income",
                "short_term_provisions",
                "other_current_liabilities",
            ) and any(
                r["sub_section"] in ("current_liab", "non_current_liab") for r in candidates
            ):
                scoped = [r for r in candidates if r["sub_section"] in ("current_liab", None)]
            elif code in (
                "long_term_debt",
                "long_term_provisions",
                "deferred_tax_liability",
                "long_term_deferred_income",
                "other_non_current_liabilities",
            ) and any(
                r["sub_section"] in ("current_liab", "non_current_liab") for r in candidates
            ):
                scoped = [r for r in candidates if r["sub_section"] in ("non_current_liab", None)]
            elif code in (
                "cash_and_equivalents",
                "short_term_financial_investments",
                "trade_receivables",
                "inventories",
                "other_current_assets",
            ) and any(
                r["sub_section"] in ("current_asset", "non_current_asset") for r in candidates
            ):
                scoped = [r for r in candidates if r["sub_section"] in ("current_asset", None)]
            elif code in (
                "long_term_financial_investments",
                "right_of_use_assets",
                "tangible_assets",
                "intangible_assets",
                "other_non_current_assets",
            ) and any(
                r["sub_section"] in ("current_asset", "non_current_asset") for r in candidates
            ):
                scoped = [r for r in candidates if r["sub_section"] in ("non_current_asset", None)]

            matched: Optional[int] = None
            for alias in aliases:
                na = normalize_tr(alias)
                if not na:
                    continue
                for r in scoped:
                    if r["label"] == na:
                        matched = r["amount"]
                        break
                if matched is not None:
                    break

            if matched is None:
                for alias in aliases:
                    na = normalize_tr(alias)
                    if not na or len(na) < 8:
                        continue
                    for r in scoped:
                        if na in r["label"]:
                            matched = r["amount"]
                            break
                    if matched is not None:
                        break

            if matched is not None:
                result[stmt_name][code] = matched

        # Match helper rows across ALL sections (e.g. depreciation often lives in cashflow 4*)
        helper_cfg = stmt_cfg.get("helpers", {})
        for helper_name, aliases in helper_cfg.items():
            matched_val: Optional[int] = None
            for alias in aliases:
                na = normalize_tr(alias)
                for r in norm_rows:
                    if r["label"] == na:
                        matched_val = r["amount"]
                        break
                if matched_val is not None:
                    break
            if matched_val is None:
                for alias in aliases:
                    na = normalize_tr(alias)
                    if len(na) < 6:
                        continue
                    for r in norm_rows:
                        if na in r["label"]:
                            matched_val = r["amount"]
                            break
                    if matched_val is not None:
                        break
            if matched_val is not None:
                helpers[helper_name] = matched_val

    # Derived calculations per template
    if template_type == "standard":
        inc = result["income"]
        bal = result["balance"]
        cf = result["cashflow"]

        if "revenue" in inc and "cost_of_sales" in inc and "gross_profit" not in inc:
            inc["gross_profit"] = inc["revenue"] - abs(inc["cost_of_sales"])

        # Normalize negative presentation lines consistently
        for neg_key in ("cost_of_sales", "marketing_expenses", "admin_expenses", "rd_expenses", "investment_expense"):
            if neg_key in inc and inc[neg_key] > 0:
                inc[neg_key] = -inc[neg_key]

        if "net_investment_income" not in inc:
            ii = inc.get("investment_income")
            ie = inc.get("investment_expense")
            em = inc.get("equity_method_income")
            if ii is not None or ie is not None or em is not None:
                inc["net_investment_income"] = (ii or 0) + (ie or 0) + (em or 0)

        if "net_financial_income" not in inc:
            fi = inc.get("financial_income", helpers.get("financial_income"))
            fe = inc.get("financial_expense", helpers.get("financial_expense"))
            if fi is not None or fe is not None:
                inc["net_financial_income"] = (fi or 0) + (fe or 0)

        if "ebitda" not in inc and "operating_profit" in inc:
            da = helpers.get("depreciation_amortization")
            if da is not None:
                inc["ebitda"] = inc["operating_profit"] + abs(da)
            else:
                inc["ebitda"] = inc["operating_profit"]

        if "total_assets" not in bal:
            ca = bal.get("total_current_assets")
            nca = bal.get("total_non_current_assets")
            if ca is not None and nca is not None:
                bal["total_assets"] = ca + nca

        if "capex" in cf and cf["capex"] > 0:
            cf["capex"] = -cf["capex"]

        if "free_cash_flow" not in cf and "operating_cf" in cf:
            capex = cf.get("capex", 0)
            cf["free_cash_flow"] = cf["operating_cf"] - abs(capex)

    elif template_type == "bank":
        inc = result["income"]
        for neg_key in ("interest_expense", "expected_credit_loss", "operating_expenses"):
            if neg_key in inc and inc[neg_key] > 0:
                inc[neg_key] = -inc[neg_key]
        if (
            "net_interest_income" not in inc
            and "interest_income" in inc
            and "interest_expense" in inc
        ):
            inc["net_interest_income"] = inc["interest_income"] - abs(inc["interest_expense"])

    elif template_type == "insurance":
        inc = result["income"]
        if "technical_expenses" in inc and inc["technical_expenses"] > 0:
            inc["technical_expenses"] = -inc["technical_expenses"]
        if (
            "technical_balance" not in inc
            and "earned_premiums" in inc
            and "technical_expenses" in inc
        ):
            inc["technical_balance"] = inc["earned_premiums"] - abs(inc["technical_expenses"])

    return result


def compute_vertical_pcts(
    template_type: str,
    mapped: dict[str, dict[str, int]],
) -> dict[str, dict[str, Optional[Decimal]]]:
    taxonomy = load_taxonomy()
    tpl = taxonomy["templates"][template_type]
    out: dict[str, dict[str, Optional[Decimal]]] = {}

    for stmt_name, stmt_cfg in tpl["statements"].items():
        lines = mapped.get(stmt_name, {})
        base_code = stmt_cfg.get("bar_base_code")
        if base_code and base_code in lines and lines[base_code] != 0:
            base_val = abs(lines[base_code])
        elif lines:
            base_val = max(abs(v) for v in lines.values()) or None
        else:
            base_val = None

        out[stmt_name] = {}
        for code, amount in lines.items():
            if base_val is None or base_val == 0:
                out[stmt_name][code] = None
            elif code == base_code:
                out[stmt_name][code] = Decimal("100.00")
            else:
                val = (Decimal(abs(amount)) / Decimal(base_val)) * Decimal(100)
                if val > Decimal("99999.99"):
                    val = Decimal("99999.99")
                out[stmt_name][code] = val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return out


def compute_ratios(
    template_type: str,
    mapped: dict[str, dict[str, int]],
    period_month: int,
) -> dict[str, Optional[Decimal]]:
    """Compute statement-derived financial ratios (no market price)."""
    ratios: dict[str, Optional[Decimal]] = {}
    inc = mapped.get("income", {})
    bal = mapped.get("balance", {})

    annualize_factor = Decimal(12) / Decimal(period_month) if period_month in (3, 6, 9, 12) else Decimal(1)

    def _pct(num: Optional[int], den: Optional[int], annualize: bool = False) -> Optional[Decimal]:
        if num is None or den is None or den == 0:
            return None
        val = (Decimal(num) * (annualize_factor if annualize else Decimal(1))) / Decimal(den) * Decimal(100)
        return _clamp_ratio(val)

    def _ratio(num: Optional[int], den: Optional[int]) -> Optional[Decimal]:
        if num is None or den is None or den == 0:
            return None
        return _clamp_ratio(Decimal(num) / Decimal(den))

    def _clamp_ratio(val: Decimal) -> Decimal:
        if val > Decimal("99999.9999"):
            val = Decimal("99999.9999")
        elif val < Decimal("-99999.9999"):
            val = Decimal("-99999.9999")
        return val.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)

    if template_type == "standard":
        cf = mapped.get("cashflow", {})
        rev = inc.get("revenue")
        ca = bal.get("total_current_assets")
        tcl = bal.get("total_current_liabilities")
        tncl = bal.get("total_non_current_liabilities")
        ta = bal.get("total_assets")
        cash = bal.get("cash_and_equivalents")
        ebitda = inc.get("ebitda")
        ni = inc.get("net_income")

        ratios["gross_margin"] = _pct(inc.get("gross_profit"), rev)
        if "cost_of_sales" in inc and rev and rev > 0:
            ratios["cost_to_revenue"] = _pct(abs(inc["cost_of_sales"]), rev)
        else:
            ratios["cost_to_revenue"] = None
        ratios["ebitda_margin"] = _pct(ebitda, rev)
        ratios["operating_margin"] = _pct(inc.get("operating_profit"), rev)
        ratios["net_margin"] = _pct(ni, rev)
        ratios["roe"] = _pct(ni, bal.get("equity"), annualize=True)
        ratios["roa"] = _pct(ni, ta, annualize=True)

        if ca is not None and tcl:
            ratios["current_ratio"] = _ratio(ca, abs(tcl))
            if "inventories" in bal:
                ratios["quick_ratio"] = _ratio(ca - abs(bal["inventories"]), abs(tcl))
            elif "cash_and_equivalents" in bal or "trade_receivables" in bal:
                liquid = abs(bal.get("cash_and_equivalents", 0)) + abs(
                    bal.get("trade_receivables", 0)
                )
                ratios["quick_ratio"] = _ratio(liquid, abs(tcl))
            else:
                ratios["quick_ratio"] = None
        else:
            ratios["current_ratio"] = None
            ratios["quick_ratio"] = None

        ratios["cash_ratio"] = _ratio(cash, abs(tcl)) if tcl else None

        st_debt = abs(bal.get("short_term_debt", 0))
        lt_debt = abs(bal.get("long_term_debt", 0))
        if ("short_term_debt" in bal or "long_term_debt" in bal) and cash is not None:
            net_debt = (st_debt + lt_debt) - cash
            # Store net_debt in millions of TL so NUMERIC(10,4) never overflows
            ratios["net_debt"] = _clamp_ratio(Decimal(net_debt) / Decimal(1_000_000))
            if bal.get("equity"):
                ratios["net_debt_to_equity"] = _ratio(net_debt, bal["equity"])
            else:
                ratios["net_debt_to_equity"] = None
            if ebitda is not None and ebitda > 0:
                ratios["net_debt_to_ebitda"] = _clamp_ratio(
                    Decimal(net_debt) / (Decimal(ebitda) * annualize_factor)
                )
            else:
                ratios["net_debt_to_ebitda"] = None
        else:
            ratios["net_debt"] = None
            ratios["net_debt_to_equity"] = None
            ratios["net_debt_to_ebitda"] = None

        if ta and (tcl is not None or tncl is not None):
            ratios["leverage_ratio"] = _pct(abs(tcl or 0) + abs(tncl or 0), ta)
        else:
            ratios["leverage_ratio"] = None

        ratios["equity_ratio"] = _pct(bal.get("equity"), ta) if ta else None
        ratios["fcf_margin"] = _pct(cf.get("free_cash_flow"), rev) if rev and rev > 0 else None
        if ni and ni > 0 and cf.get("operating_cf") is not None:
            ratios["cash_conversion"] = _pct(cf.get("operating_cf"), ni)
        else:
            ratios["cash_conversion"] = None
        if rev is not None and ta:
            ratios["asset_turnover"] = _clamp_ratio((Decimal(rev) * annualize_factor) / Decimal(ta))
        else:
            ratios["asset_turnover"] = None

    elif template_type == "bank":
        deposits = bal.get("deposits")
        ta = bal.get("total_assets")
        eq = bal.get("equity")
        ii = inc.get("interest_income")
        ratios["loans_to_deposits"] = (
            _pct(bal.get("loans"), abs(deposits)) if deposits else None
        )
        ratios["net_interest_share"] = _pct(inc.get("net_interest_income"), ii)
        ratios["net_margin"] = _pct(inc.get("net_income"), ii)
        if ta and eq is not None:
            ratios["leverage_ratio"] = _pct(ta - eq, ta)
        else:
            ratios["leverage_ratio"] = None
        ratios["equity_ratio"] = _pct(eq, ta) if ta else None
        ratios["roe"] = _pct(inc.get("net_income"), eq, annualize=True)
        ratios["roa"] = _pct(inc.get("net_income"), ta, annualize=True)

    elif template_type == "insurance":
        ep = inc.get("earned_premiums")
        ratios["technical_margin"] = _pct(inc.get("technical_balance"), ep)
        if "technical_expenses" in inc and ep:
            ratios["claims_ratio"] = _pct(abs(inc["technical_expenses"]), ep)
        else:
            ratios["claims_ratio"] = None
        ratios["net_margin"] = _pct(inc.get("net_income"), ep)
        ratios["equity_ratio"] = _pct(bal.get("equity"), bal.get("total_assets"))
        ratios["roe"] = _pct(inc.get("net_income"), bal.get("equity"), annualize=True)
        ratios["roa"] = _pct(inc.get("net_income"), bal.get("total_assets"), annualize=True)

    return ratios
