from __future__ import annotations

from decimal import Decimal

from pipeline.fetcher import classify_template, infer_section_from_isyatirim_code, parse_kap_index_members
from pipeline.mapper import (
    compute_ratios,
    compute_vertical_pcts,
    compute_yoy_pct,
    map_raw_statement,
    normalize_tr,
)
from pipeline.validator import validate_statement


def test_turkish_normalization() -> None:
    assert normalize_tr("İMALAT SANAYİ") == "imalat sanayi"
    assert normalize_tr("Satışların Maliyeti (-)") == "satışların maliyeti"
    assert normalize_tr("  Brüt   Kâr  ") == "brüt kar"


def test_template_classification() -> None:
    assert classify_template("GARAN", "Bankacılık") == "bank"
    assert classify_template("TURSG", "Sigorta") == "insurance"
    assert classify_template("THYAO", "Ulaştırma") == "standard"


def test_isyatirim_section_inference() -> None:
    assert infer_section_from_isyatirim_code("1A", "standard") == ("balance", None)
    assert infer_section_from_isyatirim_code("1AB", "standard") == ("balance", "current_asset")
    assert infer_section_from_isyatirim_code("1AH", "standard") == ("balance", "current_asset")
    assert infer_section_from_isyatirim_code("1AK", "standard") == ("balance", "non_current_asset")
    assert infer_section_from_isyatirim_code("1BC", "standard") == ("balance", "non_current_asset")
    assert infer_section_from_isyatirim_code("2AA", "standard") == ("balance", "current_liab")
    assert infer_section_from_isyatirim_code("2BA", "standard") == ("balance", "non_current_liab")
    assert infer_section_from_isyatirim_code("3C", "standard") == ("income", None)
    assert infer_section_from_isyatirim_code("4B", "standard") == ("cashflow", None)


