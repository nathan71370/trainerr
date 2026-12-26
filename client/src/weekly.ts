/** Formatting of the weekly review (the computation is done by the server). */
import { fmtMinutes, fmtSprings, fmtWeight } from './format';
import type { BestSet, Delta, Discipline, Tendance } from './types';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Shifts a YYYY-MM-DD date by a number of days. */
export function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** « du 7 au 13 décembre », « du 30 novembre au 6 décembre », « du 28 décembre 2026 au 3 janvier 2027 » */
export function fmtWeekRange(start: string, end: string): string {
  const [ys, ms, ds] = start.split('-').map(Number);
  const [ye, me, de] = end.split('-').map(Number);
  const day = (d: number) => (d === 1 ? '1er' : String(d));
  if (ys !== ye) return `du ${day(ds)} ${MONTHS[ms - 1]} ${ys} au ${day(de)} ${MONTHS[me - 1]} ${ye}`;
  if (ms !== me) return `du ${day(ds)} ${MONTHS[ms - 1]} au ${day(de)} ${MONTHS[me - 1]}`;
  return `du ${day(ds)} au ${day(de)} ${MONTHS[me - 1]}`;
}

/** Number the French way: decimal comma, one decimal at most. */
export function fmtNum(n: number): string {
  const r = Math.round(n * 10) / 10;
  return String(r).replace('.', ',').replace('-', '−');
}

/** « +17,5 % », « −3 », « = »; without a percentage (starting from zero) the raw difference is given with its unit. */
export function fmtDelta(d: Delta, unit = ''): string {
  if (d.abs === 0) return '=';
  const sign = d.abs > 0 ? '+' : '';
  if (d.pct !== null) return `${sign}${fmtNum(d.pct)} %`;
  return `${sign}${fmtNum(d.abs)}${unit ? ` ${unit}` : ''}`;
}

export function deltaTone(d: Delta): 'up' | 'down' | 'flat' {
  return d.abs > 0 ? 'up' : d.abs < 0 ? 'down' : 'flat';
}

/** « 10 kg × 8 », « 9 reps », « 40 s »; off strength « 8 reps · 3 ressorts », the bike « 20 min » (never kilograms) */
export function fmtBest(b: BestSet | null, discipline?: Discipline): string {
  if (!b) return '–';
  if (discipline === 'cardio' && b.seconds !== null) return fmtMinutes(b.seconds);
  if (discipline !== 'pilates' && b.weight !== null && b.weight > 0) return `${fmtWeight(b.weight)} × ${b.reps ?? 0}`;
  const springs = typeof b.springs === 'number' ? ` · ${fmtSprings(b.springs)}` : '';
  if (b.reps !== null) return `${b.reps} reps${springs}`;
  return `${b.seconds ?? 0} s${springs}`;
}

export const TENDANCE_LABEL: Record<Tendance, string> = {
  progression: 'En progrès',
  stable: 'Stable',
  recul: 'En recul',
  nouveau: 'Nouveau',
  absent: 'Pas fait',
};

/** The badge of an exercise's line: off strength no trend of any kind, only « Nouveau » and « Pas fait » (facts). */
export function trendTag(e: { tendance: Tendance; discipline: Discipline }): Tendance | null {
  if (e.discipline !== 'strength' && e.tendance !== 'nouveau' && e.tendance !== 'absent') return null;
  return e.tendance;
}
