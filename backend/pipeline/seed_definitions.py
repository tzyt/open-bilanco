from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import LineDefinition

TAXONOMY_PATH = Path(__file__).with_name("taxonomy.yaml")


@lru_cache
def load_taxonomy() -> dict[str, Any]:
    with TAXONOMY_PATH.open("r", encoding="utf-8") as fh:
        return yaml.safe_load(fh)


def seed_line_definitions(db: Session) -> int:
    taxonomy = load_taxonomy()
    rows: list[dict[str, Any]] = []

    for template_type, tpl_cfg in taxonomy["templates"].items():
        for statement_type, stmt_cfg in tpl_cfg["statements"].items():
            bar_base_code = stmt_cfg.get("bar_base_code")
            for line in stmt_cfg["lines"]:
                rows.append(
                    {
                        "template_type": template_type,
                        "statement_type": statement_type,
                        "line_code": line["code"],
                        "label_tr": line["label_tr"],
                        "display_order": int(line["order"]),
                        "is_subtotal": bool(line.get("is_subtotal", False)),
                        "is_negative": bool(line.get("is_negative", False)),
                        "bar_base_code": bar_base_code,
                    }
                )

    dialect = db.bind.dialect.name if db.bind is not None else ""
    if dialect == "postgresql":
        stmt = pg_insert(LineDefinition).values(rows)
        stmt = stmt.on_conflict_do_update(
            index_elements=["template_type", "statement_type", "line_code"],
            set_={
                "label_tr": stmt.excluded.label_tr,
                "display_order": stmt.excluded.display_order,
                "is_subtotal": stmt.excluded.is_subtotal,
                "is_negative": stmt.excluded.is_negative,
                "bar_base_code": stmt.excluded.bar_base_code,
            },
        )
        db.execute(stmt)
    else:
        for row in rows:
            existing = db.get(
                LineDefinition,
                (row["template_type"], row["statement_type"], row["line_code"]),
            )
            if existing is None:
                db.add(LineDefinition(**row))
            else:
                existing.label_tr = row["label_tr"]
                existing.display_order = row["display_order"]
                existing.is_subtotal = row["is_subtotal"]
                existing.is_negative = row["is_negative"]
                existing.bar_base_code = row["bar_base_code"]

    db.commit()
    return len(rows)