def test_standard_mapping_vertical_and_validation() -> None:
    raw = [
        {"itemCode": "3C", "itemDescTr": "Satış Gelirleri", "section": "income", "amount": 1000_000_000},
        {"itemCode": "3CA", "itemDescTr": "Satışların Maliyeti (-)", "section": "income", "amount": -700_000_000},
        {"itemCode": "3CB", "itemDescTr": "Brüt Kar (Zarar)", "section": "income", "amount": 300_000_000},
        {"itemCode": "3D", "itemDescTr": "Esas Faaliyet Karı (Zararı)", "section": "income", "amount": 180_000_000},
        {"itemCode": "3HA", "itemDescTr": "Yatırım Faaliyetlerinden Gelirler", "section": "income", "amount": 18_000_000},
        {"itemCode": "3HAA", "itemDescTr": "Yatırım Faaliyetlerinden Giderler (-)", "section": "income", "amount": -3_000_000},
        {"itemCode": "3HAC", "itemDescTr": "Özkaynak Yöntemiyle Değerlenen Yatırımların Kar/Zararlarındaki Paylar", "section": "income", "amount": 5_000_000},
        {"itemCode": "3HB", "itemDescTr": "(Esas Faaliyet Dışı) Finansal Gelirler", "section": "income", "amount": 25_000_000},
        {"itemCode": "3HC", "itemDescTr": "(Esas Faaliyet Dışı) Finansal Giderler (-)", "section": "income", "amount": -40_000_000},
        {"itemCode": "3IA", "itemDescTr": "Sürdürülen Faaliyetler Vergi Geliri (Gideri)", "section": "income", "amount": -30_000_000},
        {"itemCode": "3Z", "itemDescTr": "Ana Ortaklık Payları", "section": "income", "amount": 120_000_000},
        {"itemCode": "4A", "itemDescTr": "Amortisman Giderleri", "section": "cashflow", "amount": 40_000_000},
        {"itemCode": "1A", "itemDescTr": "Nakit ve Nakit Benzerleri", "section": "balance", "amount": 200_000_000},
        {"itemCode": "1AB", "itemDescTr": "Finansal Yatırımlar", "section": "balance", "sub_section": "current_asset", "amount": 110_000_000},
        {"itemCode": "1AH", "itemDescTr": "Diğer Dönen Varlıklar", "section": "balance", "sub_section": "current_asset", "amount": 40_000_000},
        {"itemCode": "1BC", "itemDescTr": "Finansal Yatırımlar", "section": "balance", "sub_section": "non_current_asset", "amount": 900_000_000},
        {"itemCode": "1BFAA", "itemDescTr": "Kullanım Hakkı Varlıkları", "section": "balance", "sub_section": "non_current_asset", "amount": 250_000_000},
        {"itemCode": "1BK", "itemDescTr": "Diğer Duran Varlıklar", "section": "balance", "sub_section": "non_current_asset", "amount": 50_000_000},
        {"itemCode": "1Z", "itemDescTr": "Toplam Dönen Varlıklar", "section": "balance", "amount": 500_000_000},
        {"itemCode": "1ZZ", "itemDescTr": "Toplam Varlıklar", "section": "balance", "amount": 1200_000_000},
        {"itemCode": "2AA", "itemDescTr": "Finansal Borçlar", "section": "balance", "sub_section": "current_liab", "amount": 150_000_000},
        {"itemCode": "2AAGCA", "itemDescTr": "Ertelenmiş Gelirler (Müşteri Söz. Doğan Yük. Dış.Kal.)", "section": "balance", "sub_section": "current_liab", "amount": 35_000_000},
        {"itemCode": "2AAGE", "itemDescTr": "Borç Karşılıkları", "section": "balance", "sub_section": "current_liab", "amount": 15_000_000},
        {"itemCode": "2AAGF", "itemDescTr": "Diğer Kısa Vadeli Yükümlülükler", "section": "balance", "sub_section": "current_liab", "amount": 20_000_000},
        {"itemCode": "2AZ", "itemDescTr": "Toplam Kısa Vadeli Yükümlülükler", "section": "balance", "sub_section": "current_liab", "amount": 300_000_000},
        {"itemCode": "2BA", "itemDescTr": "Finansal Borçlar", "section": "balance", "sub_section": "non_current_liab", "amount": 250_000_000},
        {"itemCode": "2BDA", "itemDescTr": "Ertelenmiş Gelirler (Müşteri Söz.Doğan Yük. Dış.Kal.)", "section": "balance", "sub_section": "non_current_liab", "amount": 12_000_000},
        {"itemCode": "2BE", "itemDescTr": "Uzun vadeli karşılıklar", "section": "balance", "sub_section": "non_current_liab", "amount": 18_000_000},
        {"itemCode": "2BG", "itemDescTr": "Ertelenmiş Vergi Yükümlülüğü", "section": "balance", "sub_section": "non_current_liab", "amount": 14_000_000},
        {"itemCode": "2BH", "itemDescTr": "Diğer Uzun Vadeli Yükümlülükler", "section": "balance", "sub_section": "non_current_liab", "amount": 6_000_000},
        {"itemCode": "2BC", "itemDescTr": "Borç Karşılıkları", "section": "balance", "sub_section": "non_current_liab", "amount": 95_000_000},
        {"itemCode": "2BZ", "itemDescTr": "Toplam Uzun Vadeli Yükümlülükler", "section": "balance", "sub_section": "non_current_liab", "amount": 300_000_000},
        {"itemCode": "2O", "itemDescTr": "Ana Ortaklığa Ait Özkaynaklar", "section": "balance", "amount": 600_000_000},
        {"itemCode": "2OA", "itemDescTr": "Ödenmiş Sermaye", "section": "balance", "amount": 50_000_000},
        {"itemCode": "2OCC", "itemDescTr": "Yabancı Para Çevrim Farkları", "section": "balance", "amount": -10_000_000},
        {"itemCode": "2OCD", "itemDescTr": "Kardan Ayrılan Kısıtlanmış Yedekler", "section": "balance", "amount": 30_000_000},
        {"itemCode": "2OCE", "itemDescTr": "Geçmiş Yıllar Kar/Zararları", "section": "balance", "amount": 310_000_000},
        {"itemCode": "2OD", "itemDescTr": "Diğer Özsermaye Kalemleri", "section": "balance", "amount": 100_000_000},
    ]
    mapped = map_raw_statement("standard", raw)
    assert mapped["income"]["revenue"] == 1000_000_000
    assert mapped["income"]["cost_of_sales"] == -700_000_000
    assert mapped["income"]["gross_profit"] == 300_000_000
    assert mapped["income"]["ebitda"] == 220_000_000
    assert mapped["income"]["investment_income"] == 18_000_000
    assert mapped["income"]["investment_expense"] == -3_000_000
    assert mapped["income"]["equity_method_income"] == 5_000_000
    assert mapped["income"]["net_investment_income"] == 20_000_000
    assert mapped["income"]["financial_income"] == 25_000_000
    assert mapped["income"]["financial_expense"] == -40_000_000
    assert mapped["income"]["net_financial_income"] == -15_000_000
    assert mapped["income"]["tax_expense"] == -30_000_000
    assert mapped["balance"]["short_term_financial_investments"] == 110_000_000
    assert mapped["balance"]["other_current_assets"] == 40_000_000
    assert mapped["balance"]["long_term_financial_investments"] == 900_000_000
    assert mapped["balance"]["right_of_use_assets"] == 250_000_000
    assert mapped["balance"]["other_non_current_assets"] == 50_000_000
    assert mapped["balance"]["short_term_debt"] == 150_000_000
    assert mapped["balance"]["short_term_deferred_income"] == 35_000_000
    assert mapped["balance"]["short_term_provisions"] == 15_000_000
    assert mapped["balance"]["other_current_liabilities"] == 20_000_000
    assert mapped["balance"]["long_term_debt"] == 250_000_000
    assert mapped["balance"]["long_term_provisions"] == 18_000_000
    assert mapped["balance"]["deferred_tax_liability"] == 14_000_000
    assert mapped["balance"]["long_term_deferred_income"] == 12_000_000
    assert mapped["balance"]["other_non_current_liabilities"] == 6_000_000
    assert mapped["balance"]["paid_in_capital"] == 50_000_000
    assert mapped["balance"]["fx_translation_reserves"] == -10_000_000
    assert mapped["balance"]["restricted_reserves"] == 30_000_000
    assert mapped["balance"]["retained_earnings"] == 310_000_000
    assert mapped["balance"]["other_equity_items"] == 100_000_000

    vpcts = compute_vertical_pcts("standard", mapped)
    assert vpcts["income"]["revenue"] == Decimal("100.00")
    assert vpcts["income"]["cost_of_sales"] == Decimal("70.00")
    assert vpcts["income"]["gross_profit"] == Decimal("30.00")
    assert vpcts["balance"]["total_assets"] == Decimal("100.00")
    assert vpcts["balance"]["equity"] == Decimal("50.00")

    ratios = compute_ratios("standard", mapped, 12)
    assert ratios["gross_margin"] == Decimal("30.0000")
    assert ratios["cost_to_revenue"] == Decimal("70.0000")
    assert ratios["net_margin"] == Decimal("12.0000")
    assert ratios["roe"] == Decimal("20.0000")
    assert ratios["roa"] == Decimal("10.0000")
    assert ratios["current_ratio"] == Decimal("1.6667")
    assert ratios["quick_ratio"] == Decimal("0.6667")
    assert ratios["cash_ratio"] == Decimal("0.6667")
    assert ratios["net_debt"] == Decimal("200.0000")  # (150 + 250 - 200) million TL
    assert ratios["net_debt_to_ebitda"] == Decimal("0.9091")
    assert ratios["equity_ratio"] == Decimal("50.0000")
    assert ratios["asset_turnover"] == Decimal("0.8333")

    validation = validate_statement("standard", mapped)
    assert validation.status == "ok"


