from __future__ import annotations

import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from app.db import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services import logos as logo_service  # noqa: E402
from app.services import market as market_service  # noqa: E402
from pipeline.seed_pilot import seed_pilot_data  # noqa: E402


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    with TestingSession() as db:
        seed_pilot_data(db)

    def _override_get_db():
        with TestingSession() as db:
            yield db

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_health_and_sectors(client: TestClient) -> None:
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["company_count"] == 9
    assert body["disclosure_count"] == 180

    sr = client.get("/api/v1/sectors")
    assert sr.status_code == 200
    assert any(s["sector"] == "Bankacılık" for s in sr.json())


def test_companies_search_and_latest(client: TestClient) -> None:
    r = client.get("/api/v1/companies", params={"q": "THY"})
    assert r.status_code == 200
    items = r.json()["items"]
    assert len(items) == 1
    assert items[0]["ticker"] == "THYAO"
    assert "ETag" in r.headers

    lr = client.get("/api/v1/companies/latest", params={"limit": 5})
    assert lr.status_code == 200
    assert len(lr.json()) == 5
    assert lr.json()[0]["headline_amount_tl"] is not None


def test_statements_standard_bank_insurance(client: TestClient) -> None:
    for ticker, expected_tpl, expected_key in (
        ("THYAO", "standard", "revenue"),
        ("GARAN", "bank", "interest_income"),
        ("TURSG", "insurance", "earned_premiums"),
    ):
        r = client.get(f"/api/v1/companies/{ticker}/statements", params={"view": "all", "limit": 5})
        assert r.status_code == 200
        data = r.json()
        assert data["company"]["template_type"] == expected_tpl
        assert len(data["periods"]) == 5
        income_rows = {row["line_code"]: row for row in data["statements"]["income"]}
        assert expected_key in income_rows
        assert len(income_rows[expected_key]["sparkline"]) == 20
        newest_p = data["periods"][0]["period_code"]
        assert income_rows[expected_key]["values"][newest_p]["vertical_pct"] == 100.0
        assert income_rows[expected_key]["values"][newest_p]["yoy_pct"] is not None
        assert len(data["ratios"]) >= 3

        ratio_map = {row["ratio_code"]: row["values"][newest_p] for row in data["ratios"]}
        if expected_tpl == "standard":
            for code in (
                "current_ratio",
                "quick_ratio",
                "cash_ratio",
                "net_debt_to_ebitda",
                "cost_to_revenue",
                "fcf_margin",
                "cash_conversion",
                "asset_turnover",
                "equity_ratio",
            ):
                assert code in ratio_map
                assert ratio_map[code] is not None
                assert ratio_map[code] > 0
        elif expected_tpl == "bank":
            assert ratio_map["loans_to_deposits"] is not None
            assert ratio_map["loans_to_deposits"] > 0
            assert ratio_map["net_margin"] is not None
            assert ratio_map["equity_ratio"] is not None
        elif expected_tpl == "insurance":
            assert ratio_map["claims_ratio"] is not None
            assert ratio_map["claims_ratio"] > 0
            assert ratio_map["net_margin"] is not None
            assert ratio_map["equity_ratio"] is not None

    ar = client.get("/api/v1/companies/THYAO/statements", params={"view": "annual", "limit": 5})
    assert ar.status_code == 200
    assert all(p["period_month"] == 12 for p in ar.json()["periods"])


