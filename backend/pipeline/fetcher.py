from __future__ import annotations

import hashlib
import json
import logging
import re
import time
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from bs4 import BeautifulSoup
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Company, Disclosure, FinancialLine, FinancialRatio, IngestionLog
from pipeline.mapper import compute_ratios, compute_vertical_pcts, compute_yoy_pct, map_raw_statement, normalize_tr
from pipeline.validator import validate_statement

logger = logging.getLogger(__name__)

HEADERS = {
    "User-Agent": "AcikBilanco/1.0",
    "Accept": "application/json, text/html, */*",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.5",
}

ISYATIRIM_LIST_URL = "https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/sirket-karti.aspx"
ISYATIRIM_ALL_STOCKS_URL = "https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/default.aspx"
ISYATIRIM_MALITABLO_URL = (
    "https://www.isyatirim.com.tr/_layouts/15/IsYatirim.Website/Common/Data.aspx/MaliTablo"
)
KAP_COMPANIES_URL = "https://www.kap.org.tr/tr/api/company-detail/all"
KAP_BIST_COMPANIES_URL = "https://www.kap.org.tr/tr/bist-sirketler"
KAP_DISCLOSURES_URL = "https://www.kap.org.tr/tr/api/memberDisclosureQuery"
KAP_INDICES_URL = "https://www.kap.org.tr/tr/Endeksler"

BANK_TICKERS = {
    "AKBNK", "ALBRK", "GARAN", "HALKB", "ICBCT", "ISCTR", "KLNMA", "QNBFB", "QNBTR",
    "SKBNK", "TSKB", "VAKBN", "YKBNK", "ISFIN", "GARFA", "LIDFA", "ULUFA", "DSTKF",
}
INSURANCE_TICKERS = {
    "AGESA", "AKGRT", "ANHYT", "ANSGR", "RAYSG", "TURSG", "GUSGR",
}


def parse_kap_index_members(html: str, index_code: str = "XU100") -> list[dict[str, Any]]:
    """Parse constituent stocks for a KAP index (e.g. XU100) from /tr/Endeksler RSC payload."""
    code = index_code.strip().upper()
    if not html or not code:
        return []
    unescaped = html.replace('\\"', '"')
    marker = f'{{"code":"{code}","content":'
    pos = unescaped.find(marker)
    if pos == -1:
        return []
    try:
        items, _ = json.JSONDecoder().raw_decode(unescaped, pos + len(marker))
    except json.JSONDecodeError:
        return []
    if not isinstance(items, list):
        return []
    members: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, dict):
            continue
        ticker = str(item.get("stockCode") or "").strip().upper()
        if not re.match(r"^[A-Z0-9]{3,6}$", ticker) or ticker in seen:
            continue
        seen.add(ticker)
        title = str(item.get("title") or "").strip() or ticker
        raw_oid = item.get("mkkMemberOid")
        kap_oid = str(raw_oid).strip() if raw_oid else None
        members.append({"ticker": ticker, "name": title, "kap_oid": kap_oid})
    return members


def classify_template(ticker: str, sector: str, name: str = "") -> str:
    t = ticker.upper().strip()
    if t in BANK_TICKERS:
        return "bank"
    if t in INSURANCE_TICKERS:
        return "insurance"
    norm = normalize_tr(f"{sector} {name}")
    if "sigorta" in norm or "emeklilik" in norm:
        return "insurance"
    if "banka" in norm or "faktoring" in norm or "finansal kiralama" in norm or "leasing" in norm:
        return "bank"
    return "standard"


