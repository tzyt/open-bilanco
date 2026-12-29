import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">404</p>
      <h1 className="mt-2 text-2xl font-semibold text-ink">Şirket bulunamadı</h1>
      <p className="mt-2 max-w-sm text-sm text-ink-muted">
        Aradığınız BIST hisse kodu dizinde yer almıyor veya henüz finansal tablosu
        eklenmemiş olabilir.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-md bg-ink px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
      >
        Ana sayfaya dön
      </Link>
    </div>
  );
}
