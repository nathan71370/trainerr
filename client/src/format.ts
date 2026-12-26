import type { Exercise, Mode, PerformedSet, WorkoutItem } from './types';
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

/**
 * The springs an item is done on: its own, else the entry's default (an item saved by an older client has none),
 * as the editor's stepper shows them. Null when the exercise is not loaded in springs.
 */
export function itemSprings(item: { springs?: number | null }, ex: Pick<Exercise, 'load' | 'defaultSprings'>): number | null {
  return ex.load === 'springs' ? item.springs ?? ex.defaultSprings ?? 0 : null;
}

/** A duration in whole minutes, at least one: « 20 min ». */
export function fmtMinutes(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}

/**
 * The sets of last time off strength, never in kilograms: « 8 · 8 reps · 3 ressorts », each set in full when the
 * springs change (« 8 reps · 3 ressorts, 8 reps · 2 ressorts »), the bike in minutes (« 20 min »).
 * Null for a strength exercise: the caller's own line applies.
 */
export function disciplineSetsLine(sets: PerformedSet[], ex: Pick<Exercise, 'mode' | 'load' | 'discipline'>): string | null {
  if (ex.discipline === 'strength') return null;
  if (ex.discipline === 'cardio') return sets.map((s) => (s.seconds === null ? '–' : fmtMinutes(s.seconds))).join(' · ');
  const timed = ex.mode === 'time';
  const value = (s: PerformedSet) => {
    const v = timed ? s.seconds : s.reps;
    return v === null ? '–' : String(v);
  };
  const unit = timed ? ' s' : ' reps';
  const springsOf = (s: PerformedSet) => (ex.load === 'springs' && typeof s.springs === 'number' ? s.springs : null);
  const springs = sets.map(springsOf);
  const withSprings = (n: number | null) => (n === null ? '' : ` · ${fmtSprings(n)}`);
  if (springs.every((n) => n === springs[0])) return `${sets.map(value).join(' · ')}${unit}${withSprings(springs[0] ?? null)}`;
  return sets.map((s, i) => `${value(s)}${unit}${withSprings(springs[i])}`).join(', ');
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

/**
 * Rough length of a workout: 45 s per set plus the general rest after each one. Off strength, a timed set lasts its
 * target (a 20 min ride counts 20 min); an item set to « Enchaîner » (rest 0) adds no rest. A strength workout is
 * estimated exactly as before (its own rests and hold times are not counted). Exercises deleted since count nothing.
 */
export function estimateMinutes(items: WorkoutItem[], exercises: Pick<Exercise, 'id' | 'mode' | 'discipline'>[], restSeconds: number): number {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  let seconds = 0;
  for (const it of items) {
    const ex = byId.get(it.exerciseId);
    if (!ex) continue;
    const target = it.targetMax ?? it.targetMin;
    const work = ex.discipline !== 'strength' && ex.mode === 'time' && target !== null ? target : 45;
    seconds += it.sets * (work + (it.restSeconds === 0 ? 0 : restSeconds));
  }
  return Math.round(seconds / 60);
}

export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}
