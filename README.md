# AÇIK BİLANÇO

BIST hisselerinin finansal tablolarını (Gelir Tablosu, Bilanço, Nakit Akış ve türetilmiş oranlar) kayıt gerektirmeyen, sade ve okunur bir arayüzle **tablo içi görselleştirme (inline visual tables)** formatında sunan açık platform.

## Mimari

- **Veritabanı**: PostgreSQL 16 (`db`)
- **Backend / API**: Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic (`api`)
- **Veri Pipeline**: Python KAP/BIST fetcher + YAML kanonik taksonomi eşleştirici + muhasebe denklik doğrulayıcı + APScheduler (`worker`)
- **Frontend**: Next.js 15 (App Router, TypeScript, Tailwind CSS) — ultra-minimal tek açık tema (`web`)
- **Reverse Proxy**: Caddy 2 (`caddy`) — gzip/zstd sıkıştırma ve HTTPS hazır yapılandırma

## Hızlı Başlangıç (Docker)

```bash
cp .env.example .env
docker compose up -d --build
```

Uygulama `http://localhost:8080` adresinde açılır. API açılışta migration'ları ve kanonik kalem sözlüğünü (`line_definitions`) otomatik yükler.

## Veri Pipeline Komutları

Tüm BIST şirket dizinini güncellemek:

```bash
docker compose exec api python -m pipeline.cli sync-companies
```

Belirli hisseler için son 5 yılın (20 dönem) bilançolarını çekmek:

```bash
docker compose exec api python -m pipeline.cli backfill --years 5 --tickers THYAO,TUPRS,BIMAS,ASELS,FROTO,KCHOL,GARAN,AKBNK,TURSG
```

Tüm BIST hisseleri için toplu backfill (rate-limited):

```bash
docker compose exec api python -m pipeline.cli backfill --years 5
```

Tek bir hisseyi güncellemek:

```bash
docker compose exec api python -m pipeline.cli sync-ticker THYAO --years 5
```

Çevrimdışı geliştirme / test için örnek pilot veri yüklemek:

```bash
docker compose exec api python -m pipeline.cli seed-pilot
```

## Testler

```bash
docker compose exec api pytest -v
```

## VPS Üretim Kurulumu

1. `.env` dosyasında güçlü `POSTGRES_PASSWORD` ve alan adınızı tanımlayın.
2. `Caddyfile` içindeki `:80` bloğunu kendi alan adınızla (`acikbilanco.com`) değiştirin; Caddy otomatik Let's Encrypt HTTPS sertifikası alır.
3. `pg_dump` ile günlük veritabanı yedeğini cron'a ekleyin:
   ```bash
   0 3 * * * docker compose -f /opt/open-bilanco/docker-compose.yml exec -T db pg_dump -U openbilanco openbilanco | gzip > /backups/openbilanco-$(date +\%F).sql.gz
   ```

## Yasal Uyarı

Burada yer alan finansal tablolar kamuya açık KAP bildirimlerinden derlenmiştir; yatırım tavsiyesi değildir.
