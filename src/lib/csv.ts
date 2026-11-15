import Papa from "papaparse";

export interface ParsedFeedbackRow {
  text: string;
  source: string;
  rating: number | null;
  submittedAt: Date | null;
}

export interface CsvParseResult {
  rows: ParsedFeedbackRow[];
  skipped: number;
  errors: string[];
}

export const MAX_ROWS = 2000;
export const MAX_TEXT_LENGTH = 2000;

const TEXT_COLUMNS = ["text", "feedback", "yorum", "geri bildirim", "geri_bildirim", "comment", "review", "content"];
const SOURCE_COLUMNS = ["source", "kaynak", "channel", "kanal"];
const RATING_COLUMNS = ["rating", "puan", "score", "stars", "yildiz", "yıldız"];
const DATE_COLUMNS = ["date", "tarih", "created_at", "submitted_at", "createdat"];

function pick(row: Record<string, string>, candidates: string[]): string | undefined {
  for (const key of Object.keys(row)) {
    if (candidates.includes(key.trim().toLocaleLowerCase("tr-TR"))) return row[key];
  }
  return undefined;
}

function parseRating(raw: string | undefined): number | null {
  if (!raw?.trim()) return null;
  const value = Number(raw.replace(",", "."));
  if (!Number.isFinite(value)) return null;
  return Math.min(5, Math.max(1, Math.round(value)));
}

function parseDate(raw: string | undefined): Date | null {
  if (!raw?.trim()) return null;
  const value = raw.trim();
  // 31.12.2026 veya 31/12/2026 (gün önce, Türkiye biçimi)
  const tr = value.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  const date = tr ? new Date(Date.UTC(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]))) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Geri bildirim CSV'sini ayrıştırır. Başlık satırı zorunlu; metin sütunu
 * `text`, `yorum`, `feedback`, `review` gibi yaygın adlardan biri olabilir.
 */
export function parseFeedbackCsv(content: string): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(content.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
  });

  const errors = parsed.errors.slice(0, 5).map((e) => `Satır ${(e.row ?? 0) + 2}: ${e.message}`);
  const headers = parsed.meta.fields ?? [];
  const hasTextColumn = headers.some((h) => TEXT_COLUMNS.includes(h.trim().toLocaleLowerCase("tr-TR")));
  if (!hasTextColumn) {
    return {
      rows: [],
      skipped: parsed.data.length,
      errors: [`Metin sütunu bulunamadı. Başlıklardan biri şunlardan olmalı: ${TEXT_COLUMNS.join(", ")}`],
    };
  }

  const rows: ParsedFeedbackRow[] = [];
  let skipped = 0;
  let overflow = 0;
  for (const raw of parsed.data) {
    const text = pick(raw, TEXT_COLUMNS)?.trim();
    if (!text) {
      skipped++;
      continue;
    }
    if (rows.length >= MAX_ROWS) {
      skipped++;
      overflow++;
      continue;
    }
    rows.push({
      text: text.slice(0, MAX_TEXT_LENGTH),
      source: pick(raw, SOURCE_COLUMNS)?.trim() || "csv",
      rating: parseRating(pick(raw, RATING_COLUMNS)),
      submittedAt: parseDate(pick(raw, DATE_COLUMNS)),
    });
  }
  if (overflow > 0) {
    errors.push(`En fazla ${MAX_ROWS} satır alınır; ${overflow} satır atlandı.`);
  }
  return { rows, skipped, errors };
}
