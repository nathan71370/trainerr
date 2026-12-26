import { describe, expect, test } from 'vitest';
import { buildSteps, canLoad, completeSet, earnedXp, endWarmup, extendRest, setMarks, skipExercise, skipRest, prepFor, adviceFor, rideSeconds, setResult, startRun, startSprings, startValue, swapExercise, warmupLines } from './runner';
import { estimateMinutes } from './format';
import { progressionHints } from './store';
import type { Exercise, Workout } from './types';

const exercises: Exercise[] = [
  { id: 1, name: 'Dips', muscles: '', mode: 'reps', weighted: false, unilateral: false, notes: '', media: null, anim: null, builtin: true, slug: null, group: null, equipment: [], discipline: 'strength', load: 'none', defaultSprings: null },
  { id: 2, name: 'Développé incliné', muscles: '', mode: 'reps', weighted: true, unilateral: false, notes: '', media: null, anim: null, builtin: true, slug: null, group: null, equipment: [], discipline: 'strength', load: 'kg', defaultSprings: null },
  { id: 3, name: 'Gainage', muscles: '', mode: 'time', weighted: false, unilateral: false, notes: '', media: null, anim: null, builtin: true, slug: null, group: null, equipment: [], discipline: 'strength', load: 'none', defaultSprings: null },
];
const workout: Workout = {
  id: 7,
  name: 'Séance B',
  subtitle: 'Poussée',
  warmup: 'Cercles de bras\n\n  10 pompes  \n',
  items: [
    { id: 10, exerciseId: 1, position: 0, sets: 2, targetMin: null, targetMax: null, weight: null },
    { id: 11, exerciseId: 2, position: 1, sets: 2, targetMin: 8, targetMax: 12, weight: 12 },
    { id: 12, exerciseId: 3, position: 2, sets: 1, targetMin: 45, targetMax: 60, weight: null },
  ],
};
const steps = buildSteps(workout, exercises);
const T0 = 1_000_000;

describe('buildSteps', () => {
  test('unfolds every set of every exercise in order', () => {
    expect(steps.map((s) => [s.exerciseId, s.setIndex])).toEqual([[1, 0], [1, 1], [2, 0], [2, 1], [3, 0]]);
    expect(steps[2]).toMatchObject({ itemIndex: 1, setCount: 2, mode: 'reps', targetMin: 8, targetMax: 12, weight: 12 });
    expect(steps[4].mode).toBe('time');
  });

  test('ignores exercises deleted in the meantime', () => {
    const w = { ...workout, items: [...workout.items, { id: 13, exerciseId: 99, position: 3, sets: 3, targetMin: null, targetMax: null, weight: null }] };
    expect(buildSteps(w, exercises)).toHaveLength(5);
  });
});

describe('warm-up', () => {
  test('one step per non-empty line', () => {
    expect(warmupLines(workout.warmup)).toEqual(['Cercles de bras', '10 pompes']);
    expect(warmupLines('')).toEqual([]);
    expect(warmupLines(undefined)).toEqual([]);
  });

  test('the session starts with the warm-up, no set possible before it is finished', () => {
    const s = startRun(workout.id, T0, true);
    expect(s.phase).toBe('warmup');
    expect(completeSet(s, steps, { reps: 9, seconds: null, weight: null }, T0, 90)).toBe(s);
    expect(skipExercise(s, steps)).toBe(s);
    const w = endWarmup(s);
    expect(w).toMatchObject({ phase: 'work', stepIndex: 0, startedAt: T0, log: [] });
    expect(endWarmup(w)).toBe(w);
  });
});

describe('flow', () => {
  test('starts on the first set, working', () => {
    const s = startRun(workout.id, T0);
    expect(s.stepIndex).toBe(0);
    expect(s.phase).toBe('work');
    expect(s.log).toEqual([]);
  });

  test('finishing a set logs it and starts the rest towards the next set', () => {
    const s = completeSet(startRun(workout.id, T0), steps, { reps: 9, seconds: null, weight: null }, T0 + 5000, 90);
    expect(s.log).toEqual([{ exerciseId: 1, setIndex: 0, reps: 9, seconds: null, weight: null, doneAt: T0 + 5000 }]);
    expect(s.phase).toBe('rest');
    expect(s.stepIndex).toBe(1);
    expect(s.restEndsAt).toBe(T0 + 5000 + 90_000);
  });

  test('skipping the rest goes back to work on the pending set', () => {
    let s = completeSet(startRun(workout.id, T0), steps, { reps: 9, seconds: null, weight: null }, T0, 90);
    s = skipRest(s);
    expect(s.phase).toBe('work');
    expect(s.stepIndex).toBe(1);
    expect(s.restEndsAt).toBeNull();
  });

  test('extending the rest pushes its end back', () => {
    let s = completeSet(startRun(workout.id, T0), steps, { reps: 9, seconds: null, weight: null }, T0, 90);
    s = extendRest(s, 30);
    expect(s.restEndsAt).toBe(T0 + 120_000);
    expect(extendRest(skipRest(s), 30).restEndsAt).toBeNull();
  });

  test('finishing the last set ends the session without a rest', () => {
    let s = startRun(workout.id, T0);
    for (let i = 0; i < steps.length; i++) {
      s = completeSet(s, steps, { reps: 5, seconds: null, weight: null }, T0 + i, 60);
      if (s.phase === 'rest') s = skipRest(s);
    }
    expect(s.phase).toBe('done');
    expect(s.log).toHaveLength(5);
    expect(s.restEndsAt).toBeNull();
  });

  test('skipping an exercise jumps straight to the first set of the next one', () => {
    let s = completeSet(startRun(workout.id, T0), steps, { reps: 9, seconds: null, weight: null }, T0, 90);
    s = skipRest(s); // set 2 of the dips
    s = skipExercise(s, steps);
    expect(s.stepIndex).toBe(2);
    expect(s.phase).toBe('work');
    expect(s.log).toHaveLength(1);
  });

  test('skipping the last exercise ends the session', () => {
    let s = startRun(workout.id, T0);
    s = { ...s, stepIndex: 4 };
    expect(skipExercise(s, steps).phase).toBe('done');
  });
});

