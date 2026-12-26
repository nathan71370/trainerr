import { test } from 'node:test';
import assert from 'node:assert/strict';
import { available, parseProfile, readProfile, type EquipmentProfile } from './equipment.ts';

test('parseProfile accepts gym and home, drops bodyweight and duplicates', () => {
  assert.deepEqual(parseProfile({ mode: 'gym' }), { mode: 'gym' });
  assert.deepEqual(parseProfile({ mode: 'home', items: [] }), { mode: 'home', items: [] });
  assert.deepEqual(parseProfile({ mode: 'home', items: ['dumbbells', 'bodyweight', 'bench', 'dumbbells'] }), { mode: 'home', items: ['dumbbells', 'bench'] });
});

test('parseProfile refuses anything else', () => {
  for (const v of [null, undefined, 'gym', [], {}, { mode: 'park' }, { mode: 'home' }, { mode: 'home', items: 'bench' }, { mode: 'home', items: ['trampoline'] }, { mode: 'home', items: [3] }]) {
    assert.equal(parseProfile(v), undefined, JSON.stringify(v));
  }
});

test('readProfile reads a stored value back, or null when missing or broken', () => {
  assert.deepEqual(readProfile('{"mode":"gym"}'), { mode: 'gym' });
  assert.equal(readProfile(undefined), null);
  assert.equal(readProfile('not json'), null);
  assert.equal(readProfile('{"mode":"home","items":["old-tag"]}'), null);
});

test('available: the same rule as the client', () => {
  assert.equal(available(['barbell', 'bench'], null), true);
  assert.equal(available(['machine'], { mode: 'gym' }), true);
  const bare: EquipmentProfile = { mode: 'home', items: [] };
  assert.equal(available(['bodyweight'], bare), true);
  assert.equal(available(['dumbbells'], bare), false);
  const home: EquipmentProfile = { mode: 'home', items: ['dumbbells', 'bench'] };
  assert.equal(available(['dumbbells', 'bench'], home), true);
  assert.equal(available(['barbell', 'bench'], home), false);
  assert.equal(available(['bodyweight', 'bench'], home), true);
  assert.equal(available([], bare), true, 'a personal exercise has no tags');
});

test('the gym does not include the reformer, the box or the bike', () => {
  assert.equal(available(['reformer'], { mode: 'gym' }), false);
  assert.equal(available(['reformer'], null), false);
  assert.equal(available(['reformer-box'], { mode: 'gym' }), false);
  assert.equal(available(['exercise-bike'], null), false);
  assert.equal(available(['machine'], { mode: 'gym' }), true);
});

test('gym plus the tick', () => {
  const gym: EquipmentProfile = { mode: 'gym', extras: ['reformer'] };
  assert.equal(available(['reformer'], gym), true);
  assert.equal(available(['reformer', 'reformer-box'], gym), false);
  assert.equal(available(['machine'], gym), true);
});

test('home checklist', () => {
  const home: EquipmentProfile = { mode: 'home', items: ['reformer', 'reformer-box'] };
  assert.equal(available(['reformer'], home), true);
  assert.equal(available(['reformer', 'reformer-box'], home), true);
  assert.equal(available(['exercise-bike'], home), false);
});

test('parseProfile: gym extras are deduplicated, in GYM_EXTRAS order, and nothing else', () => {
  assert.deepEqual(parseProfile({ mode: 'gym', extras: [] }), { mode: 'gym' });
  assert.deepEqual(parseProfile({ mode: 'gym', extras: ['exercise-bike', 'reformer', 'reformer'] }), { mode: 'gym', extras: ['reformer', 'exercise-bike'] });
  for (const extras of [['barbell'], 'reformer', [3]]) assert.equal(parseProfile({ mode: 'gym', extras }), undefined, JSON.stringify(extras));
  assert.deepEqual(readProfile('{"mode":"gym"}'), { mode: 'gym' });
  assert.deepEqual(readProfile('{"mode":"gym","extras":["reformer"]}'), { mode: 'gym', extras: ['reformer'] });
});