def test_statements_extended_limit(client: TestClient) -> None:
    r = client.get("/api/v1/companies/THYAO/statements", params={"view": "all", "limit": 40})
    assert r.status_code == 200
    data = r.json()
    periods = data["periods"]
    assert len(periods) == 20
    newest_code = periods[0]["period_code"]
    oldest_code = periods[-1]["period_code"]
    income_rows = {row["line_code"]: row for row in data["statements"]["income"]}
    assert income_rows["revenue"]["values"][newest_code]["amount_tl"] is not None
    assert income_rows["revenue"]["values"][oldest_code]["amount_tl"] is not None
    assert income_rows["cost_of_sales"]["values"][newest_code]["amount_tl"] is not None
    assert income_rows["cost_of_sales"]["values"][oldest_code]["amount_tl"] is not None
    assert income_rows["tax_expense"]["values"][newest_code]["amount_tl"] is not None
    assert income_rows["tax_expense"]["values"][oldest_code]["amount_tl"] is not None
    assert income_rows["financial_income"]["values"][newest_code]["amount_tl"] is not None
    assert income_rows["financial_expense"]["values"][newest_code]["amount_tl"] is not None
    assert income_rows["net_financial_income"]["values"][newest_code]["amount_tl"] is not None
    balance_rows = {row["line_code"]: row for row in data["statements"]["balance"]}
    assert balance_rows["short_term_financial_investments"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["other_current_assets"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["long_term_financial_investments"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["right_of_use_assets"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["other_non_current_assets"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["short_term_deferred_income"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["short_term_provisions"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["other_current_liabilities"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["long_term_provisions"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["deferred_tax_liability"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["long_term_deferred_income"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["other_non_current_liabilities"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["paid_in_capital"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["fx_translation_reserves"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["restricted_reserves"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["retained_earnings"]["values"][newest_code]["amount_tl"] is not None
    assert balance_rows["other_equity_items"]["values"][newest_code]["amount_tl"] is not None


def test_missing_company_returns_404(client: TestClient) -> None:
    r = client.get("/api/v1/companies/NONEXIST")
    assert r.status_code == 404
    assert client.get("/api/v1/companies/NONEXIST/market").status_code == 404
    assert client.get("/api/v1/companies/NONEXIST/ownership").status_code == 404


def test_parse_isyatirim_ownership_html() -> None:
    sample_html = """
    <html><body>
      <table>
        <tr><th>Piyasa Değeri</th><td>460.230,0 mnTL</td></tr>
        <tr><th>Halka Açıklık Oranı (%)</th><td>49,1</td></tr>
      </table>
      <script>
        var OrtaklikYapisidata = [{name: 'Diğer',y: 47.78},{name: 'Türkiye Varlık Fonu',y: 49.12},{name: 'Merrill Lynch',y: 3.1}];
      </script>
    </body></html>
    """
    parsed = market_service.parse_isyatirim_ownership_html(sample_html, "THYAO")
    assert parsed.ticker == "THYAO"
    assert parsed.free_float_pct == 49.1
    assert parsed.market_cap_tl == 460_230_000_000.0
    assert [s.name for s in parsed.shareholders] == [
        "Türkiye Varlık Fonu",
        "Merrill Lynch",
        "Diğer",
    ]
    assert parsed.shareholders[0].is_other is False
    assert parsed.shareholders[1].is_other is False
    assert parsed.shareholders[2].is_other is True


def test_market_and_ownership_endpoints(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    market_service.clear_market_caches()

    def _fake_endeks(symbol: str):
        if symbol == "USDTRY":
            return {"last": 50.0, "dayClose": 49.5}
        if symbol == "THYAO":
            return {
                "last": 350.0,
                "dayClose": 340.0,
                "capital": 1_380_000_000,
                "circulationShare": 677_487_814.76,
                "updateDate": "2026-12-29T10:34:13.000+03",
            }
        return None

    def _fake_card_html(ticker: str):
        return """
        <table>
          <tr><th>Piyasa Değeri</th><td>460.230,0 mnTL</td></tr>
          <tr><th>Halka Açıklık Oranı (%)</th><td>49,1</td></tr>
        </table>
        <script>
          var OrtaklikYapisidata = [{name: 'Diğer',y: 47.78},{name: 'Türkiye Varlık Fonu',y: 49.12},{name: 'Merrill Lynch',y: 3.1}];
        </script>
        """

    monkeypatch.setattr(market_service, "_fetch_one_endeks", _fake_endeks)
    monkeypatch.setattr(market_service, "_fetch_company_card_html", _fake_card_html)

    rm = client.get("/api/v1/companies/THYAO/market")
    assert rm.status_code == 200
    m = rm.json()
    assert m["ticker"] == "THYAO"
    assert m["price_tl"] == 350.0
    assert m["price_usd"] == 7.0
    assert m["daily_change_pct"] == 2.94
    assert m["market_cap_tl"] == 483_000_000_000.0
    assert m["market_cap_usd"] == 9_660_000_000.0
    assert m["free_float_pct"] == 49.09
    assert m["usd_try_rate"] == 50.0

    ro = client.get("/api/v1/companies/THYAO/ownership")
    assert ro.status_code == 200
    o = ro.json()
    assert o["ticker"] == "THYAO"
    assert o["free_float_pct"] == 49.1
    assert len(o["shareholders"]) == 3
    assert o["shareholders"][0]["name"] == "Türkiye Varlık Fonu"
    assert o["shareholders"][-1]["is_other"] is True


def test_company_logo_endpoint(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    logo_service.clear_logo_cache()
    assert client.get("/api/v1/companies/NONEXIST/logo").status_code == 404

    sample_png = b"\x89PNG\r\n\x1a\n" + b"x" * 256
    calls = {"count": 0}

    def _fake_fetch(ticker: str):
        calls["count"] += 1
        if ticker == "THYAO":
            return sample_png, "image/png"
        return None

    monkeypatch.setattr(logo_service, "_fetch_logo_from_sources", _fake_fetch)

    r1 = client.get("/api/v1/companies/THYAO/logo")
    assert r1.status_code == 200
    assert r1.headers["content-type"] == "image/png"
    assert "max-age=604800" in r1.headers["cache-control"]
    assert r1.content == sample_png
    assert calls["count"] == 1

    # Second call served from cache
    r2 = client.get("/api/v1/companies/THYAO/logo")
    assert r2.status_code == 200
    assert r2.content == sample_png
    assert calls["count"] == 1

    # Missing logo returns 404
    r3 = client.get("/api/v1/companies/GARAN/logo")
    assert r3.status_code == 404
