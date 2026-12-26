/**
 * Workout engine: a flat list of steps (one per set) and a minimal
 * state (current step, phase, end of the rest, log of the sets done).
 * Everything is pure: the state is serialisable and survives a reload.
 */
import { MAX_SPRINGS, type Exercise, type Implement, type Mode, type PerformedSet, type Workout, type WorkoutItem } from './types';
import { autoImplement, implementOf } from './plates';
import { pairLinks } from './superset';
import { noFailure } from './editor';
import { disciplineSetsLine } from './format';

export interface Step {
  itemIndex: number;
  exerciseId: number;
  setIndex: number;
  setCount: number;
  mode: Mode;
  targetMin: number | null;
  targetMax: number | null;
  weight: number | null;
  /** rest after this set, in seconds; null = the member's general rest; 0 = straight on to the next set */
  restSeconds: number | null;
  /** the instruction written for this exercise in the workout; empty when none (or when the exercise is replaced) */
  note: string;
  /** what the set is loaded on (bar, dumbbells…): decides the discs to prepare */
  implement: Implement;
  /** springs planned for this set (springs exercises); null when none, and on a replacement */
  springs: number | null;
  /** the exercise of the program when this set is done on another one (replaced for this session) */
  plannedExerciseId?: number;
  /** what the progress bar and "skip" treat as one block: the item, or the first item of its superset */
  group: number;
  /** superset: the item this exercise is paired with; absent outside a superset */
  partner?: number;
  /** superset: the next step is the partner's set, done right away; the rest comes after that one */
  chain?: boolean;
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

/**
 * One step per set. The sets of an exercise follow each other, except in a superset: there the two exercises
 * alternate (A1 B1, A2 B2…), the first of each round chains into the second, and the sets one of them has
 * in excess come last, one by one.
 */
export function buildSteps(workout: Workout, exercises: Exercise[], swaps: Swap[] = []): Step[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  // an exercise deleted since has no step: its item is left out before pairing, so nothing chains into a hole
  const present = workout.items.map((item, itemIndex) => ({ item, itemIndex })).filter(({ item }) => byId.has(item.exerciseId));
  const links = pairLinks(present.map(({ item }) => item));
  const steps: Step[] = [];
  for (let n = 0; n < present.length; n++) {
    if (!links[n]) {
      steps.push(...itemSteps(present[n].item, present[n].itemIndex, byId, swaps, present[n].itemIndex));
      continue;
    }
    const [a, b] = [present[n], present[n + 1]];
    // one rest for the pair: each exercise's own, otherwise its partner's (otherwise the general one)
    const rest = (own: WorkoutItem, other: WorkoutItem) => own.restSeconds ?? other.restSeconds ?? null;
    const first = itemSteps(a.item, a.itemIndex, byId, swaps, a.itemIndex).map((s) => ({ ...s, partner: b.itemIndex, restSeconds: rest(a.item, b.item) }));
    const second = itemSteps(b.item, b.itemIndex, byId, swaps, a.itemIndex).map((s) => ({ ...s, partner: a.itemIndex, restSeconds: rest(b.item, a.item) }));
    for (let round = 0; round < Math.max(first.length, second.length); round++) {
      if (first[round]) steps.push(second[round] ? { ...first[round], chain: true } : first[round]);
      if (second[round]) steps.push(second[round]);
    }
    n++;
  }
  return steps;
}

/** The steps of one item of the workout, with the replacements of this session. */
function itemSteps(item: WorkoutItem, itemIndex: number, byId: Map<number, Exercise>, swaps: Swap[], group: number): Step[] {
  const steps: Step[] = [];
  const planned = byId.get(item.exerciseId);
  if (!planned) return steps;
  for (let setIndex = 0; setIndex < item.sets; setIndex++) {
    // a replacement deleted since falls back to the exercise of the program
    const other = byId.get(swapAt(swaps, itemIndex, setIndex)?.exerciseId ?? -1);
    if (other && other.id !== planned.id) {
      // the range only carries over when it counts the same thing; the load of the program never does
      const sameMode = other.mode === planned.mode;
      // off strength, a range « to the max » is never run to failure
      const target = noFailure({ targetMin: sameMode ? item.targetMin : null, targetMax: sameMode ? item.targetMax : null }, other);
      steps.push({
        itemIndex,
        exerciseId: other.id,
        setIndex,
        setCount: item.sets,
        mode: other.mode,
        targetMin: target.targetMin,
        targetMax: target.targetMax,
        weight: null,
        // the rest is the one planned here; the note and the implement were about the exercise of the program
        restSeconds: item.restSeconds ?? null,
        note: '',
        implement: autoImplement(other.equipment),
        springs: null,
        plannedExerciseId: planned.id,
        group,
      });
      continue;
    }
    const target = noFailure({ targetMin: item.targetMin, targetMax: item.targetMax }, planned);
    steps.push({
      itemIndex,
      exerciseId: planned.id,
      setIndex,
      setCount: item.sets,
      mode: planned.mode,
      targetMin: target.targetMin,
      targetMax: target.targetMax,
      weight: item.weight,
      restSeconds: item.restSeconds ?? null,
      note: item.note ?? '',
      implement: implementOf(item, planned),
      springs: item.springs ?? null,
      group,
    });
  }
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

/**
 * `generalRest`: the member's rest in seconds, used when the exercise just done has none of its own.
 * The rest is the one of the exercise just done, also before the first set of the next exercise.
 * In a superset, the first exercise of a round chains into the second with no rest: the timer starts after the pair.
 * A rest of 0 (a flowing Pilates session) opens the next set at once, with no rest screen.
 */
export function completeSet(state: RunState, steps: Step[], result: PerformedSet, now: number, generalRest: number): RunState {
  const step = steps[state.stepIndex];
  if (!step || state.phase !== 'work') return state;
  const restSeconds = step.restSeconds ?? generalRest;
  const log = [...state.log, { exerciseId: step.exerciseId, setIndex: step.setIndex, ...result, doneAt: now }];
  const next = state.stepIndex + 1;
  if (next >= steps.length) return { ...state, log, phase: 'done', restEndsAt: null };
  if (step.chain || restSeconds === 0) return { ...state, log, stepIndex: next, phase: 'work', restEndsAt: null };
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

/** Skips the rest of the current exercise (of both exercises, in a superset); ends the session if nothing is left after it. */
export function skipExercise(state: RunState, steps: Step[]): RunState {
  const cur = steps[state.stepIndex];
  if (!cur || state.phase === 'done' || state.phase === 'warmup') return state;
  const next = steps.findIndex((s, i) => i > state.stepIndex && s.group !== cur.group);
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

/** the last set done of that exercise (this run, then last time), else the planned springs, else the entry's default, else 0 */
export function startSprings(step: Pick<Step, 'springs'>, exercise: Pick<Exercise, 'defaultSprings'>, previousInRun: PerformedSet[], last: { sets: PerformedSet[] } | undefined): number {
  const lastDone = (sets: PerformedSet[]) => sets.findLast((s) => typeof s.springs === 'number')?.springs ?? null;
  const n = lastDone(previousInRun) ?? lastDone(last?.sets ?? []) ?? step.springs ?? exercise.defaultSprings ?? 0;
  // a value stored before a change of the limit, or by hand, still lands on the stepper
  return Math.min(MAX_SPRINGS, Math.max(0, Math.round(n)));
}

/**
 * Value shown at the start of a set (reps or seconds), before any manual adjustment.
 * `progress` false (Pilates, the bike): a timed set aims at the target of the item, never at a longer hold of last time.
 */
export function startValue(step: Pick<Step, 'setIndex' | 'targetMin' | 'targetMax'> & { setCount?: number }, mode: Mode, last: LastSets, progress = true): number {
  const target = step.targetMax ?? step.targetMin ?? null;
  // same set as last time; a set added since starts from the last one done
  const previous = last?.sets[step.setIndex] ?? last?.sets.at(-1);
  if (mode === 'time') {
    // the timer counts down to a target: it is not lowered to a shorter hold
    const held = previous?.seconds ?? null;
    if (target === null) return held ?? 30;
    if (!progress) return target;
    // the top of the range held on every set last time: the timer asks for a little more (see adviceFor)
    if (step.setCount !== undefined && toppedOut(last?.sets ?? [], mode, step.setCount, step.targetMax)) return nextHold(last?.sets ?? []);
    return Math.max(target, held ?? 0);
  }
  // reps start from what was done, not from the top of the range
  return previous?.reps ?? target ?? 8;
}

/** The bike counts whole minutes (at least one): the duration shown by its stepper is the one saved. */
export const rideSeconds = (seconds: number) => Math.max(1, Math.round(seconds / 60)) * 60;

/**
 * Bodyweight exercises that take an added load well (belt, vest, backpack, a dumbbell held or between the feet).
 * Catalogue slugs; any other bodyweight exercise can still be loaded by hand during the session.
 */
const LOADABLE = new Set([
  'pullup', 'chinup', 'negative-pullup', 'dip', 'bench-dip', 'push-up', 'decline-push-up', 'deficit-pushup', 'diamond-push-up',
  'inverted-row', 'calf-raise', 'glute-bridge', 'single-leg-glute-bridge', 'split-squat', 'lateral-lunge',
]);
/** Repetitions at bodyweight from which adding load does more than adding repetitions. */
export const LOAD_FROM_REPS = 12;
/** Seconds added to a hold once the top of the range is held on every set. */
export const HOLD_STEP = 5;

/** An added load can be entered: repetitions at bodyweight, on strength only (never springs, never the bike). */
export const canLoad = (exercise: Pick<Exercise, 'mode' | 'load' | 'discipline'>) => exercise.discipline === 'strength' && exercise.mode === 'reps' && exercise.load === 'none';

/** What a set saves: the count of its mode (seconds for a timed one, the bike included) and only the load the exercise is done with. */
export function setResult(exercise: Pick<Exercise, 'mode' | 'load'>, count: number, load: { weight: number | null; springs: number | null }): PerformedSet {
  const onSprings = exercise.load === 'springs';
  return {
    reps: exercise.mode === 'reps' ? count : null,
    seconds: exercise.mode === 'time' ? count : null,
    weight: onSprings ? null : load.weight,
    springs: onSprings ? load.springs : null,
  };
}

const valueOf = (s: PerformedSet, mode: Mode) => (mode === 'time' ? s.seconds : s.reps) ?? 0;

/** Every planned set was done, each at the top of the range or over. */
function toppedOut(sets: PerformedSet[], mode: Mode, setCount: number, targetMax: number | null): boolean {
  return targetMax !== null && sets.length > 0 && sets.length >= setCount && sets.every((s) => valueOf(s, mode) >= targetMax);
}

/** The hold to aim at once the range is held everywhere: one step over the shortest hold of last time (47 s → 50 s, 50 s → 55 s). */
function nextHold(sets: PerformedSet[]): number {
  const shortest = Math.min(...sets.map((s) => s.seconds ?? 0));
  return Math.floor(shortest / HOLD_STEP) * HOLD_STEP + HOLD_STEP;
}

/** The next step of an exercise, from what was done last time. */
export type Advice =
  /** with a load, top of the range on every set: a heavier load, back to the bottom of the range */
  | { kind: 'raise'; restartAt: number | null }
  /** at bodyweight, enough repetitions: add load (`from` = the load of last time, 0 the first time) */
  | { kind: 'load'; from: number; best: number }
  /** at bodyweight, top of the range on every set and no load to add: one more repetition */
  | { kind: 'beyond' }
  /** timed, top of the range held on every set: hold `seconds` */
  | { kind: 'longer'; seconds: number };

/** The next step earned last time; never off strength (no progression of any kind on Pilates or the bike). */
export function adviceFor(
  exercise: Pick<Exercise, 'mode' | 'weighted' | 'slug' | 'discipline'>,
  target: Pick<Step, 'setCount' | 'targetMin' | 'targetMax'>,
  last: LastSets,
): Advice | null {
  if (exercise.discipline !== 'strength') return null;
  const sets = last?.sets ?? [];
  if (sets.length === 0 || sets.length < target.setCount) return null;
  const topped = toppedOut(sets, exercise.mode, target.setCount, target.targetMax);
  const best = Math.max(...sets.map((s) => valueOf(s, exercise.mode)));
  if (exercise.mode === 'time') return topped ? { kind: 'longer', seconds: nextHold(sets) } : null;
  if (exercise.weighted) return topped ? { kind: 'raise', restartAt: target.targetMin } : null;

  const from = Math.max(...sets.map((s) => s.weight ?? 0));
  // with a range, the range decides; "to the max", the best set does
  const enough = target.targetMax !== null ? topped : best >= LOAD_FROM_REPS;
  // already loaded: the load goes up like any other; at bodyweight, only from enough repetitions on an exercise that takes it
  if (enough && (from > 0 || (best >= LOAD_FROM_REPS && LOADABLE.has(exercise.slug ?? '')))) return { kind: 'load', from, best };
  return topped ? { kind: 'beyond' } : null;
}

/** What you need to know during the break before starting a new exercise. */
export interface Prep {
  /** weight to set up: the one of last time, otherwise the one of the program */
  weight: number | null;
  /** `weight` is a load added to a bodyweight exercise */
  added: boolean;
  /** springs to set up on a springs exercise (see startSprings); null on any other */
  springs: number | null;
  /** sets of the last session, already formatted; null if never done */
  lastLine: string | null;
  /** the next step, when last time earned one */
  advice: Advice | null;
  /** the instruction written for this exercise in the workout; empty when none */
  note: string;
  /** what `weight` is loaded on: with the member's bars and discs, gives the discs to put on */
  implement: Implement;
}

/**
 * Preparation of step `stepIndex` if it opens a new exercise, otherwise null
 * (between two sets of the same exercise, there is nothing to change; in a superset the two exercises
 * alternate, and each one is only prepared before its first set).
 */
export function prepFor(
  steps: Step[],
  stepIndex: number,
  exercise: Pick<Exercise, 'mode' | 'weighted' | 'slug' | 'load' | 'discipline' | 'defaultSprings'>,
  last: LastSets,
  previousInRun: PerformedSet[] = [],
): Prep | null {
  const step = steps[stepIndex];
  if (!step) return null;
  if (steps.slice(0, stepIndex).some((s) => s.itemIndex === step.itemIndex)) return null;

  const sets = last?.sets ?? [];
  const advice = adviceFor(exercise, step, last);
  // off strength: never a weight; the springs to set up on a reformer, the line of last time in springs or minutes
  const offStrength = disciplineSetsLine(sets, exercise);
  if (offStrength !== null) {
    const springs = exercise.load === 'springs' ? startSprings(step, exercise, previousInRun, last) : null;
    const lastLine = sets.length > 0 ? offStrength : null;
    if (springs === null && lastLine === null && !step.note) return null;
    return { weight: null, added: false, springs, lastLine, advice, note: step.note, implement: 'none' };
  }

  const value = (s: PerformedSet) => (exercise.mode === 'time' ? s.seconds : s.reps);
  const kg = (w: number) => `${Number.isInteger(w) ? w : w.toFixed(1).replace('.', ',')} kg`;
  const show = (s: PerformedSet) => (value(s) === null ? '–' : exercise.mode === 'time' ? `${value(s)} s` : String(value(s)));

  let lastLine: string | null = null;
  if (sets.length > 0) {
    const weights = sets.map((s) => s.weight ?? 0);
    const sameWeight = weights.every((w) => w === weights[0]);
    if (sameWeight && weights[0] === 0) lastLine = sets.map(show).join(' · ');
    else if (sameWeight) lastLine = `${sets.map(show).join(' · ')} @ ${kg(weights[0])}`;
    else lastLine = sets.map((s, i) => (weights[i] > 0 || exercise.weighted ? `${show(s)} @ ${kg(weights[i])}` : show(s))).join(' · ');
  }

  // the heaviest weight of last time: that is the one that ended up being held
  const lastWeight = sets.reduce<number | null>((m, s) => (s.weight ? Math.max(m ?? 0, s.weight) : m), null);
  const weight = exercise.weighted ? lastWeight ?? step.weight : lastWeight;

  if (weight === null && lastLine === null && !step.note) return null;
  // an added load (belt, vest) is not made of the discs of a bar
  return { weight, added: !exercise.weighted, springs: null, lastLine, advice, note: step.note, implement: exercise.weighted ? step.implement : 'none' };
}