describe('starting value of a set', () => {
  const last = (...reps: number[]) => ({ date: '2026-11-30', sets: reps.map((r) => ({ reps: r, seconds: null, weight: null })) });
  const range = { targetMin: 8, targetMax: 12 };

  test('with a range, start from the reps of last time, set by set', () => {
    expect(startValue({ setIndex: 0, ...range }, 'reps', last(9, 8, 8))).toBe(9);
    expect(startValue({ setIndex: 2, ...range }, 'reps', last(12, 11, 8))).toBe(8);
  });

  test('a set added since last time starts from the last set done', () => {
    expect(startValue({ setIndex: 3, ...range }, 'reps', last(10, 9, 8))).toBe(8);
  });

  test('without history, start from the top of the range, otherwise from 8', () => {
    expect(startValue({ setIndex: 0, ...range }, 'reps', undefined)).toBe(12);
    expect(startValue({ setIndex: 0, targetMin: 8, targetMax: null }, 'reps', undefined)).toBe(8);
    expect(startValue({ setIndex: 0, targetMin: null, targetMax: null }, 'reps', undefined)).toBe(8);
    expect(startValue({ setIndex: 0, ...range }, 'reps', { date: '2026-11-30', sets: [] })).toBe(12);
  });

  test('to the max, also start from last time', () => {
    expect(startValue({ setIndex: 1, targetMin: null, targetMax: null }, 'reps', last(12, 9, 7))).toBe(9);
  });

  test('timed, the timer aims at the target, or at the last hold if it is longer', () => {
    const held = (...secs: number[]) => ({ date: '2026-12-01', sets: secs.map((x) => ({ reps: null, seconds: x, weight: null })) });
    const plank = { targetMin: 30, targetMax: 45 };
    expect(startValue({ setIndex: 0, ...plank }, 'time', held(35, 30, 30))).toBe(45);
    expect(startValue({ setIndex: 0, ...plank }, 'time', held(60, 50, 45))).toBe(60);
    expect(startValue({ setIndex: 0, targetMin: null, targetMax: null }, 'time', held(40))).toBe(40);
    expect(startValue({ setIndex: 0, targetMin: null, targetMax: null }, 'time', undefined)).toBe(30);
  });
});

describe('prepFor', () => {
  const incline = exercises[1];
  const set = (reps: number, weight: number | null) => ({ reps, seconds: null, weight });

  test('nothing between two sets of the same exercise', () => {
    expect(prepFor(steps, 3, incline, { sets: [set(12, 12), set(12, 12)] })).toBeNull();
  });

  test('new exercise: the weight and the sets of last time', () => {
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12), set(10, 12)] })).toEqual({ weight: 12, added: false, lastLine: '12 · 10 @ 12 kg', advice: null, note: '', springs: null, implement: 'none' });
  });

  test('top of the range on every set: time to go heavier', () => {
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12), set(13, 12)] })).toMatchObject({ weight: 12, advice: { kind: 'raise', restartAt: 8 } });
  });

  test('no advice to go heavier if a set is missing', () => {
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12)] })!.advice).toBeNull();
  });

  test('different weights from one set to the next: detailed, and the heaviest is prepared', () => {
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12), set(9, 13.5)] })).toMatchObject({ weight: 13.5, lastLine: '12 @ 12 kg · 9 @ 13,5 kg' });
  });

  test('never done: the weight of the program, without a last time', () => {
    expect(prepFor(steps, 2, incline, undefined)).toEqual({ weight: 12, added: false, lastLine: null, advice: null, note: '', springs: null, implement: 'none' });
  });

  test('bodyweight: only the reps, never any advice to go heavier', () => {
    expect(prepFor(steps, 0, exercises[0], { sets: [set(15, null), set(12, null)] })).toEqual({ weight: null, added: true, lastLine: '15 · 12', advice: null, note: '', springs: null, implement: 'none' });
    expect(prepFor(steps, 0, exercises[0], undefined)).toBeNull();
  });

  test('timed exercise: in seconds', () => {
    expect(prepFor(steps, 4, exercises[2], { sets: [{ reps: null, seconds: 60, weight: null }] })).toMatchObject({ lastLine: '60 s', advice: { kind: 'longer', seconds: 65 } });
  });
});

describe('what has been earned so far', () => {
  const done = { reps: 5, seconds: null, weight: null };

  test('XP counts like the server: nothing before the first set, then 50 + 10 per set', () => {
    expect([0, 1, 2, 12].map(earnedXp)).toEqual([0, 60, 70, 170]);
  });

  test('one mark per set: done, in progress, to do', () => {
    let s = startRun(workout.id, T0, true);
    expect(setMarks(steps, s)).toEqual(['todo', 'todo', 'todo', 'todo', 'todo']);
    s = endWarmup(s);
    expect(setMarks(steps, s)).toEqual(['current', 'todo', 'todo', 'todo', 'todo']);
    s = completeSet(s, steps, done, T0, 90);
    expect(setMarks(steps, s)).toEqual(['done', 'current', 'todo', 'todo', 'todo']);
  });

  test('the sets of a skipped exercise are never marked as done', () => {
    let s = completeSet(startRun(workout.id, T0), steps, done, T0, 90);
    s = skipExercise(skipRest(s), steps); // drops the second set of dips
    s = completeSet(s, steps, done, T0, 90);
    expect(setMarks(steps, s)).toEqual(['done', 'skipped', 'done', 'current', 'todo']);
    s = skipExercise(skipRest(s), steps);
    s = skipExercise(s, steps); // the plank too: the session ends
    expect(s.phase).toBe('done');
    expect(setMarks(steps, s)).toEqual(['done', 'skipped', 'done', 'skipped', 'skipped']);
  });
});

