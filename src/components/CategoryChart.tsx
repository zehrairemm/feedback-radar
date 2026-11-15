"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORY_LABELS, type CategoryValue, SENTIMENT_LABELS, type SentimentValue } from "@/lib/analysis/types";

type Row = Record<SentimentValue, number> & { category: CategoryValue };

const SERIES: { key: SentimentValue; color: string }[] = [
  { key: "NEGATIVE", color: "var(--negative)" },
  { key: "NEUTRAL", color: "var(--neutral)" },
  { key: "POSITIVE", color: "var(--positive)" },
];

export function CategoryChart({ data }: { data: Row[] }) {
  const rows = data.map((row) => ({ ...row, label: CATEGORY_LABELS[row.category] }));
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 16 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            stroke="var(--border)"
          />
          <YAxis
            type="category"
            dataKey="label"
            width={110}
            tick={{ fill: "var(--foreground)", fontSize: 12 }}
            stroke="var(--border)"
          />
          <Tooltip
            cursor={{ fill: "var(--background)" }}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {SERIES.map(({ key, color }) => (
            <Bar
              key={key}
              dataKey={key}
              name={SENTIMENT_LABELS[key]}
              stackId="s"
              fill={color}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
