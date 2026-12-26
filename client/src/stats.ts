/** Stats screen: periods, labels and scales (the figures themselves come from the server). */
import { fmtNum, fmtWeekRange, shiftDate } from './weekly';
import type { BestSet, StatsBucket, StatsExercise, StatsPoint } from './types';

export type Period = '4w' | '3m' | '6m' | '1y' | 'all';

export const PERIODS: { key: Period; label: string; long: string }[] = [
  { key: '4w', label: '4 sem.', long: '4 semaines' },
  { key: '3m', label: '3 mois', long: '3 mois' },
  { key: '6m', label: '6 mois', long: '6 mois' },
  { key: '1y', label: '1 an', long: '1 an' },
  { key: 'all', label: 'Tout', long: 'Tout' },
];

const PERIOD_KEY = 'trainerr.stats.period';

export function loadPeriod(): Period {
  try {
    const v = localStorage.getItem(PERIOD_KEY);
    if (PERIODS.some((p) => p.key === v)) return v as Period;
  } catch {
    /* storage unavailable */
  }
  return '4w';
}

export function savePeriod(p: Period): void {
  try {
    localStorage.setItem(PERIOD_KEY, p);
  } catch {
    /* storage unavailable */
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Monday of the week of `date`. */
export function mondayOf(date: string): string {
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  return shiftDate(date, -weekday);
}

/** First day of the month `months` months before the one of `date`. */
export function monthStart(date: string, months: number): string {
  const [y, m] = date.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - months, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`;
}

/**
 * The period always ends today and starts on a whole week or month, so that only the bucket in progress is cut:
 * this week and the 3 (or 12) before, this month and the 5 (or 11) before. `from` null = everything.
 */
export function periodRange(period: Period, today: string): { from: string | null; to: string } {
  const from =
    period === '4w' ? shiftDate(mondayOf(today), -21) : period === '3m' ? shiftDate(mondayOf(today), -84) : period === '6m' ? monthStart(today, 5) : period === '1y' ? monthStart(today, 11) : null;
  return { from, to: today };
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Short label under a bar: « 16 nov. » for a week, « nov. » for a month. */
export function bucketLabel(b: Pick<StatsBucket, 'start'>, granularity: 'week' | 'month'): string {
  const [, m, d] = b.start.split('-').map(Number);
  return granularity === 'week' ? `${d} ${MONTHS_SHORT[m - 1]}` : MONTHS_SHORT[m - 1];
}

/** Full name of a bucket: « semaine du 16 au 22 novembre », « novembre 2026 », and the exact days when it is cut. */
export function bucketTitle(b: Pick<StatsBucket, 'start' | 'end' | 'partial'>, granularity: 'week' | 'month'): string {
  if (granularity === 'month' && !b.partial) {
    const [y, m] = b.start.split('-').map(Number);
    return `${MONTHS[m - 1]} ${y}`;
  }
  const range = b.start === b.end ? fmtDay(b.start) : fmtWeekRange(b.start, b.end);
  return granularity === 'week' && !b.partial ? `semaine ${range}` : range;
}

/** A date as a count of days, to place it on a time axis. */
export const dayNumber = (date: string) => Math.round(Date.parse(`${date}T12:00:00Z`) / 86_400_000);

/** « 8 déc. » */
export function fmtDay(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${d === 1 ? '1er' : d} ${MONTHS_SHORT[m - 1]}`;
}

/** Whole number the French way: « 12 480 » (narrow no-break space). */
export function fmtInt(n: number): string {
  const s = String(Math.abs(Math.round(n)));
  return (n < 0 ? '−' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** « 45 min », « 12 h 05 » */
export function fmtHours(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${pad(m % 60)}`;
}

/** Axis ticks from 0 to a round value at or above `max`, in steps of 1, 2 or 5 × 10ⁿ. */
export function niceTicks(max: number, count = 3, integer = false): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  let step = ([1, 2, 5, 10].find((f) => f * pow >= raw) ?? 10) * pow;
  if (integer && step < 1) step = 1;
  const ticks: number[] = [];
  for (let i = 0; i * step < max + step - 1e-9; i++) ticks.push(Math.round(i * step * 1e6) / 1e6);
  return ticks;
}

/** Ticks around [min, max] for a line that does not start at zero. */
export function niceRange(min: number, max: number, count = 3): number[] {
  if (min === max) {
    const pad = min === 0 ? 1 : Math.max(1, Math.abs(min) * 0.1);
    return niceRange(Math.max(0, min - pad), max + pad, count);
  }
  const raw = (max - min) / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((f) => f * pow >= raw) ?? 10) * pow;
  const lo = Math.floor(min / step + 1e-9) * step;
  const ticks: number[] = [];
  for (let v = lo; v < max + step - 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

/** The indexes of the trend days that have no neighbour within one day on either side: the line cannot draw them, so the chart draws a dot. */
export function isolatedTrend(points: { t: number }[]): number[] {
  if (points.length < 2) return [];
  const out: number[] = [];
  points.forEach((p, i) => {
    const before = i > 0 && p.t - points[i - 1].t <= 1;
    const after = i < points.length - 1 && points[i + 1].t - p.t <= 1;
    if (!before && !after) out.push(i);
  });
  return out;
}

export interface Metric {
  key: string;
  label: string;
  unit: string;
  /** null = nothing to plot for that session (every set failed) */
  value: (p: StatsPoint) => number | null;
}

/** Real load of a set on an exercise where the body is lifted: body weight + added load; null without a body weight. */
export function realLoadKg(best: BestSet | null, bodyKg: number | undefined): number | null {
  if (!best || bodyKg === undefined || best.reps === null || best.reps <= 0) return null;
  return Math.round((bodyKg + (best.weight ?? 0)) * 10) / 10;
}

/** « 5 reps · 78 kg (corps 73 + 5) », « 8 reps · 73 kg (corps 73) »; null when the real load is not known. */
export function fmtRealLoad(best: BestSet | null, bodyKg: number | undefined): string | null {
  const total = realLoadKg(best, bodyKg);
  if (total === null || !best || bodyKg === undefined) return null;
  const added = best.weight ?? 0;
  return `${best.reps} reps · ${fmtNum(total)} kg (corps ${fmtNum(bodyKg)}${added > 0 ? ` + ${fmtNum(added)}` : ''})`;
}

/** The metric « Charge réelle » of the exercises where the body is lifted (own stats only). */
const REAL_LOAD: Metric = { key: 'real', label: 'Charge réelle', unit: 'kg', value: (p) => realLoadKg(p.best, p.bodyKg) };

/**
 * What can be followed over time for an exercise: the weight when there is one, otherwise reps or seconds.
 * `bodyLoad`: the body is lifted (pull-ups, dips…) and the body weight is known: the real load can be followed too,
 * first when a load is added (it is the progression that counts), after the best set otherwise.
 */
export function metricsFor(kind: StatsExercise['kind'], bodyLoad = false): Metric[] {
  if (kind === 'charge') {
    return [
      ...(bodyLoad ? [REAL_LOAD] : []),
      { key: 'weight', label: bodyLoad ? 'Lest' : 'Charge', unit: 'kg', value: (p) => p.best?.weight ?? null },
      { key: 'volume', label: 'Volume', unit: 'kg', value: (p) => p.volumeKg },
      { key: 'reps', label: 'Reps', unit: 'reps', value: (p) => p.reps },
    ];
  }
  if (kind === 'temps') {
    return [
      { key: 'best', label: 'Meilleure tenue', unit: 's', value: (p) => p.best?.seconds ?? null },
      { key: 'total', label: 'Total', unit: 's', value: (p) => p.seconds },
    ];
  }
  return [
    { key: 'best', label: 'Meilleure série', unit: 'reps', value: (p) => p.best?.reps ?? null },
    ...(bodyLoad ? [REAL_LOAD] : []),
    { key: 'total', label: 'Total', unit: 'reps', value: (p) => p.reps },
  ];
}

/** Key of an exercise in the lists: its id, or its name once deleted. */
export const exerciseKey = (e: { exerciseId: number | null; name: string }) => (e.exerciseId === null ? `n:${e.name}` : `i:${e.exerciseId}`);

/** Is `a` a better set than `b` (weight first, then reps, then seconds)? */
export function betterSet(a: BestSet | null, b: BestSet | null): boolean {
  if (!a || !b) return false;
  return ((a.weight ?? 0) - (b.weight ?? 0) || (a.reps ?? 0) - (b.reps ?? 0) || (a.seconds ?? 0) - (b.seconds ?? 0)) > 0;
}
