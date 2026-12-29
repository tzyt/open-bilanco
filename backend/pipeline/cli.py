from __future__ import annotations

import argparse
import concurrent.futures
import logging
import sys

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Company, Disclosure
from pipeline.fetcher import PublicDataFetcher, sync_ticker_history, upsert_company
from pipeline.seed_definitions import load_taxonomy, seed_line_definitions
from pipeline.seed_pilot import seed_pilot_data

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("pipeline.cli")


def cmd_seed_definitions(_args: argparse.Namespace) -> None:
    with SessionLocal() as db:
        count = seed_line_definitions(db)
        logger.info("Kanonik kalem sözlüğü yüklendi: %d satır.", count)


def cmd_seed_pilot(_args: argparse.Namespace) -> None:
    with SessionLocal() as db:
        count = seed_pilot_data(db)
        logger.info("Pilot geliştirme verisi yüklendi: %d bildirim.", count)


def cmd_sync_companies(_args: argparse.Namespace) -> None:
    with SessionLocal() as db, PublicDataFetcher() as fetcher:
        companies = fetcher.fetch_bist_companies()
        for info in companies:
            upsert_company(db, info)
        db.commit()
        logger.info("BIST şirket dizini güncellendi: %d şirket.", len(companies))


def cmd_sync_ticker(args: argparse.Namespace) -> None:
    with SessionLocal() as db, PublicDataFetcher() as fetcher:
        counts = sync_ticker_history(db, fetcher, args.ticker, years=args.years, force=args.force)
        logger.info("%s senkronize edildi: %s", args.ticker.upper(), counts)


def cmd_backfill(args: argparse.Namespace) -> None:
    with SessionLocal() as db, PublicDataFetcher(delay_sec=args.delay) as fetcher:
        if args.tickers:
            tickers = [t.strip().upper() for t in args.tickers.split(",") if t.strip()]
        elif args.index:
            members = fetcher.fetch_kap_index_members(args.index)
            for m in members:
                if db.get(Company, m["ticker"]) is not None:
                    upsert_company(
                        db,
                        {"ticker": m["ticker"], "name": m["name"], "kap_oid": m["kap_oid"]},
                    )
                else:
                    upsert_company(db, m)
            db.commit()
            tickers = sorted(m["ticker"] for m in members)
            logger.info("%s endeksi yüklendi: %d hisse.", args.index.upper(), len(tickers))
        else:
            tickers = list(
                db.scalars(
                    select(Company.ticker).where(Company.is_active.is_(True)).order_by(Company.ticker.asc())
                )
            )
        if args.only_missing:
            existing_tickers = set(
                db.scalars(
                    select(Disclosure.ticker)
                    .where(Disclosure.is_latest_version.is_(True))
                    .distinct()
                )
            )
            before_count = len(tickers)
            tickers = [t for t in tickers if t not in existing_tickers]
            logger.info(
                "Mevcut bilançosu olan %d hisse atlandı; kalan: %d hisse.",
                before_count - len(tickers),
                len(tickers),
            )
        if args.limit:
            tickers = tickers[: args.limit]
        logger.info("Backfill başlıyor: %d hisse, son %d yıl.", len(tickers), args.years)
        totals = {"inserted": 0, "restated": 0, "updated": 0, "skipped": 0, "error": 0}
        if args.workers <= 1:
            for idx, ticker in enumerate(tickers, start=1):
                counts = sync_ticker_history(
                    db,
                    fetcher,
                    ticker,
                    years=args.years,
                    force=args.force,
                    skip_kap_meta=args.skip_kap_meta,
                )
                for k, v in counts.items():
                    totals[k] = totals.get(k, 0) + v
                logger.info("[%d/%d] %s -> %s", idx, len(tickers), ticker, counts)
        else:
            load_taxonomy()

            def _run_one(t: str) -> tuple[str, dict[str, int]]:
                try:
                    with SessionLocal() as wdb, PublicDataFetcher(delay_sec=args.delay) as wf:
                        c = sync_ticker_history(
                            wdb,
                            wf,
                            t,
                            years=args.years,
                            force=args.force,
                            skip_kap_meta=args.skip_kap_meta,
                        )
                        return t, c
                except Exception as exc:
                    logger.warning("Beklenmeyen hata (%s): %s", t, exc)
                    return t, {"inserted": 0, "restated": 0, "updated": 0, "skipped": 0, "error": 1}

            with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
                futures = {pool.submit(_run_one, t): t for t in tickers}
                for idx, fut in enumerate(concurrent.futures.as_completed(futures), start=1):
                    ticker, counts = fut.result()
                    for k, v in counts.items():
                        totals[k] = totals.get(k, 0) + v
                    logger.info("[%d/%d] %s -> %s", idx, len(tickers), ticker, counts)
        logger.info("Backfill tamamlandı. Toplam: %s", totals)


