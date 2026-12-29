from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from typing import Optional

from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.models import Company, Disclosure, FinancialLine, FinancialRatio, LineDefinition
from app.schemas import (
    CellValue,
    CompanyDetailResponse,
    CompanyListItem,
    CompanyListResponse,
    HealthResponse,
    LatestDisclosureItem,
    PeriodMeta,
    RatioRow,
    SectorCount,
    SparklinePoint,
    StatementRow,
    StatementsResponse,
)
from pipeline.mapper import compute_ratios
from pipeline.seed_definitions import load_taxonomy


def get_health(db: Session) -> HealthResponse:
    db.execute(select(1))
    company_count = db.scalar(select(func.count(Company.ticker))) or 0
    disclosure_count = db.scalar(
        select(func.count(Disclosure.id)).where(Disclosure.is_latest_version.is_(True))
    ) or 0
    last_ingested_at: Optional[datetime] = db.scalar(select(func.max(Disclosure.ingested_at)))
    return HealthResponse(
        status="ok",
        db="connected",
        company_count=int(company_count),
        disclosure_count=int(disclosure_count),
        last_ingested_at=last_ingested_at,
    )


def list_sectors(db: Session) -> list[SectorCount]:
    rows = db.execute(
        select(Company.sector, func.count(Company.ticker).label("cnt"))
        .where(Company.is_active.is_(True))
        .group_by(Company.sector)
        .order_by(desc("cnt"), Company.sector.asc())
    ).all()
    return [SectorCount(sector=r.sector, count=int(r.cnt)) for r in rows]