describe('replacing an exercise for the session', () => {
  const run = (over: Partial<ReturnType<typeof startRun>> = {}) => ({ ...startRun(7, T0), ...over });
  const stepsOf = (state: ReturnType<typeof startRun>) => buildSteps(workout, exercises, state.swaps);

  test('the remaining sets go to the other exercise; the program is untouched', () => {
    const before = JSON.stringify(workout);
    const state = swapExercise(run({ stepIndex: 2 }), workout, steps, 1);
    const swapped = stepsOf(state);
    expect(swapped.map((s) => s.exerciseId)).toEqual([1, 1, 1, 1, 3]);
    expect(swapped[2]).toMatchObject({ itemIndex: 1, setIndex: 0, setCount: 2, plannedExerciseId: 2, targetMin: 8, targetMax: 12, weight: null });
    expect(swapped[0].plannedExerciseId).toBeUndefined();
    expect(JSON.stringify(workout)).toBe(before);
    expect(buildSteps(workout, exercises)).toEqual(steps);
  });

  test('sets already done keep their exercise, and the marks still count them', () => {
    let state = completeSet(run({ stepIndex: 2 }), steps, { reps: 10, seconds: null, weight: 12 }, T0, 90);
    state = swapExercise(state, workout, stepsOf(state), 1);
    const swapped = stepsOf(state);
    expect(swapped.map((s) => s.exerciseId)).toEqual([1, 1, 2, 1, 3]);
    expect(state.phase).toBe('rest');
    expect(setMarks(swapped, state)[2]).toBe('done');
    state = completeSet(skipRest(state), swapped, { reps: 9, seconds: null, weight: null }, T0, 90);
    expect(state.log.map((l) => [l.exerciseId, l.setIndex])).toEqual([[2, 0], [1, 1]]);
  });

  test('another way of counting drops the range of the program', () => {
    const state = swapExercise(run({ stepIndex: 2 }), workout, steps, 3);
    expect(stepsOf(state)[2]).toMatchObject({ exerciseId: 3, mode: 'time', targetMin: null, targetMax: null });
  });

  test('picking the exercise of the program again undoes the replacement', () => {
    let state = swapExercise(run({ stepIndex: 2 }), workout, steps, 1);
    state = swapExercise(state, workout, stepsOf(state), 2);
    expect(state.swaps).toEqual([]);
    expect(stepsOf(state)).toEqual(steps);
  });

  test('coming back mid-exercise only changes the sets still to do', () => {
    let state = swapExercise(run({ stepIndex: 2 }), workout, steps, 1);
    state = { ...state, stepIndex: 3 };
    state = swapExercise(state, workout, stepsOf(state), 2);
    expect(stepsOf(state).map((s) => s.exerciseId)).toEqual([1, 1, 1, 2, 3]);
  });

  test('nothing happens once the session is over, or for the exercise already on screen', () => {
    const done = run({ phase: 'done' });
    expect(swapExercise(done, workout, steps, 3)).toBe(done);
    const same = run();
    expect(swapExercise(same, workout, steps, 1)).toBe(same);
  });

  test('a replacement deleted since falls back to the exercise of the program', () => {
    expect(buildSteps(workout, exercises, [{ itemIndex: 0, fromSet: 0, exerciseId: 99 }])).toEqual(steps);
  });
});

describe('added load on a bodyweight exercise', () => {
  const set = (reps: number, weight: number | null = null) => ({ reps, seconds: null, weight });

  test('the load of last time is the one to set up, and shows in the line', () => {
    expect(prepFor(steps, 0, exercises[0], { sets: [set(8, 5), set(6, 5)] })).toMatchObject({ weight: 5, added: true, lastLine: '8 · 6 @ 5 kg' });
    expect(prepFor(steps, 0, exercises[0], { sets: [set(8, 5), set(9)] })).toMatchObject({ weight: 5, lastLine: '8 @ 5 kg · 9' });
  });
});

