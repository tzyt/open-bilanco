from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    db: str
    company_count: int
    disclosure_count: int
    last_ingested_at: Optional[datetime] = None


class SectorCount(BaseModel):
    sector: str
    count: int


class CompanyListItem(BaseModel):
    ticker: str
    name: str
    sector: str
    template_type: str
    latest_period_code: Optional[str] = None
    latest_published_at: Optional[datetime] = None
    kap_oid: Optional[str] = None


class CompanyListResponse(BaseModel):
    items: List[CompanyListItem]
    total: int
    page: int
    page_size: int


class LatestDisclosureItem(BaseModel):
    ticker: str
    name: str
    sector: str
    template_type: str
    period_code: str
    published_at: datetime
    kap_url: str
    tms29_applied: bool
    headline_label: str
    headline_amount_tl: Optional[int] = None
    headline_yoy_pct: Optional[float] = None
    net_income_tl: Optional[int] = None
    net_income_yoy_pct: Optional[float] = None


class PeriodMeta(BaseModel):
    period_code: str
    period_year: int
    period_month: int
    kap_disclosure_id: str
    kap_url: str
    published_at: datetime
    tms29_applied: bool


class CompanyDetailResponse(BaseModel):
    ticker: str
    name: str
    sector: str
    template_type: str
    kap_oid: Optional[str] = None
    kap_profile_url: Optional[str] = None
    periods: List[PeriodMeta]


class CellValue(BaseModel):
    amount_tl: int
    vertical_pct: Optional[float] = None
    yoy_pct: Optional[float] = None


class SparklinePoint(BaseModel):
    period_code: str
    amount_tl: float


class StatementRow(BaseModel):
    line_code: str
    label_tr: str
    display_order: int
    is_subtotal: bool
    is_negative: bool
    bar_base_code: Optional[str] = None
    values: Dict[str, Optional[CellValue]]
    sparkline: List[SparklinePoint]


class RatioRow(BaseModel):
    ratio_code: str
    label_tr: str
    category: str
    unit: str  # 'pct' | 'ratio' | 'tl'
    values: Dict[str, Optional[float]]
    sparkline: List[SparklinePoint]


class StatementsResponse(BaseModel):
    company: CompanyDetailResponse
    view: str
    periods: List[PeriodMeta]
    statements: Dict[str, List[StatementRow]]
    ratios: List[RatioRow]


class CompanyMarketResponse(BaseModel):
    ticker: str
    price_tl: Optional[float] = None
    price_usd: Optional[float] = None
    prev_close_tl: Optional[float] = None
    daily_change_pct: Optional[float] = None
    market_cap_tl: Optional[float] = None
    market_cap_usd: Optional[float] = None
    free_float_pct: Optional[float] = None
    usd_try_rate: Optional[float] = None
    updated_at: Optional[str] = None


class ShareholderItem(BaseModel):
    name: str
    share_pct: float
    is_other: bool = False


class CompanyOwnershipResponse(BaseModel):
    ticker: str
    free_float_pct: Optional[float] = None
    market_cap_tl: Optional[float] = None
    shareholders: List[ShareholderItem] = []
