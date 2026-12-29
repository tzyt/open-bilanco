from __future__ import annotations

import logging
import re
import threading
import time
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

TICKER_RE = re.compile(r"^[A-Z0-9]{2,10}$")

LOGO_SOURCES = (
    "https://raw.githubusercontent.com/ahmeterenodaci/Istanbul-Stock-Exchange--BIST--including-symbols-and-logos/main/logos/{ticker}.png",
    "https://eodhd.com/img/logos/IS/{ticker}.png",
    "https://assets.parqet.com/logos/symbol/{ticker}.IS?format=png",
    "https://images.financialmodelingprep.com/symbol/{ticker}.IS.png",
)

LOGO_HIT_TTL = 7 * 86400.0
LOGO_MISS_TTL = 12 * 3600.0
MIN_LOGO_BYTES = 200
MAX_LOGO_BYTES = 2_000_000

_HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
    "Accept": "image/*,*/*;q=0.8",
}

_lock = threading.Lock()
_logo_cache: dict[str, tuple[float, Optional[tuple[bytes, str]]]] = {}


def clear_logo_cache() -> None:
    """Clear in-memory logo cache (primarily for tests)."""
    with _lock:
        _logo_cache.clear()


def _fetch_logo_from_sources(ticker: str) -> Optional[tuple[bytes, str]]:
    sym = ticker.upper().strip()
    if not TICKER_RE.match(sym):
        return None

    with httpx.Client(headers=_HEADERS, timeout=5.0, follow_redirects=True) as client:
        for tpl in LOGO_SOURCES:
            url = tpl.format(ticker=sym)
            try:
                resp = client.get(url)
                if resp.status_code != 200:
                    continue
                raw_ct = resp.headers.get("content-type", "")
                media_type = raw_ct.split(";", 1)[0].strip().lower()
                if not media_type.startswith("image/"):
                    continue
                content = resp.content
                if not (MIN_LOGO_BYTES < len(content) <= MAX_LOGO_BYTES):
                    continue
                return content, media_type
            except Exception as exc:
                logger.debug("Logo fetch failed for %s from %s: %s", sym, url, exc)
                continue
    return None


def get_company_logo(ticker: str) -> Optional[tuple[bytes, str]]:
    sym = ticker.upper().strip()
    if not TICKER_RE.match(sym):
        return None

    now = time.monotonic()
    with _lock:
        entry = _logo_cache.get(sym)
        if entry is not None and entry[0] > now:
            return entry[1]

    result = _fetch_logo_from_sources(sym)
    ttl = LOGO_HIT_TTL if result is not None else LOGO_MISS_TTL
    with _lock:
        _logo_cache[sym] = (time.monotonic() + ttl, result)
    return result