describe('adviceFor', () => {
  const set = (reps: number, weight: number | null = null) => ({ reps, seconds: null, weight });
  const held = (seconds: number) => ({ reps: null, seconds, weight: null });
  const body = (slug: string | null) => ({ mode: 'reps' as const, weighted: false, slug, discipline: 'strength' as const });
  const free = { setCount: 4, targetMin: null, targetMax: null };
  const range = (setCount: number, targetMin: number, targetMax: number) => ({ setCount, targetMin, targetMax });

  test('nothing without a full last session', () => {
    expect(adviceFor(body('dip'), free, undefined)).toBeNull();
    expect(adviceFor(body('dip'), free, { sets: [set(15), set(11)] })).toBeNull();
  });

  test('to the max at bodyweight: load from 12 repetitions on the best set, on an exercise that takes it', () => {
    expect(adviceFor(body('dip'), free, { sets: [set(15), set(11), set(9), set(7)] })).toEqual({ kind: 'load', from: 0, best: 15 });
    expect(adviceFor(body('dip'), free, { sets: [set(11), set(10), set(8), set(7)] })).toBeNull();
    expect(adviceFor(body('burpee'), free, { sets: [set(20), set(20), set(20), set(20)] })).toBeNull();
    expect(adviceFor(body(null), free, { sets: [set(20), set(20), set(20), set(20)] })).toBeNull();
  });

  test('with a range at bodyweight: load when the range is reached with enough repetitions, otherwise one more repetition', () => {
    expect(adviceFor(body('calf-raise'), range(2, 12, 20), { sets: [set(20), set(20)] })).toEqual({ kind: 'load', from: 0, best: 20 });
    expect(adviceFor(body('calf-raise'), range(2, 12, 20), { sets: [set(20), set(18)] })).toBeNull();
    expect(adviceFor(body('pullup'), range(3, 3, 5), { sets: [set(5), set(5), set(5)] })).toEqual({ kind: 'beyond' });
    expect(adviceFor(body('ab-wheel'), range(3, 6, 10), { sets: [set(12), set(12), set(12)] })).toEqual({ kind: 'beyond' });
    expect(adviceFor(body('pullup'), range(3, 3, 5), { sets: [set(5), set(5), set(4)] })).toBeNull();
  });

  test('already loaded: the load goes up when the goal is reached, whatever the exercise', () => {
    expect(adviceFor(body('dip'), range(2, 6, 10), { sets: [set(10, 5), set(10, 5)] })).toEqual({ kind: 'load', from: 5, best: 10 });
    expect(adviceFor(body(null), free, { sets: [set(12, 5), set(9, 5), set(8, 5), set(7, 5)] })).toEqual({ kind: 'load', from: 5, best: 12 });
    expect(adviceFor(body('dip'), free, { sets: [set(10, 5), set(8, 5), set(7, 5), set(6, 5)] })).toBeNull();
  });

  test('with a load: heavier once every set is at the top of the range', () => {
    const press = { mode: 'reps' as const, weighted: true, slug: 'incline-press', discipline: 'strength' as const };
    expect(adviceFor(press, range(3, 8, 12), { sets: [set(12, 27), set(12, 27), set(12, 27)] })).toEqual({ kind: 'raise', restartAt: 8 });
    expect(adviceFor(press, range(3, 8, 12), { sets: [set(12, 27), set(12, 27), set(9, 27)] })).toBeNull();
    expect(adviceFor(press, free, { sets: [set(30, 5), set(30, 5), set(30, 5), set(30, 5)] })).toBeNull();
  });

  test('timed: one step over the shortest hold once the range is held everywhere', () => {
    const plank = { mode: 'time' as const, weighted: false, slug: 'long-plank', discipline: 'strength' as const };
    expect(adviceFor(plank, range(3, 30, 45), { sets: [held(45), held(45), held(45)] })).toEqual({ kind: 'longer', seconds: 50 });
    expect(adviceFor(plank, range(3, 30, 45), { sets: [held(50), held(50), held(47)] })).toEqual({ kind: 'longer', seconds: 50 });
    expect(adviceFor(plank, range(3, 30, 45), { sets: [held(45), held(45), held(40)] })).toBeNull();
  });

  test('no advice on a Pilates or a cardio exercise', () => {
    const footwork = { mode: 'reps' as const, weighted: false, slug: 'reformer-footwork-heels', discipline: 'pilates' as const };
    const hundred = { mode: 'time' as const, weighted: false, slug: 'reformer-hundred', discipline: 'pilates' as const };
    const bike = { mode: 'time' as const, weighted: false, slug: 'exercise-bike', discipline: 'cardio' as const };
    const reps = { sets: [set(10), set(10)] };
    const holds = { sets: [held(60), held(60)] };
    const ride = { sets: [held(1200)] };
    expect(adviceFor(footwork, range(2, 6, 10), reps)).toBeNull();
    expect(adviceFor(hundred, range(2, 60, 60), holds)).toBeNull();
    expect(adviceFor(bike, range(1, 1200, 1200), ride)).toBeNull();
    // the same sets on strength still earn their step
    expect(adviceFor({ ...footwork, slug: 'pullup', discipline: 'strength' }, range(2, 6, 10), reps)).toEqual({ kind: 'beyond' });
    expect(adviceFor({ ...hundred, slug: 'long-plank', discipline: 'strength' }, range(2, 60, 60), holds)).toEqual({ kind: 'longer', seconds: 65 });
  });

  test("the bike's timer is not raised after a full ride", () => {
    const ride = { sets: [held(1200)] };
    const step = { setIndex: 0, setCount: 1, targetMin: 1200, targetMax: 1200 };
    expect(startValue(step, 'time', ride)).toBe(1205);
    expect(startValue(step, 'time', ride, false)).toBe(1200);
  });

  test('off strength the timer is the target of the item, never last time\'s longer hold', () => {
    const step = { setIndex: 0, setCount: 1, targetMin: 60, targetMax: 60 };
    expect(startValue(step, 'time', { sets: [held(70)] }, false)).toBe(60);
    expect(startValue({ ...step, targetMin: null, targetMax: null }, 'time', { sets: [held(70)] }, false)).toBe(70);
    expect(startValue({ ...step, targetMin: null, targetMax: null }, 'time', undefined, false)).toBe(30);
  });

  test('the bike counts whole minutes: what the stepper shows is what is saved', () => {
    expect(rideSeconds(1205)).toBe(1200);
    expect(rideSeconds(1230)).toBe(1260);
    expect(rideSeconds(20)).toBe(60);
  });

  test('the timer starts from that longer hold, on every set', () => {
    const last = { sets: [held(45), held(45), held(45)] };
    expect(startValue({ setIndex: 0, setCount: 3, targetMin: 30, targetMax: 45 }, 'time', last)).toBe(50);
    expect(startValue({ setIndex: 2, setCount: 3, targetMin: 30, targetMax: 45 }, 'time', last)).toBe(50);
    expect(startValue({ setIndex: 0, setCount: 3, targetMin: 30, targetMax: 45 }, 'time', { sets: [held(45), held(40), held(40)] })).toBe(45);
  });
});

