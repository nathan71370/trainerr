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
  /** the exercise of the program when this set is done on another one (replaced for this session) */
  plannedExerciseId?: number;
}

/**
 * An exercise replaced for this session only (machine taken, equipment missing): from set `fromSet` of
 * item `itemIndex` on, the sets are done on `exerciseId`. The program itself is never touched.
 */
export interface Swap {
  itemIndex: number;
  fromSet: number;
  exerciseId: number;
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
  /** replacements made during this session; absent on a run with none */
  swaps?: Swap[];
}

/** The replacement in force on a set: the latest one started at or before it. */
function swapAt(swaps: Swap[], itemIndex: number, setIndex: number): Swap | undefined {
  let found: Swap | undefined;
  for (const s of swaps) if (s.itemIndex === itemIndex && s.fromSet <= setIndex && (!found || s.fromSet >= found.fromSet)) found = s;
  return found;
}

export function buildSteps(workout: Workout, exercises: Exercise[], swaps: Swap[] = []): Step[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const steps: Step[] = [];
  workout.items.forEach((item, itemIndex) => {
    const planned = byId.get(item.exerciseId);
    if (!planned) return;
    for (let setIndex = 0; setIndex < item.sets; setIndex++) {
      // a replacement deleted since falls back to the exercise of the program
      const other = byId.get(swapAt(swaps, itemIndex, setIndex)?.exerciseId ?? -1);
      if (other && other.id !== planned.id) {
        // the range only carries over when it counts the same thing; the load of the program never does
        const sameMode = other.mode === planned.mode;
        steps.push({
          itemIndex,
          exerciseId: other.id,
          setIndex,
          setCount: item.sets,
          mode: other.mode,
          targetMin: sameMode ? item.targetMin : null,
          targetMax: sameMode ? item.targetMax : null,
          weight: null,
          plannedExerciseId: planned.id,
        });
        continue;
      }
      steps.push({
        itemIndex,
        exerciseId: planned.id,
        setIndex,
        setCount: item.sets,
        mode: planned.mode,
        targetMin: item.targetMin,
        targetMax: item.targetMax,
        weight: item.weight,
      });
    }
  });
  return steps;
}

/**
 * Replaces the exercise of the current step by `exerciseId` for the sets still to do (the sets already
 * done keep their exercise). Picking the exercise of the program again undoes the replacement.
 */
export function swapExercise(state: RunState, workout: Workout, steps: Step[], exerciseId: number): RunState {
  const cur = steps[state.stepIndex];
  if (!cur || state.phase === 'done' || cur.exerciseId === exerciseId) return state;
  const planned = workout.items[cur.itemIndex]?.exerciseId;
  if (planned === undefined) return state;
  // what is decided for the earlier sets stays; anything from this set on is replaced by the new choice
  const kept = (state.swaps ?? []).filter((s) => s.itemIndex !== cur.itemIndex || s.fromSet < cur.setIndex);
  const before = swapAt(kept, cur.itemIndex, cur.setIndex)?.exerciseId ?? planned;
  const swaps = before === exerciseId ? kept : [...kept, { itemIndex: cur.itemIndex, fromSet: cur.setIndex, exerciseId }];
  return { ...state, swaps };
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
