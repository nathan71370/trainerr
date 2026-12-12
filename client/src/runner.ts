/**
 * Workout engine: a flat list of steps (one per set) and a minimal
 * state (current step, phase, end of the rest, log of the sets done).
 * Everything is pure: the state is serialisable and survives a reload.
 */
import type { Exercise, Mode, PerformedSet, Workout } from './types';

export interface Step {
  itemIndex: number;
  exerciseId: number;
  setIndex: number;
  setCount: number;
  mode: Mode;
  targetMin: number | null;
  targetMax: number | null;
  weight: number | null;
}

export interface DoneSet extends PerformedSet {
  exerciseId: number;
  setIndex: number;
  /** end of the set (ms); absent on a session resumed from before the timestamps */
  doneAt?: number;
}

export type Phase = 'warmup' | 'work' | 'rest' | 'done';

export interface RunState {
  workoutId: number;
  startedAt: number;
  /** step in progress (work) or coming up (rest) */
  stepIndex: number;
  phase: Phase;
  restEndsAt: number | null;
  log: DoneSet[];
}

export function buildSteps(workout: Workout, exercises: Exercise[]): Step[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const steps: Step[] = [];
  workout.items.forEach((item, itemIndex) => {
    const ex = byId.get(item.exerciseId);
    if (!ex) return;
    for (let setIndex = 0; setIndex < item.sets; setIndex++) {
      steps.push({
        itemIndex,
        exerciseId: ex.id,
        setIndex,
        setCount: item.sets,
        mode: ex.mode,
        targetMin: item.targetMin,
        targetMax: item.targetMax,
        weight: item.weight,
      });
    }
  });
  return steps;
}