describe('rest, note and implement of each exercise', () => {
  const bench: Exercise = { ...exercises[1], id: 4, name: 'Développé couché', equipment: ['barbell', 'bench'] };
  const curl: Exercise = { ...exercises[1], id: 5, name: 'Curl', equipment: ['dumbbells'] };
  const all = [...exercises, bench, curl];
  const w: Workout = {
    ...workout,
    warmup: '',
    items: [
      { id: 20, exerciseId: 4, position: 0, sets: 2, targetMin: 5, targetMax: 8, weight: 60, restSeconds: 180, note: 'pieds au sol' },
      { id: 21, exerciseId: 5, position: 1, sets: 1, targetMin: 8, targetMax: 12, weight: 12, implement: 'ez-bar' },
      { id: 22, exerciseId: 1, position: 2, sets: 1, targetMin: null, targetMax: null, weight: null, restSeconds: 45, note: 'avec un sac lesté' },
    ],
  };
  const own = buildSteps(w, all);
  const done = { reps: 8, seconds: null, weight: 60 };

  test('each step carries the rest, the note and the implement of its exercise', () => {
    expect(own.map((s) => [s.restSeconds, s.note, s.implement])).toEqual([
      [180, 'pieds au sol', 'barbell'],
      [180, 'pieds au sol', 'barbell'],
      [null, '', 'ez-bar'],
      [45, 'avec un sac lesté', 'none'],
    ]);
    // a workout saved before these settings: the general rest, no note, the automatic implement
    expect(steps.every((s) => s.restSeconds === null && s.note === '' && s.implement === 'none')).toBe(true);
  });

  test('the rest after a set is the one of the exercise just done, also before the next exercise', () => {
    let s = completeSet(startRun(w.id, T0), own, done, T0, 90);
    expect(s.restEndsAt).toBe(T0 + 180_000);
    // last set of the bench: its own rest again, not the one of the curl coming up
    s = completeSet(skipRest(s), own, done, T0, 90);
    expect([s.stepIndex, s.restEndsAt]).toEqual([2, T0 + 180_000]);
    // the curl has none: the general rest
    s = completeSet(skipRest(s), own, done, T0, 90);
    expect([s.stepIndex, s.restEndsAt]).toEqual([3, T0 + 90_000]);
    expect(completeSet(skipRest(s), own, done, T0, 90).phase).toBe('done');
  });

  test('a replaced exercise keeps the rest planned there; the note and the chosen implement do not follow', () => {
    const state = swapExercise(startRun(w.id, T0), w, own, 5);
    const swapped = buildSteps(w, all, state.swaps);
    expect(swapped[0]).toMatchObject({ exerciseId: 5, plannedExerciseId: 4, restSeconds: 180, note: '', implement: 'dumbbells' });
    expect(completeSet(state, swapped, done, T0, 90).restEndsAt).toBe(T0 + 180_000);
  });

  test('the preparation card carries the note and what the weight is loaded on', () => {
    expect(prepFor(own, 0, bench, undefined)).toEqual({ weight: 60, added: false, lastLine: null, advice: null, note: 'pieds au sol', springs: null, implement: 'barbell' });
    expect(prepFor(own, 2, curl, undefined)).toMatchObject({ weight: 12, note: '', implement: 'ez-bar' });
    // a note alone is worth a card; an added load is never made of discs
    expect(prepFor(own, 3, exercises[0], undefined)).toEqual({ weight: null, added: true, lastLine: null, advice: null, note: 'avec un sac lesté', springs: null, implement: 'none' });
    expect(prepFor(own, 3, exercises[0], { sets: [{ reps: 8, seconds: null, weight: 5 }] })).toMatchObject({ weight: 5, added: true, implement: 'none' });
  });
});

describe('supersets', () => {
  // curl (3 sets, rest 120) linked with the triceps extension (3 sets), then the plank alone
  const paired = (setsA = 3, setsB = 3): Workout => ({
    ...workout,
    items: [
      { id: 10, exerciseId: 1, position: 0, sets: setsA, targetMin: 8, targetMax: 12, weight: null, restSeconds: 120, note: 'coudes fixes', superset: true },
      { id: 11, exerciseId: 2, position: 1, sets: setsB, targetMin: 8, targetMax: 12, weight: 12 },
      { id: 12, exerciseId: 3, position: 2, sets: 1, targetMin: 45, targetMax: 60, weight: null },
    ],
  });
  const order = (w: Workout) => buildSteps(w, exercises).map((s) => `${s.exerciseId}.${s.setIndex}${s.chain ? '>' : ''}`).join(' ');

  test('the two exercises alternate, and only the first of each round chains into the next step', () => {
    expect(order(paired())).toBe('1.0> 2.0 1.1> 2.1 1.2> 2.2 3.0');
    const s = buildSteps(paired(), exercises);
    expect(s.slice(0, 6).map((x) => x.group)).toEqual([0, 0, 0, 0, 0, 0]);
    expect([s[0].partner, s[1].partner, s[6].partner, s[6].group]).toEqual([1, 0, undefined, 2]);
    // a workout without superset is unfolded as before
    expect(order(workout)).toBe('1.0 1.1 2.0 2.1 3.0');
    expect(steps.map((x) => x.group)).toEqual([0, 0, 1, 1, 2]);
  });

  test('the sets one exercise has in excess come last, each with its rest', () => {
    expect(order(paired(3, 1))).toBe('1.0> 2.0 1.1 1.2 3.0');
    expect(order(paired(1, 3))).toBe('1.0> 2.0 2.1 2.2 3.0');
  });

  test('a link on the last exercise, or towards an exercise deleted since, is no superset', () => {
    const last = { ...workout, items: workout.items.map((it, i) => ({ ...it, superset: i === 2 })) };
    expect(order(last)).toBe('1.0 1.1 2.0 2.1 3.0');
    const gone = paired();
    gone.items[1] = { ...gone.items[1], exerciseId: 99 };
    // the curl is then paired with what really follows it
    expect(order(gone)).toBe('1.0> 3.0 1.1 1.2');
    gone.items[0] = { ...gone.items[0], exerciseId: 98 };
    expect(order(gone)).toBe('3.0');
  });

  test('no rest between the two exercises: the timer only starts after the pair, with the rest of the pair', () => {
    const s = buildSteps(paired(), exercises);
    let state = startRun(7, T0);
    state = completeSet(state, s, { reps: 10, seconds: null, weight: null }, T0 + 30_000, 90);
    expect(state).toMatchObject({ stepIndex: 1, phase: 'work', restEndsAt: null });
    // the extension has no rest of its own: the pair rests the 120 s of the curl, not the general 90 s
    state = completeSet(state, s, { reps: 10, seconds: null, weight: 12 }, T0 + 60_000, 90);
    expect(state).toMatchObject({ stepIndex: 2, phase: 'rest', restEndsAt: T0 + 60_000 + 120_000 });
    expect(state.log.map((l) => [l.exerciseId, l.setIndex])).toEqual([[1, 0], [2, 0]]);
    expect(setMarks(s, state)).toEqual(['done', 'done', 'current', 'todo', 'todo', 'todo', 'todo']);
    // each exercise keeps its own rest when both have one
    const both = paired();
    both.items[1] = { ...both.items[1], restSeconds: 60 };
    expect(buildSteps(both, exercises).slice(0, 2).map((x) => x.restSeconds)).toEqual([120, 60]);
  });

  test('the last set of the session ends it even inside a superset', () => {
    const w = paired(1, 1);
    w.items.pop();
    const s = buildSteps(w, exercises);
    let state = completeSet(startRun(7, T0), s, { reps: 10, seconds: null, weight: null }, T0, 90);
    expect(state.phase).toBe('work');
    state = completeSet(state, s, { reps: 10, seconds: null, weight: 12 }, T0, 90);
    expect(state.phase).toBe('done');
  });

  test('skipping passes both exercises of the superset', () => {
    const s = buildSteps(paired(), exercises);
    let state = completeSet(startRun(7, T0), s, { reps: 10, seconds: null, weight: null }, T0, 90);
    state = skipExercise(state, s);
    expect(state).toMatchObject({ stepIndex: 6, phase: 'work' });
    expect(setMarks(s, state)).toEqual(['done', 'skipped', 'skipped', 'skipped', 'skipped', 'skipped', 'current']);
    const alone = paired();
    alone.items.pop();
    expect(skipExercise(startRun(7, T0), buildSteps(alone, exercises)).phase).toBe('done');
  });

  test('each exercise of the pair is prepared once, before its first set', () => {
    const s = buildSteps(paired(), exercises);
    const last = { date: '2026-12-01', sets: [{ reps: 10, seconds: null, weight: 12 }] };
    expect(prepFor(s, 0, exercises[0], undefined)?.note).toBe('coudes fixes');
    expect(prepFor(s, 1, exercises[1], last)?.weight).toBe(12);
    expect(prepFor(s, 2, exercises[0], last)).toBeNull();
    expect(prepFor(s, 3, exercises[1], last)).toBeNull();
  });

  test('replacing an exercise of a superset keeps the alternation', () => {
    const w = paired();
    const s = buildSteps(w, exercises);
    const state = swapExercise(startRun(7, T0), w, s, 3);
    const swapped = buildSteps(w, exercises, state.swaps);
    expect(swapped.map((x) => `${x.exerciseId}.${x.setIndex}${x.chain ? '>' : ''}`).join(' ')).toBe('3.0> 2.0 3.1> 2.1 3.2> 2.2 3.0');
    expect(swapped[0]).toMatchObject({ plannedExerciseId: 1, partner: 1, group: 0, restSeconds: 120 });
  });
});

