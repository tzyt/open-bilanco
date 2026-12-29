from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    CHAR,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Company(Base):
    __tablename__ = "companies"

    ticker: Mapped[str] = mapped_column(String(12), primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    sector: Mapped[str] = mapped_column(Text, nullable=False)
    template_type: Mapped[str] = mapped_column(String(16), nullable=False, default="standard")
    kap_oid: Mapped[Optional[str]] = mapped_column(String(64), unique=True, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    disclosures: Mapped[list["Disclosure"]] = relationship("Disclosure", back_populates="company")


class LineDefinition(Base):
    __tablename__ = "line_definitions"

    template_type: Mapped[str] = mapped_column(String(16), primary_key=True)
    statement_type: Mapped[str] = mapped_column(String(16), primary_key=True)
    line_code: Mapped[str] = mapped_column(String(48), primary_key=True)
    label_tr: Mapped[str] = mapped_column(Text, nullable=False)
    display_order: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    is_subtotal: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_negative: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    bar_base_code: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)


class Disclosure(Base):
    __tablename__ = "disclosures"
    __table_args__ = (
        Index(
            "idx_disclosures_ticker_latest",
            "ticker",
            "period_year",
            "period_month",
            postgresql_where=text("is_latest_version = TRUE"),
        ),
        Index(
            "idx_disclosures_published",
            "published_at",
            postgresql_where=text("is_latest_version = TRUE"),
        ),
    )

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True
    )
    ticker: Mapped[str] = mapped_column(String(12), ForeignKey("companies.ticker"), nullable=False)
    period_year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    period_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    period_code: Mapped[str] = mapped_column(String(7), nullable=False)
    kap_disclosure_id: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    kap_url: Mapped[str] = mapped_column(Text, nullable=False)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    is_latest_version: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    tms29_applied: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    raw_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    ingested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    company: Mapped[Company] = relationship("Company", back_populates="disclosures")
    lines: Mapped[list["FinancialLine"]] = relationship(
        "FinancialLine", back_populates="disclosure", cascade="all, delete-orphan"
    )
    ratios: Mapped[list["FinancialRatio"]] = relationship(
        "FinancialRatio", back_populates="disclosure", cascade="all, delete-orphan"
    )


class FinancialLine(Base):
    __tablename__ = "financial_lines"

    disclosure_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("disclosures.id", ondelete="CASCADE"), primary_key=True
    )
    statement_type: Mapped[str] = mapped_column(String(16), primary_key=True)
    line_code: Mapped[str] = mapped_column(String(48), primary_key=True)
    amount_tl: Mapped[int] = mapped_column(BigInteger, nullable=False)
    vertical_pct: Mapped[Optional[Decimal]] = mapped_column(Numeric(8, 2), nullable=True)
    yoy_pct: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)

    disclosure: Mapped[Disclosure] = relationship("Disclosure", back_populates="lines")


class FinancialRatio(Base):
    __tablename__ = "financial_ratios"

    disclosure_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("disclosures.id", ondelete="CASCADE"), primary_key=True
    )
    ratio_code: Mapped[str] = mapped_column(String(48), primary_key=True)
    value: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)

    disclosure: Mapped[Disclosure] = relationship("Disclosure", back_populates="ratios")


class IngestionLog(Base):
    __tablename__ = "ingestion_logs"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True
    )
    ticker: Mapped[Optional[str]] = mapped_column(String(12), nullable=True)
    period_code: Mapped[Optional[str]] = mapped_column(String(7), nullable=True)
    kap_disclosure_id: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