def test_negative_liability_and_deposit_signs_and_cashflow_ratios() -> None:
    std_mapped = {
        "income": {
            "revenue": 1000,
            "cost_of_sales": -700,
            "ebitda": 200,
            "net_income": 100,
        },
        "balance": {
            "cash_and_equivalents": 120,
            "trade_receivables": 180,
            "inventories": 100,
            "total_current_assets": 400,
            "total_assets": 1000,
            "short_term_debt": -150,
            "total_current_liabilities": -250,
            "long_term_debt": -170,
            "total_non_current_liabilities": -250,
            "equity": 500,
        },
        "cashflow": {
            "operating_cf": 150,
            "free_cash_flow": 80,
        },
    }
    std_ratios = compute_ratios("standard", std_mapped, 12)
    assert std_ratios["current_ratio"] == Decimal("1.6000")
    assert std_ratios["quick_ratio"] == Decimal("1.2000")
    assert std_ratios["cash_ratio"] == Decimal("0.4800")
    assert std_ratios["cost_to_revenue"] == Decimal("70.0000")
    assert std_ratios["net_debt_to_ebitda"] == Decimal("1.0000")
    assert std_ratios["fcf_margin"] == Decimal("8.0000")
    assert std_ratios["cash_conversion"] == Decimal("150.0000")
    assert std_ratios["equity_ratio"] == Decimal("50.0000")
    assert std_ratios["asset_turnover"] == Decimal("1.0000")

    bank_mapped = {
        "income": {
            "interest_income": 500,
            "net_interest_income": 200,
            "net_income": 100,
        },
        "balance": {
            "loans": 600,
            "deposits": -800,
            "total_assets": 1000,
            "equity": 150,
        },
    }
    bank_ratios = compute_ratios("bank", bank_mapped, 12)
    assert bank_ratios["loans_to_deposits"] == Decimal("75.0000")
    assert bank_ratios["net_margin"] == Decimal("20.0000")
    assert bank_ratios["equity_ratio"] == Decimal("15.0000")

    ins_mapped = {
        "income": {
            "earned_premiums": 400,
            "technical_expenses": -320,
            "technical_balance": 80,
            "net_income": 60,
        },
        "balance": {
            "total_assets": 1000,
            "equity": 250,
        },
    }
    ins_ratios = compute_ratios("insurance", ins_mapped, 12)
    assert ins_ratios["claims_ratio"] == Decimal("80.0000")
    assert ins_ratios["net_margin"] == Decimal("15.0000")
    assert ins_ratios["equity_ratio"] == Decimal("25.0000")


