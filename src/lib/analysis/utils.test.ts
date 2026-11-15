import { describe, expect, it } from "vitest";
import {
  assignHintsToThemes,
  chunk,
  mapWithConcurrency,
  matchClassifications,
  normalizeHint,
  summarizeHints,
} from "./utils";

describe("chunk", () => {
  it("splits into fixed-size batches", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });
});

describe("mapWithConcurrency", () => {
  it("keeps order and respects the limit", async () => {
    let running = 0;
    let peak = 0;
    const result = await mapWithConcurrency([30, 10, 20, 5], 2, async (ms, i) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, ms));
      running--;
      return i;
    });
    expect(result).toEqual([0, 1, 2, 3]);
    expect(peak).toBe(2);
  });
});

describe("normalizeHint", () => {
  it("uses Turkish casing and collapses whitespace", () => {
    expect(normalizeHint("  İnternet   BAĞLANTISI ")).toBe("internet bağlantısı");
  });
});

describe("summarizeHints", () => {
  it("groups by normalized hint, most frequent first", () => {
    const rows = [
      {
        themeHint: "Çevrimdışı mod",
        category: "FEATURE_REQUEST" as const,
        sentiment: "NEUTRAL" as const,
        summary: "a",
      },
      {
        themeHint: "çevrimdışı mod",
        category: "FEATURE_REQUEST" as const,
        sentiment: "NEGATIVE" as const,
        summary: "b",
      },
      { themeHint: "karanlık mod", category: "UX" as const, sentiment: "POSITIVE" as const, summary: "c" },
      { themeHint: "  ", category: "OTHER" as const, sentiment: "NEUTRAL" as const, summary: "d" },
    ];
    const hints = summarizeHints(rows);
    expect(hints).toHaveLength(2);
    expect(hints[0]).toMatchObject({ hint: "Çevrimdışı mod", count: 2, negativeShare: 0.5, examples: ["a", "b"] });
  });
});

describe("matchClassifications", () => {
  it("drops unknown and duplicate refs and reports missing ones", () => {
    const base = { sentiment: "NEUTRAL" as const, category: "OTHER" as const, summary: "", theme_hint: "x" };
    const { matched, missing } = matchClassifications(
      ["1", "2", "3"],
      [
        { ...base, ref: "1" },
        { ...base, ref: "1", summary: "dup" },
        { ...base, ref: "99" },
        { ...base, ref: "3" },
      ],
    );
    expect([...matched.keys()]).toEqual(["1", "3"]);
    expect(matched.get("1")?.summary).toBe("");
    expect(missing).toEqual(["2"]);
  });
});

describe("assignHintsToThemes", () => {
  it("maps each hint to the first theme that claims it", () => {
    const theme = { description: "", impact: 1, confidence: 1, effort: 1 };
    const map = assignHintsToThemes([
      { ...theme, name: "A", hints: ["Giriş hatası", "şifre sıfırlama"] },
      { ...theme, name: "B", hints: ["giriş hatası", "bildirim"] },
    ]);
    expect(map.get("giriş hatası")).toBe(0);
    expect(map.get("şifre sıfırlama")).toBe(0);
    expect(map.get("bildirim")).toBe(1);
  });
});
