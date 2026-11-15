import { describe, expect, it } from "vitest";
import { HeuristicAnalyzer, heuristicCategory, heuristicSentiment } from "./heuristic-analyzer";
import type { Analyzer } from "./types";

describe("heuristicSentiment", () => {
  it("trusts explicit ratings first", () => {
    expect(heuristicSentiment("harika", 1)).toBe("NEGATIVE");
    expect(heuristicSentiment("berbat", 5)).toBe("POSITIVE");
  });

  it("falls back to keywords", () => {
    expect(heuristicSentiment("Uygulama çok yavaş ve sürekli çöküyor", null)).toBe("NEGATIVE");
    expect(heuristicSentiment("Arayüz harika, çok kolay", null)).toBe("POSITIVE");
    expect(heuristicSentiment("Takvim entegrasyonu var mı?", 3)).toBe("NEUTRAL");
  });
});

describe("heuristicCategory", () => {
  it("picks the category with the most keyword hits", () => {
    expect(heuristicCategory("Giriş yaparken hata veriyor, uygulama çöküyor")).toBe("BUG");
    expect(heuristicCategory("Premium abonelik fiyatı pahalı")).toBe("PRICING");
    expect(heuristicCategory("Keşke karanlık mod olsa")).toBe("FEATURE_REQUEST");
    expect(heuristicCategory("Merhaba")).toBe("OTHER");
  });
});

describe("HeuristicAnalyzer", () => {
  const product = { name: "Test", description: "" };

  it("returns one result per input with matching refs", async () => {
    const analyzer: Analyzer = new HeuristicAnalyzer();
    const { results } = await analyzer.classify(
      [
        { ref: "1", text: "Uygulama sürekli çöküyor", rating: 1 },
        { ref: "2", text: "Harika bir uygulama", rating: 5 },
      ],
      product,
    );
    expect(results.map((r) => r.ref)).toEqual(["1", "2"]);
    expect(results[0]).toMatchObject({ sentiment: "NEGATIVE", category: "BUG", theme_hint: "hata" });
  });

  it("turns each hint into a theme", async () => {
    const analyzer: Analyzer = new HeuristicAnalyzer();
    const { themes } = await analyzer.consolidate(
      [{ hint: "hata", count: 6, categories: ["BUG"], negativeShare: 1, examples: [] }],
      product,
    );
    expect(themes).toEqual([expect.objectContaining({ name: "Hata", hints: ["hata"], impact: 2, confidence: 0.8 })]);
  });
});
