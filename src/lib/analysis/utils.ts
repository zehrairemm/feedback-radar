import type { CategoryValue, Classification, HintSummary, SentimentValue, ThemeProposal } from "./types";

export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new Error("chunk size must be >= 1");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Görevleri en fazla `limit` tanesi aynı anda çalışacak şekilde yürütür; sırayı korur. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Etiketleri karşılaştırmak için: küçük harf, Türkçe yerel ayar, fazla boşluksuz. */
export function normalizeHint(hint: string): string {
  return hint.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
}

interface AnalyzedRow {
  themeHint: string;
  category: CategoryValue;
  sentiment: SentimentValue;
  summary: string;
}

/** Analiz edilmiş geri bildirimleri etikete göre gruplar; en sık geçenler önce. */
export function summarizeHints(rows: readonly AnalyzedRow[], maxExamples = 3): HintSummary[] {
  const groups = new Map<string, { hint: string; rows: AnalyzedRow[] }>();
  for (const row of rows) {
    const key = normalizeHint(row.themeHint);
    if (!key) continue;
    const group = groups.get(key) ?? { hint: row.themeHint.trim(), rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ hint, rows: groupRows }) => ({
      hint,
      count: groupRows.length,
      categories: [...new Set(groupRows.map((r) => r.category))],
      negativeShare:
        Math.round((groupRows.filter((r) => r.sentiment === "NEGATIVE").length / groupRows.length) * 100) / 100,
      examples: groupRows.slice(0, maxExamples).map((r) => r.summary),
    }))
    .sort((a, b) => b.count - a.count || a.hint.localeCompare(b.hint, "tr"));
}

/**
 * Model bazen bir öğeyi atlar ya da var olmayan bir `ref` uydurur. Yalnızca
 * istenen ref'lere ait ilk sonucu tutar; eksikleri ayrıca döndürür.
 */
export function matchClassifications(
  requestedRefs: readonly string[],
  results: readonly Classification[],
): { matched: Map<string, Classification>; missing: string[] } {
  const wanted = new Set(requestedRefs);
  const matched = new Map<string, Classification>();
  for (const result of results) {
    if (wanted.has(result.ref) && !matched.has(result.ref)) matched.set(result.ref, result);
  }
  return { matched, missing: requestedRefs.filter((ref) => !matched.has(ref)) };
}

/**
 * Tema önerilerini etiketlere eşler. Bir etiket birden fazla temada geçerse
 * ilk tema kazanır; hiçbir temaya girmeyen etiket temasız kalır.
 */
export function assignHintsToThemes(themes: readonly ThemeProposal[]): Map<string, number> {
  const hintToTheme = new Map<string, number>();
  themes.forEach((theme, index) => {
    for (const hint of theme.hints) {
      const key = normalizeHint(hint);
      if (key && !hintToTheme.has(key)) hintToTheme.set(key, index);
    }
  });
  return hintToTheme;
}