describe('a rest of 0 and springs', () => {
  const set = { reps: 8, seconds: null, weight: null };
  const atZero = (rests: (number | null)[], superset = false): Workout => ({
    ...workout,
    items: rests.map((restSeconds, i) => ({ id: 20 + i, exerciseId: (i % 3) + 1, position: i, sets: 2, targetMin: 6, targetMax: 10, weight: null, restSeconds, superset: superset && i === 0 })),
  });

  test('a step whose rest is 0 goes straight to the next one', () => {
    const s = buildSteps(atZero([0, 0]), exercises);
    const state = completeSet(startRun(7, T0), s, set, T0 + 5000, 90);
    expect(state.phase).toBe('work');
    expect(state.stepIndex).toBe(1);
    expect(state.restEndsAt).toBeNull();
    expect(state.log).toEqual([{ exerciseId: 1, setIndex: 0, ...set, doneAt: T0 + 5000 }]);
  });

  test('rest 0 on the last set ends the session', () => {
    const s = buildSteps(atZero([0]), exercises);
    let state = completeSet(startRun(7, T0), s, set, T0 + 1000, 90);
    state = completeSet(state, s, set, T0 + 2000, 90);
    expect(state).toMatchObject({ phase: 'done', restEndsAt: null });
    expect(state.log.map((l) => l.doneAt)).toEqual([T0 + 1000, T0 + 2000]);
  });

  test('after a superset pair with rest 0 the next round opens at once', () => {
    const s = buildSteps(atZero([0, null], true), exercises);
    let state = completeSet(startRun(7, T0), s, set, T0 + 1000, 90);
    expect(state).toMatchObject({ stepIndex: 1, phase: 'work', restEndsAt: null });
    // the second exercise has no rest of its own: the pair's 0 applies
    state = completeSet(state, s, set, T0 + 2000, 90);
    expect(state).toMatchObject({ stepIndex: 2, phase: 'work', restEndsAt: null });
    expect(setMarks(s, state).slice(0, 3)).toEqual(['done', 'done', 'current']);
  });

  test('a general rest is still a rest', () => {
    const s = buildSteps(atZero([null]), exercises);
    const state = completeSet(startRun(7, T0), s, set, T0, 90);
    expect(state).toMatchObject({ phase: 'rest', restEndsAt: T0 + 90_000 });
  });

  test('a whole workout at rest 0 never enters the rest phase', () => {
    const s = buildSteps(atZero([0, 0, 0]), exercises);
    let state = startRun(7, T0);
    const phases: string[] = [];
    for (let i = 0; i < s.length; i++) {
      state = completeSet(state, s, set, T0 + i * 1000, 90);
      phases.push(state.phase);
    }
    expect(phases).not.toContain('rest');
    expect(state.phase).toBe('done');
    expect(state.log).toHaveLength(6);
    expect(state.log.every((l) => typeof l.doneAt === 'number')).toBe(true);
    expect(setMarks(s, state).every((m) => m === 'done')).toBe(true);
  });

  test('a step carries the springs of its item, none on a replacement', () => {
    const w = atZero([0]);
    w.items[0] = { ...w.items[0], springs: 2 };
    const s = buildSteps(w, exercises);
    expect(s.map((x) => x.springs)).toEqual([2, 2]);
    const state = swapExercise(startRun(7, T0), w, s, 3);
    expect(buildSteps(w, exercises, state.swaps)[0].springs).toBeNull();
    expect(buildSteps(atZero([0]), exercises)[0].springs).toBeNull();
  });

  test('startSprings', () => {
    const done = (springs: number | null) => ({ reps: 8, seconds: null, weight: null, springs });
    const planned = { springs: 1 };
    const none = { springs: null };
    const entry = { defaultSprings: 3 };
    const noDefault = { defaultSprings: null };
    expect(startSprings(planned, entry, [done(1), done(4)], { sets: [done(2)] })).toBe(4);
    expect(startSprings(planned, entry, [], { sets: [done(2)] })).toBe(2);
    expect(startSprings(planned, entry, [], undefined)).toBe(1);
    expect(startSprings(none, entry, [], { sets: [{ reps: 8, seconds: null, weight: null }] })).toBe(3);
    expect(startSprings(none, noDefault, [], undefined)).toBe(0);
    expect(startSprings(none, noDefault, [done(9)], undefined)).toBe(5);
  });
});

