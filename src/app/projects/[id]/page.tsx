import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { deleteProject, updateThemeEffort } from "@/app/actions";
import { CategoryChart } from "@/components/CategoryChart";
import { ImportPanel } from "@/components/ImportPanel";
import { ScreenshotGallery } from "@/components/ScreenshotGallery";
import { ScreenshotUploader } from "@/components/ScreenshotUploader";
import { Button, Card, CardTitle } from "@/components/ui";
import { analyzerLabel } from "@/lib/analysis/pipeline";
import { CATEGORY_LABELS, SENTIMENT_LABELS, type SentimentValue } from "@/lib/analysis/types";
import { type Dashboard, type FeedbackFilters, getDashboard, parseFilters } from "@/lib/queries";

const SENTIMENT_DOT: Record<SentimentValue, string> = {
  POSITIVE: "bg-positive",
  NEUTRAL: "bg-neutral",
  NEGATIVE: "bg-negative",
};

function percent(part: number, whole: number) {
  return whole === 0 ? "—" : `%${Math.round((part / whole) * 100)}`;
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function ThemeTable({ data, projectId }: { data: Dashboard; projectId: string }) {
  if (data.themes.length === 0) {
    return <p className="text-sm text-muted">Analizden sonra temalar burada RICE skoruna göre sıralanır.</p>;
  }
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs text-muted">
          <tr className="border-b border-border">
            <th className="px-5 py-2 font-medium">#</th>
            <th className="py-2 font-medium">Tema</th>
            <th className="px-2 py-2 text-right font-medium" title="Reach: temadaki geri bildirim sayısı">
              Erişim
            </th>
            <th className="px-2 py-2 text-right font-medium" title="Impact: 0.25 – 3">
              Etki
            </th>
            <th className="px-2 py-2 text-right font-medium" title="Confidence: 0.5 – 1">
              Güven
            </th>
            <th className="px-2 py-2 text-right font-medium" title="Effort: kişi-hafta, düzenlenebilir">
              Efor
            </th>
            <th className="px-5 py-2 text-right font-medium">RICE</th>
          </tr>
        </thead>
        <tbody>
          {data.themes.map((theme, i) => (
            <tr key={theme.id} className="border-b border-border last:border-0 align-top">
              <td className="px-5 py-3 text-muted tabular-nums">{i + 1}</td>
              <td className="py-3 pr-4">
                <Link
                  href={`/projects/${projectId}?theme=${theme.id}#feedback`}
                  className="font-medium hover:text-accent"
                >
                  {theme.name}
                </Link>
                <p className="mt-0.5 text-muted">{theme.description}</p>
                <p className="mt-1 text-xs text-muted">Olumsuz oranı {percent(theme.negativeShare, 1)}</p>
              </td>
              <td className="px-2 py-3 text-right tabular-nums">{theme.reach}</td>
              <td className="px-2 py-3 text-right tabular-nums">{theme.impact}</td>
              <td className="px-2 py-3 text-right tabular-nums">{theme.confidence}</td>
              <td className="px-2 py-3 text-right">
                <form action={updateThemeEffort.bind(null, theme.id)} className="inline-flex items-center gap-1">
                  <input
                    name="effort"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="20"
                    defaultValue={theme.effort}
                    aria-label={`${theme.name} eforu (kişi-hafta)`}
                    className="w-16 rounded border border-border bg-background px-1.5 py-0.5 text-right tabular-nums"
                  />
                  <button type="submit" className="rounded px-1.5 py-0.5 text-xs text-accent hover:bg-background">
                    Kaydet
                  </button>
                </form>
              </td>
              <td className="px-5 py-3 text-right font-semibold tabular-nums">{theme.riceScore}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`rounded-full border px-3 py-1 text-xs ${active ? "border-accent bg-accent text-accent-foreground" : "border-border hover:bg-background"}`}
    >
      {children}
    </Link>
  );
}

function FeedbackList({ data, filters, projectId }: { data: Dashboard; filters: FeedbackFilters; projectId: string }) {
  const base = `/projects/${projectId}`;
  const href = (patch: Partial<Record<"theme" | "sentiment" | "category", string | undefined>>) => {
    const next = new URLSearchParams();
    const merged = { theme: filters.themeId, sentiment: filters.sentiment, category: filters.category, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    const qs = next.toString();
    return `${base}${qs ? `?${qs}` : ""}#feedback`;
  };
  const activeTheme = data.themes.find((t) => t.id === filters.themeId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <FilterLink href={href({ sentiment: undefined })} active={!filters.sentiment}>
          Tümü
        </FilterLink>
        {(Object.keys(SENTIMENT_LABELS) as SentimentValue[]).map((s) => (
          <FilterLink key={s} href={href({ sentiment: s })} active={filters.sentiment === s}>
            {SENTIMENT_LABELS[s]}
          </FilterLink>
        ))}
        {activeTheme && (
          <FilterLink href={href({ theme: undefined })} active>
            Tema: {activeTheme.name} ✕
          </FilterLink>
        )}
        {filters.category && (
          <FilterLink href={href({ category: undefined })} active>
            {CATEGORY_LABELS[filters.category]} ✕
          </FilterLink>
        )}
      </div>
      <p className="text-xs text-muted">
        {data.filteredCount} sonuç
        {data.filteredCount > data.feedback.length && `, ilk ${data.feedback.length} gösteriliyor`}
      </p>
      <ul className="divide-y divide-border">
        {data.feedback.map((f) => (
          <li key={f.id} className="py-3">
            <div className="flex items-start gap-3">
              <span
                role="img"
                aria-label={f.sentiment ? SENTIMENT_LABELS[f.sentiment] : "Analiz bekliyor"}
                className={`mt-1.5 size-2 shrink-0 rounded-full ${f.sentiment ? SENTIMENT_DOT[f.sentiment] : "border border-muted"}`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm">{f.text}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  {f.category && (
                    <Link href={href({ category: f.category })} scroll={false} className="hover:text-accent">
                      {CATEGORY_LABELS[f.category]}
                    </Link>
                  )}
                  {f.theme && f.theme.name !== (f.category && CATEGORY_LABELS[f.category]) && (
                    <span>Tema: {f.theme.name}</span>
                  )}
                  {f.rating !== null && <span>{"★".repeat(f.rating)}</span>}
                  <span>{f.source}</span>
                  {!f.analyzedAt && <span>analiz bekliyor</span>}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function ProjectDashboard({ params, searchParams }: PageProps<"/projects/[id]">) {
  await connection();
  const { id } = await params;
  const filters = parseFilters(await searchParams);
  const data = await getDashboard(id, filters);
  if (!data) notFound();

  const { sentimentCounts, analyzed } = data;
  const topTheme = data.themes[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-muted hover:text-accent">
            ← Projeler
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{data.project.name}</h1>
          {data.project.description && <p className="mt-1 max-w-2xl text-muted">{data.project.description}</p>}
        </div>
        <form action={deleteProject.bind(null, id)}>
          <Button type="submit" variant="ghost" className="text-negative">
            Projeyi sil
          </Button>
        </form>
      </div>

      <Card>
        <ImportPanel projectId={id} pending={data.pending} analyzerName={analyzerLabel()} />
        {data.lastRun && (
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted">
            Son analiz: {data.lastRun.startedAt.toLocaleString("tr-TR")} · {data.lastRun.analyzer} ·{" "}
            {data.lastRun.status === "FAILED"
              ? `başarısız: ${data.lastRun.error}`
              : `${data.lastRun.feedbackCount} öğe, ${data.lastRun.inputTokens.toLocaleString("tr-TR")} girdi / ${data.lastRun.outputTokens.toLocaleString("tr-TR")} çıktı token`}
          </p>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Toplam geri bildirim" value={data.total} hint={`${analyzed} analiz edildi`} />
        <Stat
          label="Olumsuz"
          value={percent(sentimentCounts.NEGATIVE, analyzed)}
          hint={`${sentimentCounts.NEGATIVE} yorum`}
        />
        <Stat
          label="Olumlu"
          value={percent(sentimentCounts.POSITIVE, analyzed)}
          hint={`${sentimentCounts.POSITIVE} yorum`}
        />
        <Stat
          label="1. öncelik"
          value={topTheme ? topTheme.riceScore : "—"}
          hint={topTheme?.name ?? "Henüz tema yok"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardTitle hint="Erişim × Etki × Güven ÷ Efor. Eforu ekibinizin tahminiyle güncelleyebilirsiniz.">
            Öncelikli temalar
          </CardTitle>
          <ThemeTable data={data} projectId={id} />
        </Card>
        <Card>
          <CardTitle hint="Her kategoride duygu dağılımı">Kategoriler</CardTitle>
          {data.categoryChart.length > 0 ? (
            <CategoryChart data={data.categoryChart} />
          ) : (
            <p className="text-sm text-muted">Analizden sonra görünür.</p>
          )}
        </Card>
      </div>

      <Card id="screenshots">
        <CardTitle hint="Destek talepleri ve hata bildirimleriyle gelen ekran görüntüleri. Sonraki adımda bu görsellerdeki arayüz öğeleri etiketlenecek.">
          Ekran görüntüleri
        </CardTitle>
        <div className="space-y-4">
          <ScreenshotUploader projectId={id} />
          <ScreenshotGallery screenshots={data.screenshots} total={data.screenshotCount} />
        </div>
      </Card>

      <Card id="feedback">
        <CardTitle>Geri bildirimler</CardTitle>
        <FeedbackList data={data} filters={filters} projectId={id} />
      </Card>
    </div>
  );
}

export default function ProjectPage(props: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Yükleniyor…</p>}>
      <ProjectDashboard {...props} />
    </Suspense>
  );
}
