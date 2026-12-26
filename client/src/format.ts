import type { Mode, WorkoutItem } from './types';
import type { Step } from './runner';

/** « 8–12 », « max », « 45–60 s »; with `minutes` (the bike, targets kept in seconds): « 20 min », « 15–20 min » */
export function fmtTarget(t: { targetMin: number | null; targetMax: number | null }, mode: Mode, minutes = false): string {
  if (t.targetMin === null && t.targetMax === null) return 'max';
  const unit = minutes ? ' min' : mode === 'time' ? ' s' : '';
  const n = (v: number) => (minutes ? Math.max(1, Math.round(v / 60)) : v);
  if (t.targetMin !== null && t.targetMax !== null && t.targetMin !== t.targetMax) return `${n(t.targetMin)}–${n(t.targetMax)}${unit}`;
  return `${n((t.targetMax ?? t.targetMin)!)}${unit}`;
}

export function fmtSpec(item: WorkoutItem | Step, mode: Mode, minutes = false): string {
  const sets = 'sets' in item ? item.sets : item.setCount;
  return `${sets} × ${fmtTarget(item, mode, minutes)}`;
}

/** « 0 ressort », « 1 ressort », « 3 ressorts » */
export function fmtSprings(n: number): string {
  return `${n} ${n > 1 ? 'ressorts' : 'ressort'}`;
}

/** A duration in whole minutes, at least one: « 20 min ». */
export function fmtMinutes(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}

export function fmtWeight(w: number | null): string {
  if (w === null) return '';
  return `${Number.isInteger(w) ? w : w.toFixed(1).replace('.', ',')} kg`;
}

/** A rest time: « 45 s », « 1:30 ». */
export function fmtRest(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function parseLocal(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function fmtLongDate(date: string): string {
  const d = parseLocal(date);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function fmtShortDate(date: string): { day: string; month: string } {
  const d = parseLocal(date);
  return { day: String(d.getDate()), month: MONTHS_SHORT[d.getMonth()] };
}

/** Rough estimate: 45 s per set + rest. */
export function estimateMinutes(sets: number, restSeconds: number): number {
  return Math.round((sets * (45 + restSeconds)) / 60);
}

export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}