/** Warm-up steps of a workout: one per non-empty line. */
export function warmupLines(warmup: string | undefined): string[] {
  return (warmup ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

export function startRun(workoutId: number, now: number, withWarmup = false): RunState {
  return { workoutId, startedAt: now, stepIndex: 0, phase: withWarmup ? 'warmup' : 'work', restEndsAt: null, log: [] };
}

/** End of the warm-up: on to the first set. */
export function endWarmup(state: RunState): RunState {
  if (state.phase !== 'warmup') return state;
  return { ...state, phase: 'work' };
}

export function completeSet(state: RunState, steps: Step[], result: PerformedSet, now: number, restSeconds: number): RunState {
  const step = steps[state.stepIndex];
  if (!step || state.phase !== 'work') return state;
  const log = [...state.log, { exerciseId: step.exerciseId, setIndex: step.setIndex, ...result, doneAt: now }];
  const next = state.stepIndex + 1;
  if (next >= steps.length) return { ...state, log, phase: 'done', restEndsAt: null };
  return { ...state, log, stepIndex: next, phase: 'rest', restEndsAt: now + restSeconds * 1000 };
}

export function skipRest(state: RunState): RunState {
  if (state.phase !== 'rest') return state;
  return { ...state, phase: 'work', restEndsAt: null };
}

export function extendRest(state: RunState, seconds: number): RunState {
  if (state.phase !== 'rest' || state.restEndsAt === null) return state;
  return { ...state, restEndsAt: state.restEndsAt + seconds * 1000 };
}

/** Skips the rest of the current exercise; ends the session if nothing is left after it. */
export function skipExercise(state: RunState, steps: Step[]): RunState {
  const cur = steps[state.stepIndex];
  if (!cur || state.phase === 'done' || state.phase === 'warmup') return state;
  const next = steps.findIndex((s, i) => i > state.stepIndex && s.itemIndex !== cur.itemIndex);
  if (next === -1) return { ...state, phase: 'done', restEndsAt: null };
  return { ...state, stepIndex: next, phase: 'work', restEndsAt: null };
}

export type SetMark = 'done' | 'skipped' | 'current' | 'todo';

/** XP per session, as the server counts it (server/src/xp.ts). */
export const SESSION_BASE_XP = 50;
export const SET_XP = 10;

/** XP the session is worth if it stopped now: nothing before the first set (an empty session is not recorded). */
export function earnedXp(setsDone: number): number {
  return setsDone > 0 ? SESSION_BASE_XP + SET_XP * setsDone : 0;
}

/** One mark per set of the session: done, skipped (its exercise was passed), the one in progress, or still to do. */
export function setMarks(steps: Step[], state: Pick<RunState, 'stepIndex' | 'phase' | 'log'>): SetMark[] {
  let logged = 0;
  return steps.map((step, i) => {
    const entry = state.log[logged];
    if (entry && entry.exerciseId === step.exerciseId && entry.setIndex === step.setIndex && (i < state.stepIndex || state.phase === 'done')) {
      logged++;
      return 'done';
    }
    if (i < state.stepIndex || state.phase === 'done') return 'skipped';
    return i === state.stepIndex && state.phase !== 'warmup' ? 'current' : 'todo';
  });
}

export function totalSets(steps: Step[]): number {
  return steps.length;
}

type LastSets = { date?: string; sets: PerformedSet[] } | undefined;

/** Value shown at the start of a set (reps or seconds), before any manual adjustment. */
export function startValue(step: Pick<Step, 'setIndex' | 'targetMin' | 'targetMax'>, mode: Mode, last: LastSets): number {
  const target = step.targetMax ?? step.targetMin ?? null;
  // same set as last time; a set added since starts from the last one done
  const previous = last?.sets[step.setIndex] ?? last?.sets.at(-1);
  if (mode === 'time') {
    // the timer counts down to a target: it is not lowered to a shorter hold
    const held = previous?.seconds ?? null;
    if (target === null) return held ?? 30;
    return Math.max(target, held ?? 0);
  }
  // reps start from what was done, not from the top of the range
  return previous?.reps ?? target ?? 8;
}

/** What you need to know during the break before starting a new exercise. */
export interface Prep {
  /** weight to set up: the one of last time, otherwise the one of the program */
  weight: number | null;
  /** sets of the last session, already formatted; null if never done */
  lastLine: string | null;
  /** top of the range on every set last time: time to load heavier */
  raise: boolean;
}

/**
 * Preparation of step `stepIndex` if it opens a new exercise, otherwise null
 * (between two sets of the same exercise, there is nothing to change).
 */
export function prepFor(steps: Step[], stepIndex: number, exercise: Pick<Exercise, 'mode' | 'weighted'>, last: LastSets): Prep | null {
  const step = steps[stepIndex];
  if (!step) return null;
  const before = steps[stepIndex - 1];
  if (before && before.itemIndex === step.itemIndex) return null;

  const sets = last?.sets ?? [];
  const value = (s: PerformedSet) => (exercise.mode === 'time' ? s.seconds : s.reps);
  const kg = (w: number) => `${Number.isInteger(w) ? w : w.toFixed(1).replace('.', ',')} kg`;
  const show = (s: PerformedSet) => (value(s) === null ? '–' : exercise.mode === 'time' ? `${value(s)} s` : String(value(s)));

  let lastLine: string | null = null;
  if (sets.length > 0) {
    const weights = exercise.weighted ? sets.map((s) => s.weight ?? 0) : [];
    const sameWeight = weights.every((w) => w === weights[0]);
    if (weights.length === 0 || (sameWeight && weights[0] === 0)) lastLine = sets.map(show).join(' · ');
    else if (sameWeight) lastLine = `${sets.map(show).join(' · ')} @ ${kg(weights[0])}`;
    else lastLine = sets.map((s, i) => `${show(s)} @ ${kg(weights[i])}`).join(' · ');
  }

  // the heaviest weight of last time: that is the one that ended up being held
  const lastWeight = sets.reduce<number | null>((m, s) => (s.weight ? Math.max(m ?? 0, s.weight) : m), null);
  const weight = exercise.weighted ? lastWeight ?? step.weight : null;

  const raise =
    exercise.weighted &&
    step.targetMax !== null &&
    sets.length >= step.setCount &&
    sets.every((s) => (value(s) ?? 0) >= step.targetMax!);

  if (weight === null && lastLine === null) return null;
  return { weight, lastLine, raise };
}
