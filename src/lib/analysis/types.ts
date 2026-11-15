import { z } from "zod";

export const SENTIMENTS = ["POSITIVE", "NEUTRAL", "NEGATIVE"] as const;
export const CATEGORIES = ["BUG", "FEATURE_REQUEST", "UX", "PERFORMANCE", "PRICING", "PRAISE", "OTHER"] as const;

export type SentimentValue = (typeof SENTIMENTS)[number];
export type CategoryValue = (typeof CATEGORIES)[number];

export const SENTIMENT_LABELS: Record<SentimentValue, string> = {
  POSITIVE: "Olumlu",
  NEUTRAL: "Nötr",
  NEGATIVE: "Olumsuz",
};

export const CATEGORY_LABELS: Record<CategoryValue, string> = {
  BUG: "Hata",
  FEATURE_REQUEST: "Özellik isteği",
  UX: "Kullanılabilirlik",
  PERFORMANCE: "Performans",
  PRICING: "Fiyatlandırma",
  PRAISE: "Övgü",
  OTHER: "Diğer",
};

/** Tek bir geri bildirimin sınıflandırma sonucu. `ref`, partideki kısa kimliktir. */
export const ClassificationSchema = z.object({
  ref: z.string(),
  sentiment: z.enum(SENTIMENTS),
  category: z.enum(CATEGORIES),
  summary: z.string(),
  theme_hint: z.string(),
});

export const ClassificationBatchSchema = z.object({
  items: z.array(ClassificationSchema),
});

export type Classification = z.infer<typeof ClassificationSchema>;

export const ThemeProposalSchema = z.object({
  name: z.string(),
  description: z.string(),
  /** Bu temaya bağlanan konu etiketleri (theme_hint değerleri, birebir). */
  hints: z.array(z.string()),
  impact: z.number(),
  confidence: z.number(),
  effort: z.number(),
});

export const ThemeProposalBatchSchema = z.object({
  themes: z.array(ThemeProposalSchema),
});

export type ThemeProposal = z.infer<typeof ThemeProposalSchema>;

export interface FeedbackInput {
  ref: string;
  text: string;
  rating: number | null;
}

/** Tema birleştirmeye giden özet: bir etiket, kaç kez geçtiği ve örnek özetler. */
export interface HintSummary {
  hint: string;
  count: number;
  categories: CategoryValue[];
  negativeShare: number;
  examples: string[];
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface ProductContext {
  name: string;
  description: string;
}

/**
 * Analiz motoru sözleşmesi. Pipeline yalnızca bu arayüzü bilir; böylece
 * Claude ile anahtar kelime tabanlı motor (test ve API anahtarsız demo için)
 * birbirinin yerine geçebilir.
 */
export interface Analyzer {
  readonly name: string;
  classify(items: FeedbackInput[], product: ProductContext): Promise<{ results: Classification[]; usage: Usage }>;
  consolidate(hints: HintSummary[], product: ProductContext): Promise<{ themes: ThemeProposal[]; usage: Usage }>;
}