def infer_section_from_isyatirim_code(
    item_code: str, template_type: str
) -> tuple[Optional[str], Optional[str]]:
    """Infer ('income'|'balance'|'cashflow', 'current_liab'|'non_current_liab'|None) from itemCode."""
    c = (item_code or "").strip().upper()
    if not c:
        return None, None
    # İş Yatırım XI_29 codes: 1* = Balance Assets, 2* = Balance Liabilities & Equity,
    # 3* = Income Statement, 4* = Cash Flow
    if template_type == "standard":
        if c == "1AK" or c.startswith("1B"):
            return "balance", "non_current_asset"
        if c.startswith("1A") and c != "1A":
            return "balance", "current_asset"
        if c.startswith("1"):
            return "balance", None
        if c.startswith("2A"):
            return "balance", "current_liab"
        if c.startswith("2B"):
            return "balance", "non_current_liab"
        if c.startswith("2"):
            return "balance", None
        if c.startswith("3"):
            return "income", None
        if c.startswith("4"):
            return "cashflow", None
    else:
        # UFRS (bank & insurance): 1* / 2* = Balance, 3* = Income, 4* = Cash Flow
        if c.startswith(("1", "2")):
            return "balance", None
        if c.startswith("3"):
            return "income", None
        if c.startswith("4"):
            return "cashflow", None
    return None, None