def cmd_sync_latest(args: argparse.Namespace) -> None:
    with SessionLocal() as db, PublicDataFetcher() as fetcher:
        tickers = list(
            db.scalars(
                select(Company.ticker).where(Company.is_active.is_(True)).order_by(Company.ticker.asc())
            )
        )
        if args.limit:
            tickers = tickers[: args.limit]
        for ticker in tickers:
            counts = sync_ticker_history(db, fetcher, ticker, years=2)
            if counts.get("inserted") or counts.get("restated"):
                logger.info("Yeni veri %s -> %s", ticker, counts)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="AÇIK BİLANÇO veri pipeline CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_def = sub.add_parser("seed-definitions", help="Kanonik kalem sözlüğünü yükle")
    p_def.set_defaults(func=cmd_seed_definitions)

    p_pilot = sub.add_parser("seed-pilot", help="Çevrimdışı örnek pilot veri yükle")
    p_pilot.set_defaults(func=cmd_seed_pilot)

    p_comp = sub.add_parser("sync-companies", help="BIST şirket listesini güncelle")
    p_comp.set_defaults(func=cmd_sync_companies)

    p_one = sub.add_parser("sync-ticker", help="Tek bir hisseyi senkronize et")
    p_one.add_argument("ticker", help="BIST hisse kodu (örn: THYAO)")
    p_one.add_argument("--years", type=int, default=5)
    p_one.add_argument("--force", action="store_true", help="Değişmeyen dönemleri yeniden eşle ve eksik kalemleri doldur")
    p_one.set_defaults(func=cmd_sync_ticker)

    p_bf = sub.add_parser("backfill", help="Toplu tarihsel veri çekimi")
    p_bf.add_argument("--years", type=int, default=5)
    p_bf.add_argument("--tickers", type=str, default=None, help="Virgülle ayrılmış hisseler")
    p_bf.add_argument("--index", type=str, default=None, help="KAP endeks kodu (örn: XU100, XU030)")
    p_bf.add_argument("--delay", type=float, default=None, help="İstekler arası bekleme süresi (sn)")
    p_bf.add_argument("--limit", type=int, default=None)
    p_bf.add_argument("--force", action="store_true", help="Değişmeyen dönemleri yeniden eşle ve eksik kalemleri doldur")
    p_bf.add_argument("--skip-kap-meta", action="store_true", help="KAP FR bildirim meta verisi sorgusunu atla")
    p_bf.add_argument("--only-missing", action="store_true", help="Veritabanında hiç bilançosu olmayan hisseleri çek")
    p_bf.add_argument("--workers", type=int, default=1, help="Eşzamanlı iş parçacığı sayısı (varsayılan: 1)")
    p_bf.set_defaults(func=cmd_backfill)

    p_lat = sub.add_parser("sync-latest", help="Son 2 yılı artımlı tara")
    p_lat.add_argument("--limit", type=int, default=None)
    p_lat.set_defaults(func=cmd_sync_latest)

    return parser


def main(argv: list[str] | None = None) -> None:
    parser = build_parser()
    args = parser.parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main(sys.argv[1:])
