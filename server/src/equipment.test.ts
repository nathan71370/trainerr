import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile, readProfile } from './equipment.ts';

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
