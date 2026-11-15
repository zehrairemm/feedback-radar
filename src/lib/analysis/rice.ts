/**
 * RICE önceliklendirme (Intercom): Reach × Impact × Confidence / Effort.
 *
 * LLM'den gelen değerler serbest sayı olabilir; skor tutarlı kalsın diye
 * her girdiyi çerçevenin izin verdiği en yakın değere oturtuyoruz.
 */

export const IMPACT_SCALE = [0.25, 0.5, 1, 2, 3] as const;
export const CONFIDENCE_SCALE = [0.5, 0.8, 1] as const;
export const MIN_EFFORT = 0.5;
export const MAX_EFFORT = 20;

function nearest(value: number, scale: readonly number[]): number {
  if (!Number.isFinite(value)) return scale[0];
  return scale.reduce((best, candidate) => (Math.abs(candidate - value) < Math.abs(best - value) ? candidate : best));
}

export function normalizeImpact(value: number): number {
  return nearest(value, IMPACT_SCALE);
}

export function normalizeConfidence(value: number): number {
  // Yüzde olarak gelirse (80) orana çevir.
  const ratio = value > 1 ? value / 100 : value;
  return nearest(ratio, CONFIDENCE_SCALE);
}

export function normalizeEffort(value: number): number {
  if (!Number.isFinite(value)) return MAX_EFFORT;
  const clamped = Math.min(MAX_EFFORT, Math.max(MIN_EFFORT, value));
  return Math.round(clamped * 2) / 2;
}

export interface RiceInput {
  reach: number;
  impact: number;
  confidence: number;
  effort: number;
}

export function riceScore({ reach, impact, confidence, effort }: RiceInput): number {
  const score =
    (Math.max(0, reach) * normalizeImpact(impact) * normalizeConfidence(confidence)) / normalizeEffort(effort);
  return Math.round(score * 100) / 100;
}
