import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoImplement, autoImplementOf, EMPTY_GEAR, isImplement, parseGear, readGear } from './gear.ts';

test('parseGear accepts bars and discs, rounds, merges equal discs and sorts heaviest first', () => {
  assert.deepEqual(parseGear({}), EMPTY_GEAR);
  assert.deepEqual(parseGear({ barbell: 20, ezBar: null, dumbbell: 1.5, plates: [] }), { barbell: 20, ezBar: null, dumbbell: 1.5, plates: [] });
  assert.deepEqual(
    parseGear({ barbell: 7, plates: [{ kg: 1.25, count: 4 }, { kg: 10, count: 2 }, { kg: 0.5, count: 4 }, { kg: 10, count: 2 }] }),
    { barbell: 7, ezBar: null, dumbbell: null, plates: [{ kg: 10, count: 4 }, { kg: 1.25, count: 4 }, { kg: 0.5, count: 4 }] },
  );
  assert.deepEqual(parseGear({ dumbbell: 0, plates: [{ kg: 2.504, count: 1 }] }), { barbell: null, ezBar: null, dumbbell: 0, plates: [{ kg: 2.5, count: 1 }] });
});

test('parseGear refuses anything else', () => {
  const twentyOne = Array.from({ length: 21 }, (_, i) => ({ kg: i + 1, count: 1 }));
  for (const v of [
    null, undefined, 'gear', [], { barbell: -1 }, { barbell: 51 }, { ezBar: '7' }, { dumbbell: NaN }, { plates: 'none' }, { plates: [3] }, { plates: [null] },
    { plates: [{ kg: 0.2, count: 2 }] }, { plates: [{ kg: 51, count: 2 }] }, { plates: [{ kg: 5, count: 0 }] }, { plates: [{ kg: 5, count: 41 }] },
    { plates: [{ kg: 5, count: 1.5 }] }, { plates: [{ kg: '5', count: 2 }] }, { plates: [{ kg: 5, count: 30 }, { kg: 5, count: 11 }] }, { plates: twentyOne },
  ]) {
    assert.equal(parseGear(v), undefined, JSON.stringify(v));
  }
});

test('readGear reads a stored value back, or nothing declared when missing or broken', () => {
  assert.deepEqual(readGear('{"barbell":20,"plates":[{"kg":5,"count":2}]}'), { barbell: 20, ezBar: null, dumbbell: null, plates: [{ kg: 5, count: 2 }] });
  assert.deepEqual(readGear(undefined), EMPTY_GEAR);
  assert.deepEqual(readGear('not json'), EMPTY_GEAR);
  assert.deepEqual(readGear('{"barbell":900}'), EMPTY_GEAR);
});

test('the automatic implement follows the equipment tags', () => {
  assert.equal(autoImplement(['barbell', 'bench']), 'barbell');
  assert.equal(autoImplement(['ez-bar']), 'ez-bar');
  assert.equal(autoImplement(['dumbbells', 'bench']), 'dumbbells');
  assert.equal(autoImplement(['smith', 'bench']), 'none');
  assert.equal(autoImplement(['pull-up-bar']), 'none');
  assert.equal(autoImplement([]), 'none');
  assert.equal(autoImplementOf('["dip-station","dumbbells"]'), 'dumbbells');
  assert.equal(autoImplementOf(null), 'none');
  assert.equal(autoImplementOf('oops'), 'none');
  assert.equal(isImplement('dumbbell'), true);
  assert.equal(isImplement('kettlebell'), false);
  assert.equal(isImplement(null), false);
});
