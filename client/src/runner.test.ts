import { describe, expect, test } from 'vitest';
import { buildSteps, completeSet, earnedXp, endWarmup, extendRest, setMarks, skipExercise, skipRest, prepFor, startRun, startValue, swapExercise, warmupLines } from './runner';
import type { Exercise, Workout } from './types';

const exercises: Exercise[] = [
  { id: 1, name: 'Dips', muscles: '', mode: 'reps', weighted: false, unilateral: false, notes: '', media: null, anim: null, builtin: true, slug: null, group: null, equipment: [] },
  { id: 2, name: 'Développé incliné', muscles: '', mode: 'reps', weighted: true, unilateral: false, notes: '', media: null, anim: null, builtin: true, slug: null, group: null, equipment: [] },
  { id: 3, name: 'Gainage', muscles: '', mode: 'time', weighted: false, unilateral: false, notes: '', media: null, anim: null, builtin: true, slug: null, group: null, equipment: [] },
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
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12), set(10, 12)] })).toEqual({ weight: 12, lastLine: '12 · 10 @ 12 kg', raise: false });
  });

  test('top of the range on every set: time to go heavier', () => {
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12), set(13, 12)] })).toMatchObject({ weight: 12, raise: true });
  });

  test('no advice to go heavier if a set is missing', () => {
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12)] })!.raise).toBe(false);
  });

  test('different weights from one set to the next: detailed, and the heaviest is prepared', () => {
    expect(prepFor(steps, 2, incline, { sets: [set(12, 12), set(9, 13.5)] })).toMatchObject({ weight: 13.5, lastLine: '12 @ 12 kg · 9 @ 13,5 kg' });
  });

  test('never done: the weight of the program, without a last time', () => {
    expect(prepFor(steps, 2, incline, undefined)).toEqual({ weight: 12, lastLine: null, raise: false });
  });

  test('bodyweight: only the reps, never any advice to go heavier', () => {
    expect(prepFor(steps, 0, exercises[0], { sets: [set(15, null), set(12, null)] })).toEqual({ weight: null, lastLine: '15 · 12', raise: false });
    expect(prepFor(steps, 0, exercises[0], undefined)).toBeNull();
  });

  test('timed exercise: in seconds', () => {
    expect(prepFor(steps, 4, exercises[2], { sets: [{ reps: null, seconds: 60, weight: null }] })).toMatchObject({ lastLine: '60 s', raise: false });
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
