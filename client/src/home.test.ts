import { describe, expect, test } from 'vitest';
import { otherWorkouts } from './home';
import type { Workout } from './types';

const w = (id: number, name: string): Workout => ({ id, name, subtitle: '', warmup: '', items: [] });
const workouts = [w(1, 'Séance A'), w(2, 'Séance B'), w(3, 'Jambes')];

describe('otherWorkouts', () => {
  test('on a scheduled day, offers every workout except the one of the day, in order', () => {
    expect(otherWorkouts(workouts, 2).map((x) => x.name)).toEqual(['Séance A', 'Jambes']);
  });
  test('on a rest day, offers every workout', () => {
    expect(otherWorkouts(workouts, null).map((x) => x.name)).toEqual(['Séance A', 'Séance B', 'Jambes']);
  });
  test('with a single workout, scheduled today, nothing to offer', () => {
    expect(otherWorkouts([w(1, 'Séance A')], 1)).toEqual([]);
  });
});
