import type { Prisma } from "@/generated/prisma/client";
import { CATEGORIES, type CategoryValue, SENTIMENTS, type SentimentValue } from "@/lib/analysis/types";
import { db } from "@/lib/db";

export async function getProjects() {
  return db.project.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { feedback: true, themes: true } } },
  });
}

export interface FeedbackFilters {
  themeId?: string;
  sentiment?: SentimentValue;
  category?: CategoryValue;
  q?: string;
}

export function parseFilters(params: Record<string, string | string[] | undefined>): FeedbackFilters {
  const one = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const sentiment = one("sentiment");
  const category = one("category");
  return {
    themeId: one("theme") || undefined,
    sentiment: SENTIMENTS.find((s) => s === sentiment),
    category: CATEGORIES.find((c) => c === category),
    q: one("q")?.trim().slice(0, 100) || undefined,
  };
}

export async function getDashboard(projectId: string, filters: FeedbackFilters) {
  const project = await db.project.findUnique({ where: { id: projectId } });
  if (!project) return null;

  const where: Prisma.FeedbackWhereInput = {
    projectId,
    ...(filters.themeId && { themeId: filters.themeId }),
    ...(filters.sentiment && { sentiment: filters.sentiment }),
    ...(filters.category && { category: filters.category }),
    ...(filters.q && { text: { contains: filters.q, mode: "insensitive" } }),
  };

  const [
    total,
    pending,
    bySentiment,
    byCategory,
    themes,
    feedback,
    filteredCount,
    lastRun,
    screenshots,
    screenshotCount,
  ] = await Promise.all([
    db.feedback.count({ where: { projectId } }),
    db.feedback.count({ where: { projectId, analyzedAt: null } }),
    db.feedback.groupBy({
      by: ["sentiment"],
      where: { projectId, analyzedAt: { not: null } },
      _count: { _all: true },
    }),
    db.feedback.groupBy({
      by: ["category", "sentiment"],
      where: { projectId, analyzedAt: { not: null } },
      _count: { _all: true },
    }),
    db.theme.findMany({
      where: { projectId },
      orderBy: [{ riceScore: "desc" }, { reach: "desc" }],
      include: {
        feedback: { select: { sentiment: true } },
      },
    }),
    db.feedback.findMany({
      where,
      orderBy: [{ submittedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 50,
      include: { theme: { select: { id: true, name: true } } },
    }),
    db.feedback.count({ where }),
    db.analysisRun.findFirst({ where: { projectId }, orderBy: { startedAt: "desc" } }),
    db.screenshot.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 24 }),
    db.screenshot.count({ where: { projectId } }),
  ]);

  const sentimentCounts = Object.fromEntries(SENTIMENTS.map((s) => [s, 0])) as Record<SentimentValue, number>;
  for (const row of bySentiment) if (row.sentiment) sentimentCounts[row.sentiment] = row._count._all;

  const categoryChart = CATEGORIES.map((category) => {
    const entry: Record<SentimentValue, number> & { category: CategoryValue } = {
      category,
      POSITIVE: 0,
      NEUTRAL: 0,
      NEGATIVE: 0,
    };
    for (const row of byCategory) {
      if (row.category === category && row.sentiment) entry[row.sentiment] = row._count._all;
    }
    return entry;
  }).filter((e) => e.POSITIVE + e.NEUTRAL + e.NEGATIVE > 0);

  return {
    project,
    total,
    pending,
    analyzed: total - pending,
    sentimentCounts,
    categoryChart,
    themes: themes.map(({ feedback: members, ...theme }) => ({
      ...theme,
      negativeShare: members.length ? members.filter((m) => m.sentiment === "NEGATIVE").length / members.length : 0,
    })),
    feedback,
    filteredCount,
    lastRun,
    screenshots,
    screenshotCount,
  };
}

export type Dashboard = NonNullable<Awaited<ReturnType<typeof getDashboard>>>;