describe('Pilates and the bike on the run screen', () => {
  const footwork: Exercise = { ...exercises[0], id: 4, name: 'Footwork', slug: 'reformer-footwork-heels', discipline: 'pilates', load: 'springs', defaultSprings: 3, equipment: ['reformer'] };
  const hundred: Exercise = { ...footwork, id: 5, name: 'Hundred', mode: 'time', defaultSprings: 2 };
  const bike: Exercise = { ...exercises[2], id: 6, name: 'Vélo', slug: 'exercise-bike', discipline: 'cardio', load: 'none', equipment: ['exercise-bike'] };
  const pullup: Exercise = { ...exercises[0], id: 8, name: 'Tractions', slug: 'pullup' };
  const all = [...exercises, footwork, hundred, bike, pullup];
  const w: Workout = {
    ...workout,
    warmup: '',
    items: [
      { id: 30, exerciseId: 4, position: 0, sets: 3, targetMin: 6, targetMax: 10, weight: null, springs: 2, restSeconds: 0 },
      { id: 31, exerciseId: 5, position: 1, sets: 1, targetMin: 60, targetMax: 60, weight: null, springs: null, restSeconds: 30 },
      { id: 32, exerciseId: 6, position: 2, sets: 1, targetMin: 1200, targetMax: 1200, weight: null },
    ],
  };
  const s = buildSteps(w, all);
  const springSet = (reps: number, springs: number | null) => ({ reps, seconds: null, weight: null, springs });

  test('no added load on a Pilates or cardio exercise', () => {
    expect(canLoad(footwork)).toBe(false);
    expect(canLoad({ ...footwork, load: 'none' })).toBe(false);
    expect(canLoad(bike)).toBe(false);
    expect(canLoad({ ...bike, mode: 'reps' })).toBe(false);
    expect(canLoad(pullup)).toBe(true);
    expect(canLoad(exercises[1])).toBe(false);
    expect(canLoad(exercises[2])).toBe(false);
  });

  test('prepFor on a springs exercise prepares springs, never a weight', () => {
    // never done: the planned springs
    expect(prepFor(s, 0, footwork, undefined)).toEqual({ weight: null, added: false, springs: 2, lastLine: null, advice: null, note: '', implement: 'none' });
    // last time: the springs really used, and the line in springs, even with a weight sent by an older client
    expect(prepFor(s, 0, footwork, { sets: [{ ...springSet(8, 3), weight: 20 }, springSet(8, 3)] })).toMatchObject({ weight: null, added: false, springs: 3, lastLine: '8 · 8 reps · 3 ressorts', implement: 'none' });
    // nothing planned: the entry's default
    expect(prepFor(s, 3, hundred, undefined)).toMatchObject({ weight: null, springs: 2, lastLine: null });
    expect(prepFor(s, 3, hundred, { sets: [{ reps: null, seconds: 60, weight: null, springs: 1 }] })).toMatchObject({ springs: 1, lastLine: '60 s · 1 ressort' });
  });

  test('prepFor on the bike: the last time in minutes, no load', () => {
    expect(prepFor(s, 4, bike, { sets: [{ reps: null, seconds: 1200, weight: null }] })).toMatchObject({ weight: null, springs: null, lastLine: '20 min' });
    expect(prepFor(s, 4, bike, undefined)).toBeNull();
  });

  test('prepFor on a strength exercise is unchanged', () => {
    expect(prepFor(steps, 2, exercises[1], { sets: [{ reps: 12, seconds: null, weight: 12 }, { reps: 10, seconds: null, weight: 12 }] })).toEqual({ weight: 12, added: false, springs: null, lastLine: '12 · 10 @ 12 kg', advice: null, note: '', implement: 'none' });
  });

  test('the set saved carries only the load of the exercise really done', () => {
    expect(setResult(footwork, 8, { weight: 20, springs: 3 })).toEqual({ reps: 8, seconds: null, weight: null, springs: 3 });
    expect(setResult(hundred, 60, { weight: null, springs: 2 })).toEqual({ reps: null, seconds: 60, weight: null, springs: 2 });
    expect(setResult(exercises[1], 10, { weight: 20, springs: 3 })).toEqual({ reps: 10, seconds: null, weight: 20, springs: null });
    // the bike, 20 minutes: in seconds
    expect(setResult(bike, 1200, { weight: null, springs: 4 })).toEqual({ reps: null, seconds: 1200, weight: null, springs: null });
  });

  test('replacing a springs exercise by a kilogram one mid-run', () => {
    // first set on the reformer with 4 springs
    let state = completeSet(startRun(w.id, T0), s, setResult(footwork, 8, { weight: null, springs: 4 }), T0, 90);
    expect(state).toMatchObject({ stepIndex: 1, phase: 'work' });
    // the reformer is taken: the incline press for the sets still to do
    state = swapExercise(state, w, buildSteps(w, all, state.swaps), 2);
    let cur = buildSteps(w, all, state.swaps);
    expect(cur[1]).toMatchObject({ exerciseId: 2, plannedExerciseId: 4, springs: null, weight: null, mode: 'reps' });
    state = completeSet(state, cur, setResult(exercises[1], 10, { weight: 20, springs: 4 }), T0 + 1000, 90);
    // and back to the reformer for the last set
    state = swapExercise(state, w, cur, 4);
    cur = buildSteps(w, all, state.swaps);
    expect(cur[2]).toMatchObject({ exerciseId: 4, springs: 2 });
    expect(cur[2].plannedExerciseId).toBeUndefined();
    const previousInRun = state.log.filter((l) => l.exerciseId === 4);
    expect(startSprings(cur[2], footwork, previousInRun, { sets: [springSet(8, 1)] })).toBe(4);
    state = completeSet(state, cur, setResult(footwork, 8, { weight: null, springs: 4 }), T0 + 2000, 90);
    expect(state.log.map((l) => [l.exerciseId, l.weight, l.springs])).toEqual([[4, null, 4], [2, 20, null], [4, null, 4]]);
  });

  test('off strength, repetitions are never run to failure', () => {
    const maxed: Workout = { ...w, items: [{ ...w.items[0], targetMin: null, targetMax: null }] };
    expect(buildSteps(maxed, all)[0]).toMatchObject({ targetMin: 6, targetMax: 10 });
    // a strength item "to the max" replaced by a springs exercise counting the same thing
    const dips: Workout = { ...w, items: [{ id: 40, exerciseId: 1, position: 0, sets: 2, targetMin: null, targetMax: null, weight: null }] };
    const ds = buildSteps(dips, all);
    expect(ds[0]).toMatchObject({ targetMin: null, targetMax: null });
    const state = swapExercise(startRun(w.id, T0), dips, ds, 4);
    expect(buildSteps(dips, all, state.swaps)[0]).toMatchObject({ exerciseId: 4, targetMin: 6, targetMax: 10 });
  });
});

