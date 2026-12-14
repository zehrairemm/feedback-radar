import Image from "next/image";
import { deleteScreenshot } from "@/app/actions";
import type { Dashboard } from "@/lib/queries";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function ScreenshotGallery({ screenshots, total }: Pick<Dashboard, "screenshots"> & { total: number }) {
  if (screenshots.length === 0) {
    return <p className="text-sm text-muted">Henüz ekran görüntüsü yok.</p>;
  }
  return (
    <div className="space-y-2">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {screenshots.map((s) => (
          <li key={s.id} className="group overflow-hidden rounded-lg border border-border bg-background">
            <a href={`/api/screenshots/${s.id}`} target="_blank" rel="noopener" className="block">
              {/* next/image küçük önizleme üretir ve görünür olana kadar yüklemez */}
              <Image
                src={`/api/screenshots/${s.id}`}
                alt={`Ekran görüntüsü: ${s.originalName}`}
                width={s.width}
                height={s.height}
                sizes="(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw"
                className="h-44 w-full object-cover object-top"
              />
            </a>
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs text-muted">
              <span className="min-w-0 truncate" title={s.originalName}>
                {s.width}×{s.height} · {formatSize(s.sizeBytes)}
              </span>
              <form action={deleteScreenshot.bind(null, s.id)}>
                <button
                  type="submit"
                  className="rounded px-1 text-negative opacity-70 hover:bg-surface hover:opacity-100"
                  aria-label={`${s.originalName} görselini sil`}
                >
                  Sil
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
      {total > screenshots.length && (
        <p className="text-xs text-muted">
          {total} görselden en yeni {screenshots.length} tanesi gösteriliyor.
        </p>
      )}
    </div>
  );
}
