/** The « Corps » block of the Stats tab: how body trends and their changes are written out and judged. */
import type { BodyMetric, BodySummary, BodyWeight, BodyZone } from './types';

export const NOT_ENOUGH = 'Pas encore assez de pesées';

export const METRIC_LABELS: Record<BodyMetric, string> = {
  weight: 'Poids',
  fat: 'Masse grasse',
  muscle: 'Muscle',
  water: 'Eau',
  visceral: 'Graisse viscérale',
};
/** Short names on the chips. */
export const CHIP_LABELS: Record<BodyMetric, string> = { weight: 'Poids', fat: 'Gras', muscle: 'Muscle', water: 'Eau', visceral: 'Viscérale' };
export const ZONE_LABELS: Record<BodyZone, string> = { arms: 'Bras', trunk: 'Tronc', legs: 'Jambes' };

/** The four key figures, in this order. */
export const KEY_METRICS: BodyMetric[] = ['weight', 'fat', 'muscle', 'visceral'];
/** The metrics one chart can show, picked by chip. */
const CHART_METRICS: BodyMetric[] = ['weight', 'fat', 'muscle', 'water'];

const UNITS: Record<BodyMetric, string> = { weight: 'kg', fat: '%', muscle: 'kg', water: '%', visceral: '' };
/** Decimals shown; a change under half the step they make reads « = ». */
const DECIMALS: Record<BodyMetric, number> = { weight: 1, fat: 1, muscle: 1, water: 1, visceral: 0 };

export const unitOf = (metric: BodyMetric) => UNITS[metric];

/** rounded half away from zero on the decimal value (14,85 → 14,9, where `toFixed` alone gives 14,8) */
const number = (v: number, decimals: number) => {
  const f = 10 ** decimals;
  const r = Math.round(Math.abs(v) * f + 1e-7) / f;
  return `${v < 0 && r > 0 ? '−' : ''}${r.toFixed(decimals).replace('.', ',')}`;
};

/** « 66,2 », « 4 »: the figure without its unit. */
export const valueText = (metric: BodyMetric, value: number) => number(value, DECIMALS[metric]);

/** « 66,2 kg », « 14,8 % », « 4 » (the visceral fat is a level, with no unit). */
export function metricText(metric: BodyMetric, value: number): string {
  const unit = UNITS[metric];
  return `${valueText(metric, value)}${unit ? ` ${unit}` : ''}`;
}

/** Zone masses: « 6,3 kg ». */
export const kgText = (kg: number) => metricText('muscle', kg);

const isFlat = (metric: BodyMetric, change: number) => Math.abs(change) < 0.5 * 10 ** -DECIMALS[metric];

/** « +0,4 », « −0,6 », « = » under half the display step, « » when there is no change to give. */
export function changeText(metric: BodyMetric, change: number | null): string {
  if (change === null) return '';
  if (isFlat(metric, change)) return '=';
  return `${change > 0 ? '+' : '−'}${number(Math.abs(change), DECIMALS[metric])}`;
}

/** Fat down, muscle up and visceral fat down get the app's « better » mark; the weight and the water are never judged. */
export function changeTone(metric: BodyMetric, change: number | null): 'better' | 'none' {
  if (change === null || isFlat(metric, change)) return 'none';
  if (metric === 'muscle') return change > 0 ? 'better' : 'none';
  if (metric === 'fat' || metric === 'visceral') return change < 0 ? 'better' : 'none';
  return 'none';
}

/** A scale measure in the period: without one, the member keeps the plain body-weight chart. */
export function hasComposition(s: BodySummary): boolean {
  return (['fat', 'muscle', 'water', 'visceral'] as const).some((m) => s.metrics[m].values.length > 0);
}

/** The body part of the Stats tab: the « Corps » block, or the plain body-weight chart; null shows nothing. */
export type BodyView = { block: BodySummary } | { weights: Pick<BodyWeight, 'date' | 'kg'>[] } | null;

/**
 * Loads it for a period (`from` null: since the first weigh-in). When the summary fails, the body weights alone still give the chart a member always had;
 * the part is a bonus: when both fail, the stats show without it.
 */
export async function bodyView(
  from: string | null,
  to: string,
  load: { body: (from: string | null, to: string) => Promise<BodySummary>; bodyWeights: (from: string | null, to: string) => Promise<BodyWeight[]> },
): Promise<BodyView> {
  try {
    const s = await load.body(from, to);
    return hasComposition(s) ? { block: s } : { weights: s.metrics.weight.values.map((v) => ({ date: v.date, kg: v.value })) };
  } catch {
    try {
      return { weights: (await load.bodyWeights(from, to)).map((w) => ({ date: w.date, kg: w.kg })) };
    } catch {
      return null;
    }
  }
}

/** The chips: the chartable metrics that have values in the period. */
export function chartMetrics(s: BodySummary): BodyMetric[] {
  return CHART_METRICS.filter((m) => s.metrics[m].values.length > 0);
}

/** « aujourd’hui », « hier », « il y a 3 jours », counted in local days. */
export function lastMeasureText(at: number, now: number = Date.now()): string {
  const day = (ms: number) => {
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const days = Math.max(0, Math.round(day(now) - day(at)));
  return days === 0 ? 'aujourd’hui' : days === 1 ? 'hier' : `il y a ${days} jours`;
}

/**
 * Vertical range of a zone's muscle line: its values, widened around their middle to at least 0,6 kg or 8 % of the
 * mass, so that a few grams of day-to-day noise stay a flat line instead of filling the height.
 */
export function zoneScale(values: number[]): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.6, ((min + max) / 2) * 0.08);
  if (max - min >= span) return [min, max];
  const mid = (min + max) / 2;
  return [mid - span / 2, mid + span / 2];
}

const METRIC_KEY = 'trainerr.bodyMetric';

export function loadBodyMetric(): BodyMetric | null {
  try {
    const v = localStorage.getItem(METRIC_KEY);
    return CHART_METRICS.includes(v as BodyMetric) ? (v as BodyMetric) : null;
  } catch {
    return null;
  }
}

export function saveBodyMetric(m: BodyMetric): void {
  try {
    localStorage.setItem(METRIC_KEY, m);
  } catch {
    /* storage unavailable */
  }
}
