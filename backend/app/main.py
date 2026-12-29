from __future__ import annotations

import hashlib
import json
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Company
from app.schemas import (
    CompanyDetailResponse,
    CompanyListResponse,
    CompanyMarketResponse,
    CompanyOwnershipResponse,
    HealthResponse,
    LatestDisclosureItem,
    SectorCount,
    StatementsResponse,
)
from app.services.logos import get_company_logo
from app.services.market import get_company_market, get_company_ownership
from app.services.statements import (
    get_company_detail,
    get_company_statements,
    get_health,
    list_companies,
    list_latest_disclosures,
    list_sectors,
)

settings = get_settings()

app = FastAPI(
    title="AÇIK BİLANÇO API",
    version="1.0.0",
    description="BIST finansal tabloları için salt okuma API servisi.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


def _apply_cache_headers(response: Response, payload_obj: object) -> None:
    raw = json.dumps(payload_obj, default=str, sort_keys=True, ensure_ascii=False).encode("utf-8")
    etag = f'W/"{hashlib.md5(raw).hexdigest()}"'
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=3600"


@app.get("/api/v1/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)) -> HealthResponse:
    return get_health(db)


@app.get("/api/v1/sectors", response_model=list[SectorCount])
def sectors(response: Response, db: Session = Depends(get_db)) -> list[SectorCount]:
    data = list_sectors(db)
    _apply_cache_headers(response, [item.model_dump() for item in data])
    return data


@app.get("/api/v1/companies", response_model=CompanyListResponse)
def companies(
    response: Response,
    q: Optional[str] = Query(default=None, max_length=64),
    sector: Optional[str] = Query(default=None, max_length=64),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=60, ge=1, le=200),
    db: Session = Depends(get_db),
) -> CompanyListResponse:
    data = list_companies(db, q=q, sector=sector, page=page, page_size=page_size)
    _apply_cache_headers(response, data.model_dump())
    return data


@app.get("/api/v1/companies/latest", response_model=list[LatestDisclosureItem])
def latest_companies(
    response: Response,
    limit: int = Query(default=15, ge=1, le=50),
    db: Session = Depends(get_db),
) -> list[LatestDisclosureItem]:
    data = list_latest_disclosures(db, limit=limit)
    _apply_cache_headers(response, [item.model_dump() for item in data])
    return data


@app.get("/api/v1/companies/{ticker}", response_model=CompanyDetailResponse)
def company_detail(
    ticker: str,
    response: Response,
    db: Session = Depends(get_db),
) -> CompanyDetailResponse:
    data = get_company_detail(db, ticker)
    if data is None:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı.")
    _apply_cache_headers(response, data.model_dump())
    return data


@app.get("/api/v1/companies/{ticker}/statements", response_model=StatementsResponse)
def company_statements(
    ticker: str,
    response: Response,
    view: str = Query(default="all", pattern="^(all|annual)$"),
    limit: int = Query(default=5, ge=1, le=60),
    db: Session = Depends(get_db),
) -> StatementsResponse:
    data = get_company_statements(db, ticker, view=view, limit=limit)
    if data is None:
        raise HTTPException(status_code=404, detail="Şirket veya mali tablo bulunamadı.")
    _apply_cache_headers(response, data.model_dump())
    return data


@app.get("/api/v1/companies/{ticker}/market", response_model=CompanyMarketResponse)
def company_market(
    ticker: str,
    response: Response,
    db: Session = Depends(get_db),
) -> CompanyMarketResponse:
    comp = db.get(Company, ticker.upper().strip())
    if comp is None:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı.")
    data = get_company_market(comp.ticker)
    response.headers["Cache-Control"] = "public, max-age=60, stale-while-revalidate=300"
    return data


@app.get("/api/v1/companies/{ticker}/ownership", response_model=CompanyOwnershipResponse)
def company_ownership(
    ticker: str,
    response: Response,
    db: Session = Depends(get_db),
) -> CompanyOwnershipResponse:
    comp = db.get(Company, ticker.upper().strip())
    if comp is None:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı.")
    data = get_company_ownership(comp.ticker)
    response.headers["Cache-Control"] = "public, max-age=3600, stale-while-revalidate=43200"
    return data


@app.get("/api/v1/companies/{ticker}/logo")
def company_logo(
    ticker: str,
    db: Session = Depends(get_db),
) -> Response:
    comp = db.get(Company, ticker.upper().strip())
    if comp is None:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı.")
    logo = get_company_logo(comp.ticker)
    if logo is None:
        raise HTTPException(status_code=404, detail="Logo bulunamadı.")
    payload, media_type = logo
    return Response(
        content=payload,
        media_type=media_type,
        headers={
            "Cache-Control": "public, max-age=604800, stale-while-revalidate=2592000",
        },
    )
