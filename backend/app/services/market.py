from __future__ import annotations

import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from typing import Any, Optional

import httpx

from app.schemas import (
    CompanyMarketResponse,
    CompanyOwnershipResponse,
    ShareholderItem,
)

logger = logging.getLogger(__name__)

ONE_ENDEKS_URL = (
    "https://www.isyatirim.com.tr/_layouts/15/IsYatirim.Website/Common/Data.aspx/OneEndeks"
)
SIRKET_KARTI_URL = (
    "https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/sirket-karti.aspx"
)

QUOTE_TTL = 60.0
ERROR_TTL = 15.0
OWNERSHIP_TTL = 43200.0
OWNERSHIP_ERROR_TTL = 60.0

_QUOTE_HEADERS = {
    "User-Agent": "Mozilla/5.0",
    "Accept": "application/json",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.5",
}
_HTML_HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.5",
}

_lock = threading.Lock()
_quote_cache: dict[str, tuple[float, Optional[dict[str, Any]]]] = {}
_ownership_cache: dict[str, tuple[float, CompanyOwnershipResponse]] = {}


def clear_market_caches() -> None:
    """Clear in-memory market and ownership caches (primarily for tests)."""
    with _lock:
        _quote_cache.clear()
        _ownership_cache.clear()


def _to_float(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = float(val)
    except (TypeError, ValueError):
        return None
    if num != num:  # NaN guard
        return None
    return num


def _parse_tr_number(raw: str) -> Optional[float]:
    cleaned = re.sub(r"<[^>]+>", "", unescape(raw)).strip()
    m = re.search(r"-?\d+(?:\.\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?", cleaned)
    if not m:
        return None
    token = m.group(0).replace(".", "").replace(",", ".")
    return _to_float(token)


def _fetch_one_endeks(symbol: str) -> Optional[dict[str, Any]]:
    sym = symbol.upper().strip()
    try:
        with httpx.Client(headers=_QUOTE_HEADERS, timeout=8.0, follow_redirects=True) as client:
            resp = client.get(ONE_ENDEKS_URL, params={"endeks": sym})
            if resp.status_code != 200:
                logger.warning("OneEndeks HTTP %s for %s", resp.status_code, sym)
                return None
            payload = resp.json()
            if not isinstance(payload, list) or not payload:
                return None
            item = payload[0]
            if not isinstance(item, dict) or "error" in item:
                return None
            return item
    except Exception as exc:
        logger.warning("OneEndeks fetch failed for %s: %s", sym, exc)
        return None


def _get_cached_endeks(symbol: str) -> Optional[dict[str, Any]]:
    key = symbol.upper().strip()
    now = time.monotonic()
    with _lock:
        entry = _quote_cache.get(key)
        if entry is not None and entry[0] > now:
            return entry[1]

    data = _fetch_one_endeks(key)
    ttl = QUOTE_TTL if data is not None else ERROR_TTL
    with _lock:
        _quote_cache[key] = (time.monotonic() + ttl, data)
    return data


def get_company_market(ticker: str) -> CompanyMarketResponse:
    sym = ticker.upper().strip()
    now = time.monotonic()

    with _lock:
        t_entry = _quote_cache.get(sym)
        fx_entry = _quote_cache.get("USDTRY")
        has_t = t_entry is not None and t_entry[0] > now
        has_fx = fx_entry is not None and fx_entry[0] > now
        item = t_entry[1] if has_t else None
        fx_item = fx_entry[1] if has_fx else None

    if not has_t and not has_fx:
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_item = pool.submit(_get_cached_endeks, sym)
            f_fx = pool.submit(_get_cached_endeks, "USDTRY")
            item = f_item.result()
            fx_item = f_fx.result()
    elif not has_t:
        item = _get_cached_endeks(sym)
    elif not has_fx:
        fx_item = _get_cached_endeks("USDTRY")

    if not item:
        fx_rate = None
        if fx_item:
            fx_rate = _to_float(fx_item.get("last")) or _to_float(fx_item.get("dayClose"))
        return CompanyMarketResponse(ticker=sym, usd_try_rate=fx_rate)

    price_tl = _to_float(item.get("last")) or _to_float(item.get("dayClose"))
    prev_close_tl = _to_float(item.get("dayClose"))

    daily_change_pct: Optional[float] = None
    if price_tl is not None and prev_close_tl is not None and prev_close_tl > 0:
        daily_change_pct = round(((price_tl - prev_close_tl) / prev_close_tl) * 100, 2)

    usd_try_rate: Optional[float] = None
    if fx_item:
        usd_try_rate = _to_float(fx_item.get("last")) or _to_float(fx_item.get("dayClose"))

    price_usd: Optional[float] = None
    if price_tl is not None and usd_try_rate is not None and usd_try_rate > 0:
        price_usd = round(price_tl / usd_try_rate, 4)

    capital = _to_float(item.get("capital"))
    circulation = _to_float(item.get("circulationShare"))

    market_cap_tl: Optional[float] = None
    if price_tl is not None and price_tl > 0 and capital is not None and capital > 0:
        market_cap_tl = round(price_tl * capital, 2)

    market_cap_usd: Optional[float] = None
    if market_cap_tl is not None and usd_try_rate is not None and usd_try_rate > 0:
        market_cap_usd = round(market_cap_tl / usd_try_rate, 2)

    free_float_pct: Optional[float] = None
    if circulation is not None and capital is not None and capital > 0:
        free_float_pct = round((circulation / capital) * 100, 2)

    raw_updated = item.get("updateDate")
    updated_at = str(raw_updated).strip() if raw_updated else None

    return CompanyMarketResponse(
        ticker=sym,
        price_tl=price_tl,
        price_usd=price_usd,
        prev_close_tl=prev_close_tl,
        daily_change_pct=daily_change_pct,
        market_cap_tl=market_cap_tl,
        market_cap_usd=market_cap_usd,
        free_float_pct=free_float_pct,
        usd_try_rate=usd_try_rate,
        updated_at=updated_at,
    )


def _fetch_company_card_html(ticker: str) -> Optional[str]:
    sym = ticker.upper().strip()
    try:
        with httpx.Client(headers=_HTML_HEADERS, timeout=15.0, follow_redirects=True) as client:
            resp = client.get(SIRKET_KARTI_URL, params={"hisse": sym})
            if resp.status_code != 200:
                logger.warning("sirket-karti HTTP %s for %s", resp.status_code, sym)
                return None
            return resp.text
    except Exception as exc:
        logger.warning("sirket-karti fetch failed for %s: %s", sym, exc)
        return None


def _is_other_shareholder(name: str) -> bool:
    norm = name.casefold().replace("ı", "i").strip()
    return (
        norm in ("diğer", "diger")
        or "halka açık" in norm
        or "halka acik" in norm
    )


def parse_isyatirim_ownership_html(html: str, ticker: str = "") -> CompanyOwnershipResponse:
    sym = ticker.upper().strip()
    shareholders: list[ShareholderItem] = []

    if html:
        m_ort = re.search(r"var\s+OrtaklikYapisidata\s*=\s*(\[[^\]]*\])", html)
        if m_ort:
            arr_text = m_ort.group(1)
            item_re = re.compile(
                r"\{\s*name\s*:\s*'(?P<name>(?:\\'|[^'])*)'\s*,\s*y\s*:\s*(?P<pct>-?\d+(?:\.\d+)?)\s*\}"
            )
            for match in item_re.finditer(arr_text):
                raw_name = match.group("name").replace("\\'", "'")
                name = re.sub(r"\s+", " ", unescape(raw_name)).strip()
                pct = _to_float(match.group("pct"))
                if not name or pct is None:
                    continue
                shareholders.append(
                    ShareholderItem(
                        name=name,
                        share_pct=round(pct, 2),
                        is_other=_is_other_shareholder(name),
                    )
                )

        shareholders.sort(key=lambda s: (1 if s.is_other else 0, -s.share_pct))

        free_float_pct: Optional[float] = None
        m_ha = re.search(
            r"Halka Açıklık Oranı \(%\)\s*</th>\s*<td[^>]*>(.*?)</td>",
            html,
            re.S | re.I,
        )
        if m_ha:
            free_float_pct = _parse_tr_number(m_ha.group(1))
            if free_float_pct is not None:
                free_float_pct = round(free_float_pct, 2)

        market_cap_tl: Optional[float] = None
        m_pd = re.search(
            r"Piyasa Değeri\s*</th>\s*<td[^>]*>(.*?)</td>",
            html,
            re.S | re.I,
        )
        if m_pd:
            raw_pd = re.sub(r"<[^>]+>", "", unescape(m_pd.group(1))).strip()
            num = _parse_tr_number(raw_pd)
            if num is not None:
                low = raw_pd.lower()
                if "mntl" in low or "mn tl" in low or "mn " in low or "milyon" in low:
                    market_cap_tl = round(num * 1_000_000, 2)
                elif "mrtl" in low or "mr tl" in low or "milyar" in low:
                    market_cap_tl = round(num * 1_000_000_000, 2)
                else:
                    market_cap_tl = round(num, 2)
    else:
        free_float_pct = None
        market_cap_tl = None

    return CompanyOwnershipResponse(
        ticker=sym,
        free_float_pct=free_float_pct,
        market_cap_tl=market_cap_tl,
        shareholders=shareholders,
    )


def get_company_ownership(ticker: str) -> CompanyOwnershipResponse:
    sym = ticker.upper().strip()
    now = time.monotonic()
    with _lock:
        entry = _ownership_cache.get(sym)
        if entry is not None and entry[0] > now:
            return entry[1]

    html = _fetch_company_card_html(sym)
    if html is not None:
        parsed = parse_isyatirim_ownership_html(html, sym)
        ttl = (
            OWNERSHIP_TTL
            if (parsed.shareholders or parsed.free_float_pct is not None or parsed.market_cap_tl is not None)
            else OWNERSHIP_ERROR_TTL
        )
    else:
        parsed = CompanyOwnershipResponse(ticker=sym)
        ttl = OWNERSHIP_ERROR_TTL

    with _lock:
        _ownership_cache[sym] = (time.monotonic() + ttl, parsed)
    return parsed
