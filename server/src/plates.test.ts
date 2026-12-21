import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Gear } from './gear.ts';
import { barOf, canLoad } from './plates.ts';

const gear: Gear = { barbell: 20, ezBar: 7, dumbbell: 2, plates: [{ kg: 10, count: 4 }, { kg: 5, count: 2 }, { kg: 2.5, count: 2 }, { kg: 1.25, count: 4 }] };

test('barOf: the bar of each implement, null when there is none', () => {
  assert.equal(barOf('barbell', gear), 20);
  assert.equal(barOf('ez-bar', gear), 7);
  assert.equal(barOf('dumbbells', gear), 2);
  assert.equal(barOf('dumbbell', gear), 2);
  assert.equal(barOf('none', gear), null);
  assert.equal(barOf('barbell', { ...gear, barbell: null }), null);
});

test('canLoad: a weight made of the bar and the same discs on each side', () => {
  assert.equal(canLoad(20, 'barbell', gear), true, 'the bar alone');
  assert.equal(canLoad(60, 'barbell', gear), true, '2 × 10 per side');
  assert.equal(canLoad(62.5, 'barbell', gear), true, '2 × 10 + 1,25');
  assert.equal(canLoad(77.5, 'barbell', gear), true, 'every disc: 2 × 10 + 5 + 2,5 + 1,25 per side');
  assert.equal(canLoad(82.5, 'barbell', gear), false, 'more than every disc owned');
  assert.equal(canLoad(61, 'barbell', gear), false, 'no 0,5 kg disc');
  assert.equal(canLoad(15, 'barbell', gear), false, 'lighter than the bar');
  assert.equal(canLoad(9.5, 'ez-bar', gear), true);
});

test('canLoad: the counts owned are respected, a pair of dumbbells takes each disc four times', () => {
  assert.equal(canLoad(30, 'barbell', gear), true, '5 per side');
  assert.equal(canLoad(50, 'barbell', { ...gear, plates: [{ kg: 5, count: 2 }] }), false, 'only one 5 per side');
  assert.equal(canLoad(22, 'dumbbells', gear), true, '10 on each side of each dumbbell');
  assert.equal(canLoad(12, 'dumbbells', gear), false, 'two 5 kg discs are not enough for two dumbbells');
  assert.equal(canLoad(12, 'dumbbell', gear), true, 'a single dumbbell takes them');
  assert.equal(canLoad(4.5, 'dumbbells', gear), true, '1,25 four times');
  assert.equal(canLoad(7, 'dumbbells', gear), false, 'two 2,5 kg discs only');
});

test('canLoad: nothing to say without an implement, a declared bar, discs or a weight', () => {
  assert.equal(canLoad(60, 'none', gear), null);
  assert.equal(canLoad(60, 'barbell', { ...gear, barbell: null }), null);
  assert.equal(canLoad(60, 'barbell', { ...gear, plates: [] }), null);
  assert.equal(canLoad(0, 'barbell', gear), null);
  assert.equal(canLoad(Number.NaN, 'barbell', gear), null);
});
