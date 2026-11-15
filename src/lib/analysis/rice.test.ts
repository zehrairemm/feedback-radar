import { describe, expect, it } from "vitest";
import { normalizeConfidence, normalizeEffort, normalizeImpact, riceScore } from "./rice";

describe("normalize", () => {
  it("snaps impact to the RICE scale", () => {
    expect(normalizeImpact(2.4)).toBe(2);
    expect(normalizeImpact(0.3)).toBe(0.25);
    expect(normalizeImpact(10)).toBe(3);
    expect(normalizeImpact(Number.NaN)).toBe(0.25);
  });

  it("accepts confidence as ratio or percent", () => {
    expect(normalizeConfidence(0.9)).toBe(0.8);
    expect(normalizeConfidence(80)).toBe(0.8);
    expect(normalizeConfidence(100)).toBe(1);
  });

  it("clamps effort and rounds to half weeks", () => {
    expect(normalizeEffort(0)).toBe(0.5);
    expect(normalizeEffort(1.3)).toBe(1.5);
    expect(normalizeEffort(99)).toBe(20);
  });
});

describe("riceScore", () => {
  it("computes reach × impact × confidence / effort", () => {
    expect(riceScore({ reach: 10, impact: 2, confidence: 0.8, effort: 2 })).toBe(8);
  });

  it("never divides by zero effort", () => {
    expect(riceScore({ reach: 4, impact: 1, confidence: 1, effort: 0 })).toBe(8);
  });

  it("ranks a broad cheap fix above a narrow expensive one", () => {
    const broadCheap = riceScore({ reach: 12, impact: 1, confidence: 0.8, effort: 1 });
    const narrowExpensive = riceScore({ reach: 3, impact: 3, confidence: 1, effort: 8 });
    expect(broadCheap).toBeGreaterThan(narrowExpensive);
  });
});
