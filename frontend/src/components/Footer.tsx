import { formatDateTR } from "@/lib/format";

interface FooterProps {
  lastIngestedAt?: string | null;
}

export function Footer({ lastIngestedAt }: FooterProps) {
  return (
    <footer className="mt-16 border-t border-line bg-surface-subtle/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-medium text-ink-secondary">
            AÇIK BİLANÇO · Kayıtsız, ücretsiz, reklamsız BIST finansal tablo arşivi
          </p>
          <p>
            Burada yer alan finansal tablolar kamuya açık KAP bildirimlerinden derlenmiştir; yatırım
            tavsiyesi değildir.
          </p>
        </div>
        <div className="shrink-0 text-ink-subtle sm:text-right">
          <p>Kaynak: Kamuyu Aydınlatma Platformu (KAP)</p>
          {lastIngestedAt && <p>Son güncelleme: {formatDateTR(lastIngestedAt)}</p>}
        </div>
      </div>
    </footer>
  );
}