class PublicDataFetcher:
    def __init__(self, delay_sec: Optional[float] = None, timeout_sec: Optional[float] = None):
        settings = get_settings()
        self.delay_sec = settings.kap_request_delay_sec if delay_sec is None else delay_sec
        self.timeout_sec = settings.kap_timeout_sec if timeout_sec is None else timeout_sec
        self._client = httpx.Client(headers=HEADERS, timeout=self.timeout_sec, follow_redirects=True)
        self._last_request_ts = 0.0
        self._kap_fr_disabled: bool = False

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> "PublicDataFetcher":
        return self

    def __exit__(self, *_: Any) -> None:
        self.close()

    def _throttle(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        if elapsed < self.delay_sec:
            time.sleep(self.delay_sec - elapsed)
        self._last_request_ts = time.monotonic()

    def fetch_bist_companies(self) -> list[dict[str, Any]]:
        """Fetch BIST company directory from İş Yatırım public stock list page."""
        self._throttle()
        companies: dict[str, dict[str, Any]] = {}

        # Primary: İş Yatırım stock directory table
        try:
            resp = self._client.get(ISYATIRIM_ALL_STOCKS_URL)
            if resp.status_code == 200:
                soup = BeautifulSoup(resp.text, "lxml")
                for tr in soup.select("table tr"):
                    cells = tr.find_all("td")
                    if len(cells) < 2:
                        continue
                    link = cells[0].find("a")
                    if not link:
                        continue
                    ticker = link.get_text(strip=True).upper()
                    if not re.match(r"^[A-Z0-9]{3,6}$", ticker):
                        continue
                    href = link.get("href", "")
                    if "hisse=" not in href.lower() and "sirket-karti" not in href.lower():
                        continue
                    # Extract company name from title/second cell if present
                    name = ticker
                    sector = "Genel"
                    if len(cells) >= 2:
                        # Sometimes table has numeric columns; look for sector link or text
                        raw_second = cells[1].get_text(" ", strip=True)
                        if raw_second and not re.match(r"^[\d.,\-%+\s]+$", raw_second):
                            sector = raw_second
                    companies[ticker] = {
                        "ticker": ticker,
                        "name": name,
                        "sector": sector,
                        "template_type": classify_template(ticker, sector, name),
                        "kap_oid": None,
                    }
        except Exception as exc:
            logger.warning("İş Yatırım hisse listesi alınamadı: %s", exc)

        # Skip KAP HTML scraping politely when KAP returns non-200 / WAF response
        if len(companies) < 50:
            self._throttle()
            try:
                resp = self._client.get(KAP_BIST_COMPANIES_URL)
                if resp.status_code == 200:
                    soup = BeautifulSoup(resp.text, "lxml")
                    for a in soup.select('a[href*="/tr/sirket-bilgileri/ozet/"]'):
                        href = a.get("href", "")
                        m = re.search(r"/ozet/([^/?#]+)", href)
                        if not m:
                            continue
                        kap_oid = m.group(1)
                        row = a.find_parent("div", class_=re.compile("comp-row|w-clearfix"))
                        text_parts = [t.strip() for t in (row.stripped_strings if row else a.stripped_strings) if t.strip()]
                        if not text_parts:
                            continue
                        raw_ticker = text_parts[0].split(",")[0].strip().upper()
                        if not re.match(r"^[A-Z0-9]{3,6}$", raw_ticker):
                            continue
                        name = text_parts[1] if len(text_parts) > 1 else raw_ticker
                        if raw_ticker in companies:
                            companies[raw_ticker]["name"] = name
                            companies[raw_ticker]["kap_oid"] = kap_oid
                            companies[raw_ticker]["template_type"] = classify_template(
                                raw_ticker, companies[raw_ticker]["sector"], name
                            )
                        else:
                            sector = companies.get(raw_ticker, {}).get("sector") or _guess_sector_from_name(raw_ticker, name)
                            companies[raw_ticker] = {
                                "ticker": raw_ticker,
                                "name": name,
                                "sector": sector,
                                "template_type": classify_template(raw_ticker, sector, name),
                                "kap_oid": kap_oid,
                            }
            except Exception as exc:
                logger.warning("KAP şirket listesi zenginleştirmesi başarısız: %s", exc)

        # Always enrich real Turkish company names from İş Yatırım stock card selector ("THYAO | Türk Hava Yolları")
        self._throttle()
        try:
            resp = self._client.get(ISYATIRIM_LIST_URL, params={"hisse": "THYAO"})
            if resp.status_code == 200:
                soup = BeautifulSoup(resp.text, "lxml")
                for opt in soup.select("select option"):
                    val = (opt.get("value") or "").strip().upper()
                    label = opt.get_text(" ", strip=True)
                    if not re.match(r"^[A-Z0-9]{3,6}$", val):
                        continue
                    name = None
                    if " | " in label:
                        name = label.split(" | ", 1)[1].strip()
                    elif " - " in label:
                        name = label.split(" - ", 1)[1].strip()
                    if not name:
                        continue
                    sector = _guess_sector_from_name(val, name)
                    if val not in companies:
                        companies[val] = {
                            "ticker": val,
                            "name": name,
                            "sector": sector,
                            "template_type": classify_template(val, sector, name),
                            "kap_oid": None,
                        }
                    else:
                        if companies[val]["name"] == val:
                            companies[val]["name"] = name
                        if companies[val]["sector"] == "Genel":
                            companies[val]["sector"] = sector
                        companies[val]["template_type"] = classify_template(
                            val, companies[val]["sector"], companies[val]["name"]
                        )
        except Exception as exc:
            logger.warning("İş Yatırım şirket kartı listesi alınamadı: %s", exc)

        return list(companies.values())

    def fetch_isyatirim_year(
        self,
        ticker: str,
        financial_group: str,
        year: int,
    ) -> dict[tuple[int, int], list[dict[str, Any]]]:
        """Fetch cumulative 3A, 6A, 9A, 12A statements for a single ticker & year."""
        params = {
            "companyCode": ticker.upper(),
            "exchange": "TRY",
            "financialGroup": financial_group,
            "year1": str(year),
            "period1": "3",
            "year2": str(year),
            "period2": "6",
            "year3": str(year),
            "period3": "9",
            "year4": str(year),
            "period4": "12",
        }
        self._throttle()
        resp: Optional[httpx.Response] = None
        for attempt in range(2):
            try:
                resp = self._client.get(ISYATIRIM_MALITABLO_URL, params=params)
                if resp.status_code == 403:
                    raise RuntimeError(f"Upstream 403 blocked for {ticker} ({year})")
                if resp.status_code >= 500 and attempt == 0:
                    time.sleep(1.5)
                    continue
                resp.raise_for_status()
                break
            except (httpx.TransportError, httpx.TimeoutException):
                if attempt == 0:
                    time.sleep(1.5)
                    continue
                raise
        assert resp is not None
        payload = resp.json()
        items = payload.get("value") if isinstance(payload, dict) else None
        if not items:
            return {}

        tpl = "standard" if financial_group == "XI_29" else "bank"
        by_period: dict[tuple[int, int], list[dict[str, Any]]] = {
            (year, 3): [],
            (year, 6): [],
            (year, 9): [],
            (year, 12): [],
        }

        for row in items:
            item_code = str(row.get("itemCode") or "")
            item_desc = str(row.get("itemDescTr") or "").strip()
            section, sub_section = infer_section_from_isyatirim_code(item_code, tpl)
            for idx, month in enumerate((3, 6, 9, 12), start=1):
                raw_val = row.get(f"value{idx}")
                if raw_val in (None, "", "null"):
                    continue
                try:
                    amount = float(raw_val)
                except (TypeError, ValueError):
                    continue
                by_period[(year, month)].append(
                    {
                        "itemCode": item_code,
                        "itemDescTr": item_desc,
                        "section": section,
                        "sub_section": sub_section,
                        "amount": amount,
                    }
                )

        # Keep only periods that have meaningful non-zero data
        return {k: v for k, v in by_period.items() if len(v) >= 5}

    def fetch_kap_index_members(self, index_code: str = "XU100") -> list[dict[str, Any]]:
        """Fetch live constituent list for a BIST index from KAP /tr/Endeksler."""
        self._throttle()
        resp = self._client.get(KAP_INDICES_URL)
        resp.raise_for_status()
        members = parse_kap_index_members(resp.text, index_code)
        if not members:
            raise RuntimeError(f"KAP endeks listesi ayrıştırılamadı: {index_code}")
        return members

    def fetch_kap_fr_disclosures(self, kap_oid: str, from_date: str) -> dict[str, dict[str, Any]]:
        """Best-effort fetch of real KAP FR disclosure IDs and publish timestamps."""
        if not kap_oid or self._kap_fr_disabled:
            return {}
        body = {
            "fromDate": from_date,
            "toDate": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "disclosureClass": "FR",
            "member": kap_oid,
            "subjectList": [],
            "term": "",
        }
        self._throttle()
        try:
            resp = self._client.post(
                KAP_DISCLOSURES_URL,
                json=body,
                headers={**HEADERS, "Content-Type": "application/json"},
                timeout=5.0,
            )
            if resp.status_code != 200:
                self._kap_fr_disabled = True
                logger.warning("KAP FR bildirim API devre dışı bırakıldı (HTTP %s).", resp.status_code)
                return {}
            data = resp.json()
            if not isinstance(data, list):
                return {}
            out: dict[str, dict[str, Any]] = {}
            for item in data:
                year = item.get("year")
                rule_type = str(item.get("ruleTypeTerm") or item.get("period") or "")
                idx = item.get("disclosureIndex")
                pub = item.get("publishDate")
                if not (year and idx):
                    continue
                month = _parse_kap_term_month(rule_type)
                if not month:
                    continue
                period_code = f"{int(year)}/{month:02d}"
                out[period_code] = {
                    "kap_disclosure_id": str(idx),
                    "kap_url": f"https://www.kap.org.tr/tr/Bildirim/{idx}",
                    "published_at": _parse_kap_date(str(pub)) if pub else datetime.now(timezone.utc),
                }
            return out
        except Exception as exc:
            self._kap_fr_disabled = True
            logger.warning("KAP FR bildirim API zaman aşımı/hatası, bu oturumda atlanacak: %s", exc)
            return {}


def _guess_sector_from_name(ticker: str, name: str) -> str:
    n = normalize_tr(name)
    if ticker in BANK_TICKERS or "bank" in n:
        return "Bankacılık"
    if ticker in INSURANCE_TICKERS or "sigorta" in n or "emeklilik" in n:
        return "Sigorta"
    if "gayrimenkul" in n or "gyo" in n:
        return "GYO"
    if "holding" in n:
        return "Holding"
    if "havayol" in n or "lojistik" in n or "ulaştırma" in n:
        return "Ulaştırma"
    if "enerji" in n or "elektrik" in n or "petrol" in n or "rafineri" in n:
        return "Enerji"
    if "teknoloji" in n or "yazılım" in n or "bilişim" in n or "elektronik" in n:
        return "Teknoloji"
    if "gıda" in n or "içecek" in n or "mağaza" in n or "perakende" in n:
        return "Perakende & Gıda"
    if "otomotiv" in n or "oto" in n or "traktör" in n or "lastik" in n:
        return "Otomotiv"
    if "çimento" in n or "inşaat" in n or "beton" in n:
        return "İnşaat & Çimento"
    if "demir" in n or "çelik" in n or "metal" in n or "maden" in n:
        return "Metal & Maden"
    if "tekstil" in n or "giyim" in n:
        return "Tekstil"
    if "kimya" in n or "ilaç" in n or "sağlık" in n or "hastane" in n:
        return "Kimya & Sağlık"
    return "Sanayi & Ticaret"


def _parse_kap_term_month(term: str) -> Optional[int]:
    t = normalize_tr(term)
    if "yıllık" in t or "12" in t or "4." in t:
        return 12
    if "9" in t or "3." in t:
        return 9
    if "6" in t or "2." in t:
        return 6
    if "3" in t or "1." in t:
        return 3
    return None


def _parse_kap_date(raw: str) -> datetime:
    for fmt in ("%d.%m.%Y %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S", "%d.%m.%Y"):
        try:
            return datetime.strptime(raw.strip(), fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return datetime.now(timezone.utc)


def _default_period_publish_date(year: int, month: int) -> datetime:
    # Approximate statutory filing date when exact KAP timestamp isn't available
    if month == 12:
        return datetime(year + 1, 3, 1, 18, 0, tzinfo=timezone.utc)
    if month == 3:
        return datetime(year, 5, 10, 18, 0, tzinfo=timezone.utc)
    if month == 6:
        return datetime(year, 8, 15, 18, 0, tzinfo=timezone.utc)
    return datetime(year, 11, 10, 18, 0, tzinfo=timezone.utc)


def _compute_raw_hash(raw_rows: list[dict[str, Any]]) -> str:
    canonical = json.dumps(
        sorted(
            [(r.get("itemCode"), r.get("itemDescTr"), r.get("amount")) for r in raw_rows],
            key=lambda x: (str(x[0]), str(x[1])),
        ),
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def upsert_company(db: Session, info: dict[str, Any]) -> Company:
    ticker = info["ticker"].upper().strip()
    kap_oid = info.get("kap_oid")
    if kap_oid:
        owner = db.scalar(select(Company).where(Company.kap_oid == kap_oid))
        if owner is not None and owner.ticker != ticker:
            kap_oid = None
    comp = db.get(Company, ticker)
    if comp is None:
        comp = Company(
            ticker=ticker,
            name=info.get("name") or ticker,
            sector=info.get("sector") or "Genel",
            template_type=info.get("template_type") or classify_template(ticker, info.get("sector", ""), info.get("name", "")),
            kap_oid=kap_oid,
            is_active=True,
        )
        db.add(comp)
    else:
        if info.get("name") and info["name"] != ticker:
            comp.name = info["name"]
        if info.get("sector") and info["sector"] != "Genel":
            comp.sector = info["sector"]
        if info.get("template_type"):
            comp.template_type = info["template_type"]
        if kap_oid:
            comp.kap_oid = kap_oid
    db.flush()
    return comp


def recompute_yoy_for_ticker(db: Session, ticker: str) -> None:
    """Recalculate YoY percentages for all latest disclosures of a ticker.

    Strictly compares same period_month of period_year - 1 (e.g. 2025/09 vs 2024/09).
    """
    db.flush()
    disclosures = list(
        db.scalars(
            select(Disclosure)
            .where(Disclosure.ticker == ticker, Disclosure.is_latest_version.is_(True))
            .order_by(Disclosure.period_year.asc(), Disclosure.period_month.asc())
        )
    )
    by_ym: dict[tuple[int, int], Disclosure] = {(d.period_year, d.period_month): d for d in disclosures}
    lines_by_disc: dict[int, dict[tuple[str, str], FinancialLine]] = {}
    for d in disclosures:
        d_lines = list(
            db.scalars(select(FinancialLine).where(FinancialLine.disclosure_id == d.id))
        )
        lines_by_disc[d.id] = {(fl.statement_type, fl.line_code): fl for fl in d_lines}

    for d in disclosures:
        prior = by_ym.get((d.period_year - 1, d.period_month))
        prior_map = lines_by_disc.get(prior.id, {}) if prior else {}
        for key, fl in lines_by_disc[d.id].items():
            prev_fl = prior_map.get(key)
            fl.yoy_pct = compute_yoy_pct(fl.amount_tl, prev_fl.amount_tl if prev_fl else None)
    db.flush()


def store_period_statement(
    db: Session,
    company: Company,
    year: int,
    month: int,
    raw_rows: list[dict[str, Any]],
    kap_meta: Optional[dict[str, Any]] = None,
    tms29_applied: Optional[bool] = None,
    force: bool = False,
) -> str:
    """Idempotently map, validate, and persist a single company-period statement.

    Returns: 'inserted' | 'restated' | 'updated' | 'skipped' | 'error'
    """
    period_code = f"{year}/{month:02d}"
    raw_hash = _compute_raw_hash(raw_rows)

    existing_latest = db.scalar(
        select(Disclosure).where(
            Disclosure.ticker == company.ticker,
            Disclosure.period_year == year,
            Disclosure.period_month == month,
            Disclosure.is_latest_version.is_(True),
        )
    )
    if existing_latest is not None and existing_latest.raw_hash == raw_hash:
        if not force:
            return "skipped"
        mapped = map_raw_statement(company.template_type, raw_rows)
        vertical_pcts = compute_vertical_pcts(company.template_type, mapped)
        for stmt_name, lines in mapped.items():
            for code, amount in lines.items():
                vpct = vertical_pcts.get(stmt_name, {}).get(code)
                existing_line = db.get(
                    FinancialLine,
                    (existing_latest.id, stmt_name, code),
                )
                if existing_line is None:
                    db.add(
                        FinancialLine(
                            disclosure_id=existing_latest.id,
                            statement_type=stmt_name,
                            line_code=code,
                            amount_tl=amount,
                            vertical_pct=vpct,
                            yoy_pct=None,
                        )
                    )
                else:
                    existing_line.amount_tl = amount
                    existing_line.vertical_pct = vpct
        db.commit()
        return "updated"

    mapped = map_raw_statement(company.template_type, raw_rows)
    validation = validate_statement(company.template_type, mapped)
    if validation.status == "error":
        db.add(
            IngestionLog(
                ticker=company.ticker,
                period_code=period_code,
                kap_disclosure_id=(kap_meta or {}).get("kap_disclosure_id"),
                status="error",
                message="; ".join(validation.messages),
            )
        )
        db.commit()
        return "error"

    if kap_meta and kap_meta.get("kap_disclosure_id"):
        disc_id = str(kap_meta["kap_disclosure_id"])
        kap_url = kap_meta["kap_url"]
        published_at = kap_meta["published_at"]
    else:
        disc_id = f"ISY-{company.ticker}-{year}{month:02d}-{raw_hash[:6]}"
        kap_url = (
            f"https://www.kap.org.tr/tr/sirket-bilgileri/ozet/{company.kap_oid}"
            if company.kap_oid
            else f"https://www.kap.org.tr/tr/bildirim-sorgu"
        )
        published_at = _default_period_publish_date(year, month)

    # Guard against duplicate unique kap_disclosure_id
    dup = db.scalar(select(Disclosure).where(Disclosure.kap_disclosure_id == disc_id))
    if dup is not None:
        return "skipped"

    # TMS 29 inflation accounting has been applied to standard BIST companies from 2023/12 onward
    if tms29_applied is None:
        tms29_applied = company.template_type == "standard" and (year > 2023 or (year == 2023 and month == 12))

    action = "inserted"
    if existing_latest is not None:
        existing_latest.is_latest_version = False
        action = "restated"

    disclosure = Disclosure(
        ticker=company.ticker,
        period_year=year,
        period_month=month,
        period_code=period_code,
        kap_disclosure_id=disc_id,
        kap_url=kap_url,
        published_at=published_at,
        is_latest_version=True,
        tms29_applied=tms29_applied,
        raw_hash=raw_hash,
    )
    db.add(disclosure)
    db.flush()

    vertical_pcts = compute_vertical_pcts(company.template_type, mapped)
    for stmt_name, lines in mapped.items():
        for code, amount in lines.items():
            db.add(
                FinancialLine(
                    disclosure_id=disclosure.id,
                    statement_type=stmt_name,
                    line_code=code,
                    amount_tl=amount,
                    vertical_pct=vertical_pcts.get(stmt_name, {}).get(code),
                    yoy_pct=None,
                )
            )

    ratios = compute_ratios(company.template_type, mapped, month)
    for ratio_code, val in ratios.items():
        db.add(
            FinancialRatio(
                disclosure_id=disclosure.id,
                ratio_code=ratio_code,
                value=val,
            )
        )

    db.add(
        IngestionLog(
            ticker=company.ticker,
            period_code=period_code,
            kap_disclosure_id=disc_id,
            status=validation.status,
            message="; ".join(validation.messages),
        )
    )
    db.commit()
    return action


def sync_ticker_history(
    db: Session,
    fetcher: PublicDataFetcher,
    ticker: str,
    years: int = 5,
    reference_year: Optional[int] = None,
    force: bool = False,
    skip_kap_meta: bool = False,
) -> dict[str, int]:
    """Fetch and store up to `years` of cumulative TL statements for a single ticker."""
    ticker = ticker.upper().strip()
    comp = db.get(Company, ticker)
    if comp is None:
        sector = _guess_sector_from_name(ticker, ticker)
        comp = upsert_company(
            db,
            {
                "ticker": ticker,
                "name": ticker,
                "sector": sector,
                "template_type": classify_template(ticker, sector, ticker),
            },
        )
        db.commit()

    fin_group = "XI_29" if comp.template_type == "standard" else "UFRS"
    if reference_year is None:
        reference_year = datetime.now(timezone.utc).year

    start_year = reference_year - years + 1
    kap_meta_map: dict[str, dict[str, Any]] = {}
    if comp.kap_oid and not skip_kap_meta:
        kap_meta_map = fetcher.fetch_kap_fr_disclosures(comp.kap_oid, f"{start_year}-01-01")

    counts = {"inserted": 0, "restated": 0, "updated": 0, "skipped": 0, "error": 0}
    found_any = False
    consecutive_empty_after_found = 0
    for yr in range(reference_year, start_year - 1, -1):
        try:
            period_rows = fetcher.fetch_isyatirim_year(ticker, fin_group, yr)
        except Exception as exc:
            logger.warning("Mali tablo alınamadı (%s %s %s): %s", ticker, fin_group, yr, exc)
            db.add(
                IngestionLog(
                    ticker=ticker,
                    period_code=f"{yr}/--",
                    status="error",
                    message=f"Veri çekme hatası ({fin_group}): {exc}",
                )
            )
            db.commit()
            counts["error"] += 1
            continue

        # Fallback to alternate financialGroups if initial recent year returned nothing
        if not period_rows and not found_any and yr in (reference_year, reference_year - 1):
            alt_groups = ["UFRS", "XI_29K"] if fin_group == "XI_29" else ["XI_29K", "XI_29"]
            for alt_group in alt_groups:
                try:
                    period_rows = fetcher.fetch_isyatirim_year(ticker, alt_group, yr)
                    if period_rows:
                        fin_group = alt_group
                        break
                except Exception:
                    continue

        if period_rows:
            found_any = True
            consecutive_empty_after_found = 0
        elif found_any:
            consecutive_empty_after_found += 1
            if consecutive_empty_after_found >= 3:
                break

        for (y, m), rows in sorted(period_rows.items()):
            pcode = f"{y}/{m:02d}"
            status = store_period_statement(
                db=db,
                company=comp,
                year=y,
                month=m,
                raw_rows=rows,
                kap_meta=kap_meta_map.get(pcode),
                force=force,
            )
            counts[status] = counts.get(status, 0) + 1

    recompute_yoy_for_ticker(db, ticker)
    db.commit()
    return counts