// Home's « environ N min »: pinned on these strength fixtures before the Pilates and bike rules, it must not move
describe('estimate of a strength workout', () => {
  test('stays where it was', () => {
    expect(estimateMinutes(workout.items, exercises, 90)).toBe(11);
    expect(estimateMinutes(workout.items, exercises, 60)).toBe(9);
    const withRests: Workout = { ...workout, items: [
      { id: 20, exerciseId: 2, position: 0, sets: 2, targetMin: 5, targetMax: 8, weight: 60, restSeconds: 180, note: 'pieds au sol' },
      { id: 21, exerciseId: 2, position: 1, sets: 1, targetMin: 8, targetMax: 12, weight: 12, implement: 'ez-bar' },
      { id: 22, exerciseId: 1, position: 2, sets: 1, targetMin: null, targetMax: null, weight: null, restSeconds: 45, note: 'avec un sac lesté' },
      { id: 23, exerciseId: 3, position: 3, sets: 3, targetMin: 90, targetMax: 90, weight: null, superset: false },
    ] };
    expect(estimateMinutes(withRests.items, exercises, 90)).toBe(16);
  });
});

describe('estimate of a Pilates or bike workout', () => {
  const reformer: Exercise = { ...exercises[0], id: 40, name: 'Footwork talons', discipline: 'pilates', load: 'springs', defaultSprings: 3 };
  const hundred: Exercise = { ...exercises[2], id: 41, name: 'Le hundred', discipline: 'pilates', load: 'springs', defaultSprings: 2 };
  const bike: Exercise = { ...exercises[2], id: 42, name: 'Vélo d’appartement', discipline: 'cardio', load: 'none' };
  const all = [...exercises, reformer, hundred, bike];
  test('a 20 min ride counts 20 min, plus one rest', () => {
    const items = [{ id: 1, exerciseId: 42, position: 0, sets: 1, targetMin: 1200, targetMax: 1200, weight: null }];
    expect(estimateMinutes(items, all, 90)).toBe(22);
  });
  test('items set to « Enchaîner » add no rest', () => {
    const items = [
      { id: 1, exerciseId: 40, position: 0, sets: 4, targetMin: 6, targetMax: 10, weight: null, springs: 3, restSeconds: 0 },
      { id: 2, exerciseId: 41, position: 1, sets: 1, targetMin: 60, targetMax: 60, weight: null, springs: 2, restSeconds: 0 },
    ];
    // 4 × 45 s + the hundred held 60 s, no rest at all
    expect(estimateMinutes(items, all, 90)).toBe(4);
  });
  test('a strength item set to « Enchaîner » adds no rest either', () => {
    const items = [{ id: 1, exerciseId: 1, position: 0, sets: 4, targetMin: null, targetMax: null, weight: null, restSeconds: 0 }];
    expect(estimateMinutes(items, all, 90)).toBe(3);
  });
});

describe('the summary off strength', () => {
  const hundred: Exercise = { ...exercises[2], id: 20, name: 'Le hundred', slug: 'reformer-hundred', discipline: 'pilates', load: 'springs', defaultSprings: 2 };
  const plank: Exercise = { ...exercises[2], id: 21, name: 'Gainage' };
  const w: Workout = { ...workout, items: [
    { id: 30, exerciseId: 20, position: 0, sets: 1, targetMin: 60, targetMax: 60, weight: null },
    { id: 31, exerciseId: 21, position: 1, sets: 1, targetMin: 60, targetMax: 60, weight: null },
  ] };
  const held = (exerciseId: number) => ({ exerciseId, setIndex: 0, reps: null, seconds: 60, weight: null, springs: null, doneAt: T0 });

  test('no « vise 65 s » on the hundred; the plank held the same way still gets it', () => {
    const run = { ...startRun(w.id, T0), log: [held(20), held(21)] };
    expect(progressionHints(w, [hundred, plank], run)).toEqual(['Gainage : objectif tenu sur toutes les séries, vise 65 s la prochaine fois.']);
  });
});
