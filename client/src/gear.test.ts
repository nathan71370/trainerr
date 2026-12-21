import { describe, expect, test } from 'vitest';
import { formOf, gearOf, parseDecimal } from './gear';
import type { Gear } from './types';

describe('parseDecimal', () => {
  test('accepts the comma and the point', () => {
    expect([parseDecimal('1,25'), parseDecimal(' 2.5 '), parseDecimal('20'), parseDecimal('0,5')]).toEqual([1.25, 2.5, 20, 0.5]);
  });
  test('refuses the rest', () => {
    for (const t of ['', ' ', 'abc', '1,2,3', '-5', '1e3', '5 kg', ',5']) expect(parseDecimal(t), t).toBeNull();
  });
});

describe('the bars and discs form', () => {
  const gear: Gear = { barbell: 20, ezBar: null, dumbbell: 1.5, plates: [{ kg: 10, count: 4 }, { kg: 1.25, count: 2 }] };

  test('the stored gear fills the form, French decimals', () => {
    expect(formOf(gear)).toEqual({ barbell: '20', ezBar: '', dumbbell: '1,5', plates: [{ kg: '10', count: '4' }, { kg: '1,25', count: '2' }] });
    expect(gearOf(formOf(gear))).toEqual(gear);
  });

  test('empty lines are dropped, equal weights added up, heaviest first', () => {
    expect(
      gearOf({ barbell: '', ezBar: '7,5', dumbbell: '0', plates: [{ kg: '2.5', count: '2' }, { kg: '', count: '' }, { kg: '10', count: '2' }, { kg: '2,5', count: '2' }] }),
    ).toEqual({ barbell: null, ezBar: 7.5, dumbbell: 0, plates: [{ kg: 10, count: 2 }, { kg: 2.5, count: 4 }] });
  });

  test('what the server would refuse is said in words', () => {
    const base = { barbell: '20', ezBar: '', dumbbell: '', plates: [] };
    expect(gearOf({ ...base, barbell: '80' })).toMatch(/barre/);
    expect(gearOf({ ...base, ezBar: 'lourde' })).toMatch(/barre/);
    expect(gearOf({ ...base, plates: [{ kg: '0,1', count: '2' }] })).toMatch(/0,25 et 50/);
    expect(gearOf({ ...base, plates: [{ kg: '5', count: '' }] })).toMatch(/5 kg/);
    expect(gearOf({ ...base, plates: [{ kg: '5', count: '41' }] })).toMatch(/1 à 40/);
    expect(gearOf({ ...base, plates: [{ kg: '5', count: '1,5' }] })).toMatch(/1 à 40/);
    expect(gearOf({ ...base, plates: [{ kg: '5', count: '30' }, { kg: '5', count: '11' }] })).toMatch(/40 au plus/);
    expect(gearOf({ ...base, plates: Array.from({ length: 21 }, (_, i) => ({ kg: String(i + 1), count: '2' })) })).toMatch(/20 poids/);
  });
});
