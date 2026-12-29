"""Initial Open Bilanço schema.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-26
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "companies",
        sa.Column("ticker", sa.String(12), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("sector", sa.Text(), nullable=False),
        sa.Column("template_type", sa.String(16), nullable=False, server_default="standard"),
        sa.Column("kap_oid", sa.String(64), nullable=True, unique=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("TRUE")),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_table(
        "line_definitions",
        sa.Column("template_type", sa.String(16), nullable=False),
        sa.Column("statement_type", sa.String(16), nullable=False),
        sa.Column("line_code", sa.String(48), nullable=False),
        sa.Column("label_tr", sa.Text(), nullable=False),
        sa.Column("display_order", sa.SmallInteger(), nullable=False),
        sa.Column("is_subtotal", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("is_negative", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("bar_base_code", sa.String(48), nullable=True),
        sa.PrimaryKeyConstraint("template_type", "statement_type", "line_code"),
    )

    op.create_table(
        "disclosures",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("ticker", sa.String(12), sa.ForeignKey("companies.ticker"), nullable=False),
        sa.Column("period_year", sa.SmallInteger(), nullable=False),
        sa.Column("period_month", sa.SmallInteger(), nullable=False),
        sa.Column("period_code", sa.String(7), nullable=False),
        sa.Column("kap_disclosure_id", sa.String(32), nullable=False, unique=True),
        sa.Column("kap_url", sa.Text(), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "is_latest_version", sa.Boolean(), nullable=False, server_default=sa.text("TRUE")
        ),
        sa.Column("tms29_applied", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("raw_hash", sa.CHAR(64), nullable=False),
        sa.Column(
            "ingested_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_index(
        "idx_disclosures_ticker_latest",
        "disclosures",
        ["ticker", sa.text("period_year DESC"), sa.text("period_month DESC")],
        postgresql_where=sa.text("is_latest_version = TRUE"),
    )
    op.create_index(
        "idx_disclosures_published",
        "disclosures",
        [sa.text("published_at DESC")],
        postgresql_where=sa.text("is_latest_version = TRUE"),
    )

    op.create_table(
        "financial_lines",
        sa.Column(
            "disclosure_id",
            sa.BigInteger(),
            sa.ForeignKey("disclosures.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("statement_type", sa.String(16), nullable=False),
        sa.Column("line_code", sa.String(48), nullable=False),
        sa.Column("amount_tl", sa.BigInteger(), nullable=False),
        sa.Column("vertical_pct", sa.Numeric(8, 2), nullable=True),
        sa.Column("yoy_pct", sa.Numeric(10, 2), nullable=True),
        sa.PrimaryKeyConstraint("disclosure_id", "statement_type", "line_code"),
    )

    op.create_table(
        "financial_ratios",
        sa.Column(
            "disclosure_id",
            sa.BigInteger(),
            sa.ForeignKey("disclosures.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("ratio_code", sa.String(48), nullable=False),
        sa.Column("value", sa.Numeric(10, 4), nullable=True),
        sa.PrimaryKeyConstraint("disclosure_id", "ratio_code"),
    )

    op.create_table(
        "ingestion_logs",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("ticker", sa.String(12), nullable=True),
        sa.Column("period_code", sa.String(7), nullable=True),
        sa.Column("kap_disclosure_id", sa.String(32), nullable=True),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )


def downgrade() -> None:
    op.drop_table("ingestion_logs")
    op.drop_table("financial_ratios")
    op.drop_table("financial_lines")
    op.drop_index("idx_disclosures_published", table_name="disclosures")
    op.drop_index("idx_disclosures_ticker_latest", table_name="disclosures")
    op.drop_table("disclosures")
    op.drop_table("line_definitions")
    op.drop_table("companies")
