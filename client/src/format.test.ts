import { describe, expect, test } from 'vitest';
import { disciplineSetsLine, fmtMinutes, fmtSpec, fmtSprings, fmtTarget, itemSprings } from './format';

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

  describe('the sets of last time off strength', () => {
    const springs = { mode: 'reps', load: 'springs', discipline: 'pilates' } as const;
    const set = (reps: number | null, n: number | null) => ({ reps, seconds: null, weight: null, springs: n });
    test('the same springs on every set', () => {
      expect(disciplineSetsLine([set(8, 3)], springs)).toBe('8 reps · 3 ressorts');
      expect(disciplineSetsLine([set(8, 3), set(8, 3)], springs)).toBe('8 · 8 reps · 3 ressorts');
      expect(disciplineSetsLine([{ reps: null, seconds: 60, weight: null, springs: 2 }], { ...springs, mode: 'time' })).toBe('60 s · 2 ressorts');
    });
    test('different springs: each set in full', () => {
      expect(disciplineSetsLine([set(8, 3), set(8, 2)], springs)).toBe('8 reps · 3 ressorts, 8 reps · 2 ressorts');
    });
    test('a set with no springs noted', () => {
      expect(disciplineSetsLine([set(8, null)], springs)).toBe('8 reps');
    });
    test('the bike, in minutes', () => {
      expect(disciplineSetsLine([{ reps: null, seconds: 1200, weight: null }], { mode: 'time', load: 'none', discipline: 'cardio' })).toBe('20 min');
    });
    test('a strength exercise: null, the caller keeps its own line', () => {
      expect(disciplineSetsLine([{ reps: 8, seconds: null, weight: 20 }], { mode: 'reps', load: 'kg', discipline: 'strength' })).toBeNull();
    });
  });

  test('the springs of an item: its own, else the entry\'s default (an item from an older client), never on another load', () => {
    const springs = { load: 'springs' as const, defaultSprings: 3 };
    expect(itemSprings({ springs: 1 }, springs)).toBe(1);
    expect(itemSprings({ springs: 0 }, springs)).toBe(0);
    expect(itemSprings({ springs: null }, springs)).toBe(3);
    expect(itemSprings({}, springs)).toBe(3);
    expect(itemSprings({ springs: null }, { load: 'springs', defaultSprings: null })).toBe(0);
    expect(itemSprings({ springs: 2 }, { load: 'kg', defaultSprings: null })).toBeNull();
  });
});
