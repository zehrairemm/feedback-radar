import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_ROWS, parseFeedbackCsv } from "./csv";

describe("parseFeedbackCsv", () => {
  it("parses text, source, rating and Turkish dates", () => {
    const csv = 'text,source,rating,date\n"Harika, çok beğendim",app_store,5,31.12.2026\n';
    const { rows, skipped } = parseFeedbackCsv(csv);
    expect(skipped).toBe(0);
    expect(rows[0]).toMatchObject({ text: "Harika, çok beğendim", source: "app_store", rating: 5 });
    expect(rows[0].submittedAt?.toISOString()).toBe("2026-12-31T00:00:00.000Z");
  });

  it("accepts Turkish column names and a BOM", () => {
    const { rows } = parseFeedbackCsv("﻿Yorum;Puan\nUygulama yavaş;2\n");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ text: "Uygulama yavaş", rating: 2, source: "csv" });
  });

  it("skips empty rows and clamps ratings", () => {
    const { rows, skipped } = parseFeedbackCsv("text,rating\n,4\nİyi,9\nKötü,abc\n");
    expect(skipped).toBe(1);
    expect(rows.map((r) => r.rating)).toEqual([5, null]);
  });

  it("rejects files without a text column", () => {
    const result = parseFeedbackCsv("name,email\nAli,a@b.c\n");
    expect(result.rows).toHaveLength(0);
    expect(result.errors[0]).toContain("Metin sütunu bulunamadı");
  });

  it("caps the number of rows", () => {
    const body = Array.from({ length: MAX_ROWS + 5 }, (_, i) => `yorum ${i}`).join("\n");
    const result = parseFeedbackCsv(`text\n${body}\n`);
    expect(result.rows).toHaveLength(MAX_ROWS);
    expect(result.errors.at(-1)).toContain("5 satır atlandı");
  });

  it("parses the bundled sample file", () => {
    const content = readFileSync(new URL("../../data/sample-feedback.csv", import.meta.url), "utf8");
    const result = parseFeedbackCsv(content);
    expect(result.rows).toHaveLength(60);
    expect(result.errors).toEqual([]);
  });
});
