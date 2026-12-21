import { describe, expect, test } from 'vitest';
import { autoImplement, implementOf, kgText, platesFor, platesLine } from './plates';
import type { Gear } from './types';

const gear: Gear = {
  barbell: 20,
  ezBar: 7,
  dumbbell: 2,
  plates: [{ kg: 20, count: 2 }, { kg: 10, count: 4 }, { kg: 5, count: 4 }, { kg: 2.5, count: 4 }, { kg: 1.25, count: 4 }],
};

describe('autoImplement', () => {
  test('follows the equipment tags of the exercise', () => {
    expect(autoImplement(['barbell', 'bench'])).toBe('barbell');
    expect(autoImplement(['ez-bar'])).toBe('ez-bar');
    expect(autoImplement(['dumbbells', 'bench'])).toBe('dumbbells');
    expect(autoImplement(['smith'])).toBe('none');
    expect(autoImplement(['pull-up-bar'])).toBe('none');
    expect(autoImplement([])).toBe('none');
  });

  test('the choice made in the workout wins', () => {
    expect(implementOf({ implement: 'barbell' }, { equipment: ['dumbbells'] })).toBe('barbell');
    expect(implementOf({ implement: 'none' }, { equipment: ['barbell'] })).toBe('none');
    expect(implementOf({ implement: null }, { equipment: ['dumbbells'] })).toBe('dumbbells');
    expect(implementOf({}, { equipment: ['ez-bar'] })).toBe('ez-bar');
  });
});

describe('platesFor', () => {
  test('a bar: half of what is over the bar on each side, heaviest discs first', () => {
    expect(platesFor(60, 'barbell', gear)).toEqual({ reachable: true, bar: 20, perSide: [{ kg: 20, count: 1 }] });
    expect(platesFor(47.5, 'barbell', gear)).toEqual({ reachable: true, bar: 20, perSide: [{ kg: 10, count: 1 }, { kg: 2.5, count: 1 }, { kg: 1.25, count: 1 }] });
    expect(platesFor(32, 'ez-bar', gear)).toEqual({ reachable: true, bar: 7, perSide: [{ kg: 10, count: 1 }, { kg: 2.5, count: 1 }] });
    expect(platesFor(20, 'barbell', gear)).toEqual({ reachable: true, bar: 20, perSide: [] });
  });

  test('the counts owned are respected: a bar takes each disc twice', () => {
    // one 20 per side only: 100 kg is 20 + 10 + 10 a side
    expect(platesFor(100, 'barbell', gear)).toEqual({ reachable: true, bar: 20, perSide: [{ kg: 20, count: 1 }, { kg: 10, count: 2 }] });
    // a single disc of a weight cannot go on a bar
    const odd: Gear = { ...gear, plates: [{ kg: 10, count: 1 }, { kg: 5, count: 2 }] };
    expect(platesFor(40, 'barbell', odd)).toEqual({ reachable: false, bar: 20, tooLight: false, below: 30, above: null });
  });

  test('largest first is not always right: the exact search finds the other way', () => {
    // 6 a side with discs of 5 and 3: taking the 5 first leaves 1, which nothing makes
    const set: Gear = { barbell: 10, ezBar: null, dumbbell: null, plates: [{ kg: 5, count: 2 }, { kg: 3, count: 4 }] };
    expect(platesFor(22, 'barbell', set)).toEqual({ reachable: true, bar: 10, perSide: [{ kg: 3, count: 2 }] });
    // and the fewest discs when several ways exist: 10 a side is 5 + 5, not 5 + 3 + 2
    const many: Gear = { barbell: 10, ezBar: null, dumbbell: null, plates: [{ kg: 5, count: 4 }, { kg: 3, count: 4 }, { kg: 2, count: 4 }] };
    expect(platesFor(30, 'barbell', many)).toEqual({ reachable: true, bar: 10, perSide: [{ kg: 5, count: 2 }] });
  });

  test('dumbbells: the weight of one dumbbell; a pair takes each disc four times, a single one twice', () => {
    expect(platesFor(14.5, 'dumbbells', gear)).toEqual({ reachable: true, bar: 2, perSide: [{ kg: 5, count: 1 }, { kg: 1.25, count: 1 }] });
    // only two discs of 20: enough for a single dumbbell, not for a pair
    expect(platesFor(42, 'dumbbell', gear)).toEqual({ reachable: true, bar: 2, perSide: [{ kg: 20, count: 1 }] });
    expect(platesFor(42, 'dumbbells', gear)).toEqual({ reachable: false, bar: 2, tooLight: false, below: 39.5, above: null });
    // four discs of 10: one per side of each dumbbell of a pair, two per side of a single one
    expect(platesFor(22, 'dumbbells', gear)).toEqual({ reachable: true, bar: 2, perSide: [{ kg: 10, count: 1 }] });
    expect(platesFor(42, 'dumbbell', { ...gear, plates: [{ kg: 10, count: 4 }] })).toEqual({ reachable: true, bar: 2, perSide: [{ kg: 10, count: 2 }] });
  });

  test('a weight that cannot be made gives the nearest ones under and over', () => {
    const coarse: Gear = { barbell: 20, ezBar: null, dumbbell: null, plates: [{ kg: 5, count: 4 }, { kg: 1, count: 2 }] };
    expect(platesFor(36, 'barbell', coarse)).toEqual({ reachable: false, bar: 20, tooLight: false, below: 32, above: 40 });
    // an odd half: 0,25 a side
    expect(platesFor(20.5, 'barbell', coarse)).toEqual({ reachable: false, bar: 20, tooLight: false, below: 20, above: 22 });
    // heavier than everything owned
    expect(platesFor(200, 'barbell', coarse)).toEqual({ reachable: false, bar: 20, tooLight: false, below: 42, above: null });
  });

  test('a weight under the bar says so', () => {
    expect(platesFor(15, 'barbell', gear)).toEqual({ reachable: false, bar: 20, tooLight: true });
    expect(platesFor(1.5, 'dumbbells', gear)).toEqual({ reachable: false, bar: 2, tooLight: true });
  });

  test('nothing to say without an implement, its bar or the discs', () => {
    expect(platesFor(60, 'none', gear)).toBeNull();
    expect(platesFor(60, 'barbell', { ...gear, barbell: null })).toBeNull();
    expect(platesFor(30, 'ez-bar', { ...gear, ezBar: null })).toBeNull();
    expect(platesFor(12, 'dumbbells', { ...gear, dumbbell: null })).toBeNull();
    expect(platesFor(60, 'barbell', { ...gear, plates: [] })).toBeNull();
    expect(platesFor(0, 'barbell', gear)).toBeNull();
  });

  test('a handle counted as weighing nothing still works', () => {
    expect(platesFor(10, 'dumbbell', { ...gear, dumbbell: 0 })).toEqual({ reachable: true, bar: 0, perSide: [{ kg: 5, count: 1 }] });
  });
});