def test_yoy_computation() -> None:
    assert compute_yoy_pct(150, 100) == Decimal("50.00")
    assert compute_yoy_pct(80, 100) == Decimal("-20.00")
    assert compute_yoy_pct(100, 0) is None
    assert compute_yoy_pct(100, None) is None


def test_parse_kap_index_members() -> None:
    sample_html = (
        r'prefix {\"initialData\":[{\"code\":\"XU100\",\"content\":'
        r'[{\"stockCode\":\"THYAO\",\"title\":\"TÜRK HAVA YOLLARI A.O.\",\"mkkMemberOid\":\"oid-1\"},'
        r'{\"stockCode\":\"AKBNK\",\"title\":\"AKBANK T.A.Ş.\",\"mkkMemberOid\":\"oid-2\"}]},'
        r'{\"code\":\"XU030\",\"content\":[]}],\"tail\":\"ok\"}'
    )
    members = parse_kap_index_members(sample_html, "XU100")
    assert len(members) == 2
    assert members[0] == {
        "ticker": "THYAO",
        "name": "TÜRK HAVA YOLLARI A.O.",
        "kap_oid": "oid-1",
    }
    assert members[1] == {
        "ticker": "AKBNK",
        "name": "AKBANK T.A.Ş.",
        "kap_oid": "oid-2",
    }
    assert parse_kap_index_members(sample_html, "XU999") == []
