import type { Exercise } from './types';

/** Rest times offered per exercise, in seconds; a value set elsewhere is added to the list. */
export const REST_STEPS = [30, 45, 60, 90, 120, 150, 180, 240, 300];

/** The values a new item of the editor starts with. */
export function newItem(ex: Exercise): { sets: number; targetMin: number | null; targetMax: number | null; weight: number | null; springs: number | null; restSeconds: number | null } {
  // springs: 1 × 6–10 (or 1 × 60 s) on the entry's springs, straight on to the next exercise
  if (ex.load === 'springs') {
    const timed = ex.mode === 'time';
    return { sets: 1, targetMin: timed ? 60 : 6, targetMax: timed ? 60 : 10, weight: null, springs: ex.defaultSprings, restSeconds: 0 };
  }
  // the bike: 1 × 20 min, kept in seconds
  if (ex.discipline === 'cardio') return { sets: 1, targetMin: 1200, targetMax: 1200, weight: null, springs: null, restSeconds: null };
  const timed = ex.mode === 'time';
  return { sets: 3, targetMin: timed ? 30 : 8, targetMax: timed ? 45 : 12, weight: null, springs: null, restSeconds: null };
}

/** The rest times offered for an item, ascending; 0 (« Enchaîner ») only off strength, or when the item already rests 0. */
export function restChoices(ex: Exercise, rest: number | null): number[] {
  const steps = ex.discipline !== 'strength' ? [0, ...REST_STEPS] : REST_STEPS;
  return [...new Set(rest === null ? steps : [...steps, rest])].sort((a, b) => a - b);
}
