import { db } from "@/lib/db";
import { ClaudeAnalyzer, DEFAULT_MODEL } from "./claude-analyzer";
import { HeuristicAnalyzer } from "./heuristic-analyzer";
import { normalizeConfidence, normalizeEffort, normalizeImpact, riceScore } from "./rice";
import type { Analyzer, CategoryValue, SentimentValue, ThemeProposal, Usage } from "./types";
import {
  assignHintsToThemes,
  chunk,
  mapWithConcurrency,
  matchClassifications,
  normalizeHint,
  summarizeHints,
} from "./utils";

export const BATCH_SIZE = 40;
const CONCURRENCY = 3;

function analyzerChoice(env: NodeJS.ProcessEnv) {
  const choice = env.ANALYZER?.trim() || (env.ANTHROPIC_API_KEY ? "claude" : "heuristic");
  return choice === "claude"
    ? { kind: "claude" as const, model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL }
    : { kind: "heuristic" as const };
}

/** Arayüzde göstermek için; istemci oluşturmadan hangi motorun çalışacağını söyler. */
export function analyzerLabel(env: NodeJS.ProcessEnv = process.env): string {
  const choice = analyzerChoice(env);
  return choice.kind === "claude" ? `claude:${choice.model}` : "heuristic";
}

export function createAnalyzer(env: NodeJS.ProcessEnv = process.env): Analyzer {
  const choice = analyzerChoice(env);
  return choice.kind === "claude" ? new ClaudeAnalyzer({ model: choice.model }) : new HeuristicAnalyzer();
}

function addUsage(a: Usage, b: Usage): Usage {
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens };
}

/**
 * 1) Analiz edilmemiş geri bildirimleri partiler halinde sınıflandırır.
 * 2) Projedeki tüm etiketlerden temaları yeniden kurar ve RICE skorlarını hesaplar.
 * Her çalıştırma bir AnalysisRun kaydı bırakır (token kullanımı, hata).
 */
export async function runAnalysis(projectId: string, analyzer: Analyzer = createAnalyzer()) {
  const project = await db.project.findUniqueOrThrow({ where: { id: projectId } });
  const run = await db.analysisRun.create({ data: { projectId, analyzer: analyzer.name } });
  const product = { name: project.name, description: project.description };
  let usage: Usage = { inputTokens: 0, outputTokens: 0 };

  try {
    const pending = await db.feedback.findMany({
      where: { projectId, analyzedAt: null },
      select: { id: true, text: true, rating: true },
      orderBy: { createdAt: "asc" },
    });

    const batches = chunk(pending, BATCH_SIZE);
    const batchUsages = await mapWithConcurrency(batches, CONCURRENCY, async (batch) => {
      // Model'e uzun cuid'ler yerine kısa ref'ler veriyoruz: daha az token, daha az karışma.
      const inputs = batch.map((f, i) => ({ ref: String(i + 1), text: f.text, rating: f.rating }));
      const { results, usage: batchUsage } = await analyzer.classify(inputs, product);
      const { matched } = matchClassifications(
        inputs.map((i) => i.ref),
        results,
      );
      const now = new Date();
      await db.$transaction(
        batch.flatMap((feedback, i) => {
          const result = matched.get(String(i + 1));
          // Eksik kalan öğe analiz edilmemiş sayılır; sonraki çalıştırmada tekrar denenir.
          if (!result) return [];
          return [
            db.feedback.update({
              where: { id: feedback.id },
              data: {
                sentiment: result.sentiment,
                category: result.category,
                summary: result.summary,
                themeHint: result.theme_hint,
                analyzedAt: now,
              },
            }),
          ];
        }),
      );
      return batchUsage;
    });
    usage = batchUsages.reduce(addUsage, usage);

    const analyzed = await db.feedback.findMany({
      where: { projectId, analyzedAt: { not: null }, themeHint: { not: null } },
      select: { id: true, themeHint: true, category: true, sentiment: true, summary: true },
    });
    const rows = analyzed.map((f) => ({
      id: f.id,
      themeHint: f.themeHint ?? "",
      category: (f.category ?? "OTHER") as CategoryValue,
      sentiment: (f.sentiment ?? "NEUTRAL") as SentimentValue,
      summary: f.summary ?? "",
    }));

    const hints = summarizeHints(rows);
    let themeCount = 0;
    if (hints.length > 0) {
      const { themes, usage: consolidateUsage } = await analyzer.consolidate(hints, product);
      usage = addUsage(usage, consolidateUsage);
      themeCount = await saveThemes(projectId, themes, rows);
    }

    await db.analysisRun.update({
      where: { id: run.id },
      data: {
        status: "SUCCEEDED",
        feedbackCount: pending.length,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        finishedAt: new Date(),
      },
    });
    return { analyzed: pending.length, themes: themeCount, usage };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.analysisRun.update({
      where: { id: run.id },
      data: {
        status: "FAILED",
        error: message.slice(0, 1000),
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        finishedAt: new Date(),
      },
    });
    throw error;
  }
}

async function saveThemes(
  projectId: string,
  proposals: readonly ThemeProposal[],
  rows: readonly { id: string; themeHint: string }[],
): Promise<number> {
  const hintToTheme = assignHintsToThemes(proposals);
  const members = proposals.map(() => [] as string[]);
  for (const row of rows) {
    const index = hintToTheme.get(normalizeHint(row.themeHint));
    if (index !== undefined) members[index].push(row.id);
  }

  return db.$transaction(async (tx) => {
    // Temalar her çalıştırmada tüm veriden yeniden kurulur; eski temalar silinir
    // (geri bildirimlerin themeId'si onDelete: SetNull ile boşalır).
    await tx.theme.deleteMany({ where: { projectId } });
    let created = 0;
    for (const [index, proposal] of proposals.entries()) {
      const feedbackIds = members[index];
      if (feedbackIds.length === 0) continue;
      const scores = {
        reach: feedbackIds.length,
        impact: normalizeImpact(proposal.impact),
        confidence: normalizeConfidence(proposal.confidence),
        effort: normalizeEffort(proposal.effort),
      };
      const theme = await tx.theme.create({
        data: {
          projectId,
          name: proposal.name.trim().slice(0, 120),
          description: proposal.description.trim().slice(0, 500),
          ...scores,
          riceScore: riceScore(scores),
        },
      });
      await tx.feedback.updateMany({ where: { id: { in: feedbackIds } }, data: { themeId: theme.id } });
      created++;
    }
    return created;
  });
}