def list_companies(
    db: Session,
    q: Optional[str] = None,
    sector: Optional[str] = None,
    page: int = 1,
    page_size: int = 60,
) -> CompanyListResponse:
    page = max(1, page)
    page_size = max(1, min(page_size, 200))

    latest_subq = (
        select(
            Disclosure.ticker,
            Disclosure.period_code,
            Disclosure.published_at,
            func.row_number()
            .over(
                partition_by=Disclosure.ticker,
                order_by=(Disclosure.period_year.desc(), Disclosure.period_month.desc()),
            )
            .label("rn"),
        )
        .where(Disclosure.is_latest_version.is_(True))
        .subquery()
    )

    stmt = (
        select(
            Company.ticker,
            Company.name,
            Company.sector,
            Company.template_type,
            Company.kap_oid,
            latest_subq.c.period_code.label("latest_period_code"),
            latest_subq.c.published_at.label("latest_published_at"),
        )
        .outerjoin(
            latest_subq,
            (Company.ticker == latest_subq.c.ticker) & (latest_subq.c.rn == 1),
        )
        .where(Company.is_active.is_(True))
    )

    count_stmt = select(func.count(Company.ticker)).where(Company.is_active.is_(True))

    if q and q.strip():
        needle = f"%{q.strip()}%"
        cond = or_(Company.ticker.ilike(needle), Company.name.ilike(needle), Company.sector.ilike(needle))
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    if sector and sector.strip() and sector.strip().lower() != "tümü":
        stmt = stmt.where(Company.sector == sector.strip())
        count_stmt = count_stmt.where(Company.sector == sector.strip())

    total = int(db.scalar(count_stmt) or 0)

    # Sort companies with statements first, then alphabetically
    rows = db.execute(
        stmt.order_by(
            latest_subq.c.published_at.is_(None).asc(),
            Company.ticker.asc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    items = [
        CompanyListItem(
            ticker=r.ticker,
            name=r.name,
            sector=r.sector,
            template_type=r.template_type,
            latest_period_code=r.latest_period_code,
            latest_published_at=r.latest_published_at,
            kap_oid=r.kap_oid,
        )
        for r in rows
    ]
    return CompanyListResponse(items=items, total=total, page=page, page_size=page_size)


def list_latest_disclosures(db: Session, limit: int = 15) -> list[LatestDisclosureItem]:
    limit = max(1, min(limit, 50))
    taxonomy = load_taxonomy()["templates"]

    # Pick each company's most recent period, then sort by published_at DESC
    ranked_subq = (
        select(
            Disclosure.id,
            Disclosure.ticker,
            Disclosure.period_code,
            Disclosure.published_at,
            Disclosure.kap_url,
            Disclosure.tms29_applied,
            func.row_number()
            .over(
                partition_by=Disclosure.ticker,
                order_by=(Disclosure.period_year.desc(), Disclosure.period_month.desc()),
            )
            .label("rn"),
        )
        .where(Disclosure.is_latest_version.is_(True))
        .subquery()
    )

    rows = db.execute(
        select(
            ranked_subq.c.id,
            ranked_subq.c.ticker,
            ranked_subq.c.period_code,
            ranked_subq.c.published_at,
            ranked_subq.c.kap_url,
            ranked_subq.c.tms29_applied,
            Company.name,
            Company.sector,
            Company.template_type,
        )
        .join(Company, Company.ticker == ranked_subq.c.ticker)
        .where(ranked_subq.c.rn == 1)
        .order_by(ranked_subq.c.published_at.desc(), ranked_subq.c.ticker.asc())
        .limit(limit)
    ).all()

    if not rows:
        return []

    disc_ids = [r.id for r in rows]
    line_rows = db.scalars(
        select(FinancialLine).where(
            FinancialLine.disclosure_id.in_(disc_ids),
            FinancialLine.statement_type == "income",
            FinancialLine.line_code.in_(
                ["revenue", "interest_income", "earned_premiums", "net_income"]
            ),
        )
    ).all()
    lines_by_disc: dict[int, dict[str, FinancialLine]] = defaultdict(dict)
    for fl in line_rows:
        lines_by_disc[fl.disclosure_id][fl.line_code] = fl

    items: list[LatestDisclosureItem] = []
    for r in rows:
        tpl_cfg = taxonomy.get(r.template_type, taxonomy["standard"])
        hl_code = tpl_cfg["headline_line"]
        hl_label = tpl_cfg["headline_label"]
        lmap = lines_by_disc.get(r.id, {})
        hl = lmap.get(hl_code)
        ni = lmap.get("net_income")
        items.append(
            LatestDisclosureItem(
                ticker=r.ticker,
                name=r.name,
                sector=r.sector,
                template_type=r.template_type,
                period_code=r.period_code,
                published_at=r.published_at,
                kap_url=r.kap_url,
                tms29_applied=r.tms29_applied,
                headline_label=hl_label,
                headline_amount_tl=hl.amount_tl if hl else None,
                headline_yoy_pct=float(hl.yoy_pct) if hl and hl.yoy_pct is not None else None,
                net_income_tl=ni.amount_tl if ni else None,
                net_income_yoy_pct=float(ni.yoy_pct) if ni and ni.yoy_pct is not None else None,
            )
        )
    return items


def get_company_detail(db: Session, ticker: str) -> Optional[CompanyDetailResponse]:
    comp = db.get(Company, ticker.upper().strip())
    if comp is None:
        return None
    discs = list(
        db.scalars(
            select(Disclosure)
            .where(Disclosure.ticker == comp.ticker, Disclosure.is_latest_version.is_(True))
            .order_by(Disclosure.period_year.desc(), Disclosure.period_month.desc())
        )
    )
    periods = [
        PeriodMeta(
            period_code=d.period_code,
            period_year=d.period_year,
            period_month=d.period_month,
            kap_disclosure_id=d.kap_disclosure_id,
            kap_url=d.kap_url,
            published_at=d.published_at,
            tms29_applied=d.tms29_applied,
        )
        for d in discs
    ]
    kap_profile_url = (
        f"https://www.kap.org.tr/tr/sirket-bilgileri/ozet/{comp.kap_oid}"
        if comp.kap_oid
        else None
    )
    return CompanyDetailResponse(
        ticker=comp.ticker,
        name=comp.name,
        sector=comp.sector,
        template_type=comp.template_type,
        kap_oid=comp.kap_oid,
        kap_profile_url=kap_profile_url,
        periods=periods,
    )


def get_company_statements(
    db: Session,
    ticker: str,
    view: str = "all",
    limit: int = 5,
) -> Optional[StatementsResponse]:
    detail = get_company_detail(db, ticker)
    if detail is None:
        return None

    view_norm = "annual" if view == "annual" else "all"
    limit = max(1, min(limit, 60))

    query = (
        select(Disclosure)
        .where(Disclosure.ticker == detail.ticker, Disclosure.is_latest_version.is_(True))
    )
    if view_norm == "annual":
        query = query.where(Disclosure.period_month == 12)
    all_discs = list(
        db.scalars(query.order_by(Disclosure.period_year.desc(), Disclosure.period_month.desc()))
    )

    # Display up to `limit` newest periods; sparkline uses up to 20 chronological periods
    window_size = max(limit, 20)
    window_discs = all_discs[:window_size]
    displayed_discs = all_discs[:limit]
    sparkline_discs = list(reversed(all_discs[:20]))
    all_ids = [d.id for d in window_discs]

    displayed_periods = [
        PeriodMeta(
            period_code=d.period_code,
            period_year=d.period_year,
            period_month=d.period_month,
            kap_disclosure_id=d.kap_disclosure_id,
            kap_url=d.kap_url,
            published_at=d.published_at,
            tms29_applied=d.tms29_applied,
        )
        for d in displayed_discs
    ]

    # Fetch line definitions for this template
    defs = list(
        db.scalars(
            select(LineDefinition)
            .where(LineDefinition.template_type == detail.template_type)
            .order_by(LineDefinition.statement_type.asc(), LineDefinition.display_order.asc())
        )
    )

    # Fetch financial lines for sparkline + displayed window
    lines_map: dict[tuple[int, str, str], FinancialLine] = {}
    ratios_map: dict[tuple[int, str], float] = {}
    if all_ids:
        for fl in db.scalars(
            select(FinancialLine).where(FinancialLine.disclosure_id.in_(all_ids))
        ):
            lines_map[(fl.disclosure_id, fl.statement_type, fl.line_code)] = fl
        for fr in db.scalars(
            select(FinancialRatio).where(FinancialRatio.disclosure_id.in_(all_ids))
        ):
            if fr.value is not None:
                ratios_map[(fr.disclosure_id, fr.ratio_code)] = float(fr.value)

        # Backfill missing ratios on-the-fly and repair any stale negative values
        # caused by the historical liability/deposit sign convention bug.
        for disc in window_discs:
            mapped: dict[str, dict[str, int]] = {}
            for (d_id, stmt_type, line_code), fl in lines_map.items():
                if d_id == disc.id:
                    mapped.setdefault(stmt_type, {})[line_code] = fl.amount_tl
            computed = compute_ratios(detail.template_type, mapped, disc.period_month)
            for rc, rv in computed.items():
                if rv is None:
                    continue
                key = (disc.id, rc)
                if key not in ratios_map or (
                    rc in ("current_ratio", "loans_to_deposits") and ratios_map[key] < 0
                ):
                    ratios_map[key] = float(rv)

    statements_out: dict[str, list[StatementRow]] = {}
    for d_def in defs:
        stmt_list = statements_out.setdefault(d_def.statement_type, [])
        values: dict[str, Optional[CellValue]] = {}
        has_any_data = False
        for disc in displayed_discs:
            fl = lines_map.get((disc.id, d_def.statement_type, d_def.line_code))
            if fl is not None:
                has_any_data = True
                values[disc.period_code] = CellValue(
                    amount_tl=fl.amount_tl,
                    vertical_pct=float(fl.vertical_pct) if fl.vertical_pct is not None else None,
                    yoy_pct=float(fl.yoy_pct) if fl.yoy_pct is not None else None,
                )
            else:
                values[disc.period_code] = None

        spark: list[SparklinePoint] = []
        for disc in sparkline_discs:
            fl = lines_map.get((disc.id, d_def.statement_type, d_def.line_code))
            if fl is not None:
                spark.append(SparklinePoint(period_code=disc.period_code, amount_tl=float(fl.amount_tl)))

        if has_any_data or spark:
            stmt_list.append(
                StatementRow(
                    line_code=d_def.line_code,
                    label_tr=d_def.label_tr,
                    display_order=d_def.display_order,
                    is_subtotal=d_def.is_subtotal,
                    is_negative=d_def.is_negative,
                    bar_base_code=d_def.bar_base_code,
                    values=values,
                    sparkline=spark,
                )
            )

    # Remove empty statement tabs (e.g. cashflow when not available)
    statements_out = {k: v for k, v in statements_out.items() if v}

    ratio_defs = load_taxonomy()["templates"][detail.template_type].get("ratios", [])
    ratios_out: list[RatioRow] = []
    for rdef in ratio_defs:
        rcode = rdef["code"]
        vals: dict[str, Optional[float]] = {}
        has_any = False
        for disc in displayed_discs:
            v = ratios_map.get((disc.id, rcode))
            vals[disc.period_code] = v
            if v is not None:
                has_any = True
        spark = []
        for disc in sparkline_discs:
            v = ratios_map.get((disc.id, rcode))
            if v is not None:
                spark.append(SparklinePoint(period_code=disc.period_code, amount_tl=v))
        if has_any or spark:
            ratios_out.append(
                RatioRow(
                    ratio_code=rcode,
                    label_tr=rdef["label_tr"],
                    category=rdef.get("category", "Genel"),
                    unit=rdef.get("unit", "pct"),
                    values=vals,
                    sparkline=spark,
                )
            )

    return StatementsResponse(
        company=detail,
        view=view_norm,
        periods=displayed_periods,
        statements=statements_out,
        ratios=ratios_out,
    )
