import type { Exercise } from './types';

/** Rest times offered per exercise, in seconds; a value set elsewhere is added to the list. */
export const REST_STEPS = [30, 45, 60, 90, 120, 150, 180, 240, 300];

/** The range of repetitions an exercise off strength counts when none is set (same value in server/src/programme.ts). */
export const FLOW_RANGE = { targetMin: 6, targetMax: 10 } as const;

/** The longest duration the editor and the run screen offer in minutes: 10 h, MAX_SECONDS of server/src/programme.ts. */
export const MAX_MINUTES = 600;

/** The example in the empty note of an item: a strength one, a Pilates one, a bike one. */
export function notePlaceholder(ex: Pick<Exercise, 'discipline'>): string {
  if (ex.discipline === 'pilates') return 'Barre en position basse, sangles courtes…';
  if (ex.discipline === 'cardio') return 'Résistance 5, cadence régulière…';
  return 'Pieds surélevés, avec un sac lesté…';
}

/** « Au max » (to failure) is offered on strength only: off strength, repetitions always count a range. */
export const allowsMax = (ex: Pick<Exercise, 'discipline'>) => ex.discipline === 'strength';

/** A target as it may be run and saved: repetitions « to failure » off strength become FLOW_RANGE; anything else is returned as is. */
export function noFailure<T extends { targetMin: number | null; targetMax: number | null }>(t: T, ex: Pick<Exercise, 'discipline' | 'mode'>): T {
  if (allowsMax(ex) || ex.mode !== 'reps' || t.targetMin !== null || t.targetMax !== null) return t;
  return { ...t, ...FLOW_RANGE };
}

/** The values a new item of the editor starts with. */
export function newItem(ex: Exercise): { sets: number; targetMin: number | null; targetMax: number | null; weight: number | null; springs: number | null; restSeconds: number | null } {
  // springs: 1 × 6–10 (or 1 × 60 s) on the entry's springs, straight on to the next exercise
  if (ex.load === 'springs') {
    const timed = ex.mode === 'time';
    return { sets: 1, targetMin: timed ? 60 : FLOW_RANGE.targetMin, targetMax: timed ? 60 : FLOW_RANGE.targetMax, weight: null, springs: ex.defaultSprings, restSeconds: 0 };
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