describe('platesLine', () => {
  const line = (target: number, implement: Parameters<typeof platesFor>[1], g: Gear = gear) => platesLine(platesFor(target, implement, g)!, implement);

  test('the discs of a side, French decimals', () => {
    expect(line(100, 'barbell')).toBe('Barre 20 kg · par côté : 20 + 2 × 10');
    expect(line(32, 'ez-bar')).toBe('Barre EZ 7 kg · par côté : 10 + 2,5');
    expect(line(14.5, 'dumbbells')).toBe('Poignée 2 kg · par haltère, de chaque côté : 5 + 1,25');
    expect(line(14.5, 'dumbbell')).toBe('Poignée 2 kg · de chaque côté : 5 + 1,25');
    expect(line(20, 'barbell')).toBe('La barre seule (20 kg), sans disque');
  });

  test('what cannot be made', () => {
    const coarse: Gear = { barbell: 20, ezBar: 7.5, dumbbell: null, plates: [{ kg: 5, count: 4 }, { kg: 1, count: 2 }] };
    expect(line(36, 'barbell', coarse)).toBe('Impossible avec tes disques : 32 ou 40 kg');
    expect(line(200, 'barbell', coarse)).toBe('Impossible avec tes disques : 42 kg');
    expect(line(5, 'ez-bar', coarse)).toBe('La barre EZ seule fait déjà 7,5 kg');
    expect(line(1, 'dumbbells')).toBe('La poignée seule fait déjà 2 kg');
  });

  test('kgText keeps two decimals at most', () => {
    expect([kgText(1.25), kgText(20), kgText(2.5), kgText(0.1 + 0.2)]).toEqual(['1,25', '20', '2,5', '0,3']);
  });
});
