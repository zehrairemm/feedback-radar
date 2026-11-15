import type {
  Analyzer,
  CategoryValue,
  Classification,
  FeedbackInput,
  HintSummary,
  SentimentValue,
  ThemeProposal,
} from "./types";
import { CATEGORY_LABELS } from "./types";

/**
 * API anahtarı olmadan çalışan, anahtar kelime tabanlı basit analizci.
 * Amaç doğruluk değil: testlerin ağa çıkmadan çalışması ve demo sitesinin
 * maliyetsiz açılabilmesi. Sonuçları Claude ile karşılaştırmak da faydalı.
 */

const CATEGORY_KEYWORDS: [CategoryValue, string[]][] = [
  [
    "BUG",
    [
      "hata",
      "çöküyor",
      "çöktü",
      "kapanıyor",
      "açılmıyor",
      "çalışmıyor",
      "bozuk",
      "bug",
      "donuyor",
      "gitmiyor",
      "silindi",
      "kayboldu",
    ],
  ],
  ["PERFORMANCE", ["yavaş", "geç", "bekliyor", "pil", "şarj", "kasıyor", "ısınıyor", "performans", "yükleniyor"]],
  ["PRICING", ["fiyat", "pahalı", "ücret", "abonelik", "premium", "ödeme", "para", "indirim", "tl"]],
  [
    "FEATURE_REQUEST",
    ["keşke", "olsa", "eklense", "eklenebilir", "istiyorum", "olmalı", "özellik", "desteği", "seçeneği"],
  ],
  ["UX", ["karışık", "anlaşılmıyor", "bulamadım", "zor", "menü", "tasarım", "buton", "yazı", "karanlık mod", "arayüz"]],
  ["PRAISE", ["harika", "mükemmel", "süper", "çok iyi", "bayıldım", "teşekkür", "seviyorum", "başarılı"]],
];

const NEGATIVE_WORDS = [
  "kötü",
  "berbat",
  "hata",
  "çöküyor",
  "yavaş",
  "pahalı",
  "sinir",
  "rezalet",
  "çalışmıyor",
  "silindi",
  "maalesef",
  "şikayet",
  "vazgeç",
  "kapanıyor",
  "açılmıyor",
];
const POSITIVE_WORDS = [
  "harika",
  "mükemmel",
  "süper",
  "güzel",
  "çok iyi",
  "bayıldım",
  "teşekkür",
  "seviyorum",
  "başarılı",
  "kolay",
  "beğendim",
];

function lower(text: string): string {
  return text.toLocaleLowerCase("tr-TR");
}

function countHits(text: string, words: string[]): number {
  return words.reduce((sum, word) => (text.includes(word) ? sum + 1 : sum), 0);
}

export function heuristicSentiment(text: string, rating: number | null): SentimentValue {
  if (rating !== null) {
    if (rating <= 2) return "NEGATIVE";
    if (rating >= 4) return "POSITIVE";
  }
  const t = lower(text);
  const score = countHits(t, POSITIVE_WORDS) - countHits(t, NEGATIVE_WORDS);
  if (score > 0) return "POSITIVE";
  if (score < 0) return "NEGATIVE";
  return "NEUTRAL";
}

export function heuristicCategory(text: string): CategoryValue {
  const t = lower(text);
  let best: CategoryValue = "OTHER";
  let bestHits = 0;
  for (const [category, words] of CATEGORY_KEYWORDS) {
    const hits = countHits(t, words);
    if (hits > bestHits) {
      best = category;
      bestHits = hits;
    }
  }
  return best;
}

function summarize(text: string): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  return words.length <= 15 ? words.join(" ") : `${words.slice(0, 15).join(" ")}…`;
}

const DEFAULT_RICE: Record<CategoryValue, Pick<ThemeProposal, "impact" | "effort">> = {
  BUG: { impact: 2, effort: 2 },
  PERFORMANCE: { impact: 2, effort: 3 },
  FEATURE_REQUEST: { impact: 1, effort: 4 },
  UX: { impact: 1, effort: 2 },
  PRICING: { impact: 1, effort: 1 },
  PRAISE: { impact: 0.25, effort: 1 },
  OTHER: { impact: 0.5, effort: 2 },
};

export class HeuristicAnalyzer implements Analyzer {
  readonly name = "heuristic";

  async classify(items: FeedbackInput[]) {
    const results: Classification[] = items.map((item) => {
      const category = heuristicCategory(item.text);
      return {
        ref: item.ref,
        sentiment: heuristicSentiment(item.text, item.rating),
        category,
        summary: summarize(item.text),
        // Bu motor konu çıkaramaz; etiket olarak kategori adını kullanır.
        theme_hint: lower(CATEGORY_LABELS[category]),
      };
    });
    return { results, usage: { inputTokens: 0, outputTokens: 0 } };
  }

  async consolidate(hints: HintSummary[]) {
    const themes: ThemeProposal[] = hints.map((h) => {
      const category = h.categories[0] ?? "OTHER";
      return {
        name: CATEGORY_LABELS[category],
        description: `${h.count} geri bildirim "${h.hint}" konusunda toplandı.`,
        hints: [h.hint],
        impact: DEFAULT_RICE[category].impact,
        confidence: h.count >= 5 ? 0.8 : 0.5,
        effort: DEFAULT_RICE[category].effort,
      };
    });
    return { themes, usage: { inputTokens: 0, outputTokens: 0 } };
  }
}
