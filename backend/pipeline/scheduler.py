from __future__ import annotations

import logging
from datetime import datetime
from zoneinfo import ZoneInfo

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select

from app.db import SessionLocal
from app.models import Company
from pipeline.fetcher import PublicDataFetcher, sync_ticker_history, upsert_company

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("pipeline.scheduler")

EARNINGS_MONTHS = {2, 3, 4, 5, 7, 8, 10, 11}
IST_TZ = ZoneInfo("Europe/Istanbul")


def run_incremental_sync() -> None:
    now_ist = datetime.now(IST_TZ)
    is_earnings_season = now_ist.month in EARNINGS_MONTHS
    logger.info(
        "Periyodik KAP/BIST taraması başladı (sezon=%s, saat=%02d:%02d).",
        is_earnings_season,
        now_ist.hour,
        now_ist.minute,
    )
    with SessionLocal() as db, PublicDataFetcher() as fetcher:
        try:
            companies = fetcher.fetch_bist_companies()
            for info in companies:
                upsert_company(db, info)
            db.commit()
            logger.info("Şirket listesi güncellendi: %d şirket.", len(companies))
        except Exception as exc:
            logger.warning("Şirket listesi güncellenemedi: %s", exc)

        tickers = list(
            db.scalars(
                select(Company.ticker).where(Company.is_active.is_(True)).order_by(Company.ticker.asc())
            )
        )
        # During normal months sync recent 2 years; during earnings season check current & prior year
        for ticker in tickers:
            try:
                counts = sync_ticker_history(db, fetcher, ticker, years=2)
                if counts.get("inserted") or counts.get("restated"):
                    logger.info("Güncellendi %s: %s", ticker, counts)
            except Exception as exc:
                logger.warning("Hisse tarama hatası (%s): %s", ticker, exc)

    logger.info("Periyodik tarama tamamlandı.")


def main() -> None:
    scheduler = BlockingScheduler(timezone=IST_TZ)
    # Normal months: twice daily (09:00 & 20:00 TRT)
    scheduler.add_job(
        run_incremental_sync,
        CronTrigger(month="1,6,9,12", hour="9,20", minute=0, timezone=IST_TZ),
        id="sync_normal",
        max_instances=1,
        coalesce=True,
    )
    # Earnings season months: hourly
    scheduler.add_job(
        run_incremental_sync,
        CronTrigger(month="2,3,4,5,7,8,10,11", minute=5, timezone=IST_TZ),
        id="sync_earnings_hourly",
        max_instances=1,
        coalesce=True,
    )
    logger.info("AÇIK BİLANÇO worker zamanlayıcısı başlatıldı (Europe/Istanbul).")
    scheduler.start()


if __name__ == "__main__":
    main()
