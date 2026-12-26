import { describe, expect, test } from 'vitest';
import { fmtMinutes, fmtSpec, fmtSprings, fmtTarget } from './format';

describe('format', () => {
  test('springs, singular up to one', () => {
    expect(fmtSprings(0)).toBe('0 ressort');
    expect(fmtSprings(1)).toBe('1 ressort');
    expect(fmtSprings(3)).toBe('3 ressorts');
  });

  test('minutes from seconds, rounded, at least one', () => {
    expect(fmtMinutes(1200)).toBe('20 min');
    expect(fmtMinutes(20)).toBe('1 min');
    expect(fmtMinutes(1230)).toBe('21 min');
  });

  test('a target in minutes', () => {
    expect(fmtTarget({ targetMin: 1200, targetMax: 1200 }, 'time', true)).toBe('20 min');
    expect(fmtTarget({ targetMin: 900, targetMax: 1200 }, 'time', true)).toBe('15–20 min');
  });

  test('a target without minutes is unchanged', () => {
    expect(fmtTarget({ targetMin: 8, targetMax: 12 }, 'reps')).toBe('8–12');
    expect(fmtTarget({ targetMin: 45, targetMax: 60 }, 'time')).toBe('45–60 s');
    expect(fmtTarget({ targetMin: null, targetMax: null }, 'reps')).toBe('max');
    expect(fmtTarget({ targetMin: 10, targetMax: 10 }, 'reps')).toBe('10');
  });

  test('a spec line', () => {
    const item = { id: 0, exerciseId: 1, position: 0, sets: 1, targetMin: 1200, targetMax: 1200, weight: null };
    expect(fmtSpec(item, 'time', true)).toBe('1 × 20 min');
    expect(fmtSpec({ ...item, sets: 3, targetMin: 8, targetMax: 12 }, 'reps')).toBe('3 × 8–12');
  });
});
