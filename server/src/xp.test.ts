import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionXp, levelFor, xpToReach } from './xp.ts';

test('a session earns 50 base XP plus 10 XP per set done', () => {
  assert.equal(sessionXp({ setsDone: 0 }), 50);
  assert.equal(sessionXp({ setsDone: 16 }), 210);
});

test('level thresholds are cumulative, in growing steps of 100 XP', () => {
  assert.equal(xpToReach(1), 0);
  assert.equal(xpToReach(2), 100);
  assert.equal(xpToReach(3), 300);
  assert.equal(xpToReach(4), 600);
});

test('levelFor gives the level and the progress within the current level', () => {
  assert.deepEqual(levelFor(0), { level: 1, levelXp: 0, levelNeeded: 100 });
  assert.deepEqual(levelFor(99), { level: 1, levelXp: 99, levelNeeded: 100 });
  assert.deepEqual(levelFor(100), { level: 2, levelXp: 0, levelNeeded: 200 });
  assert.deepEqual(levelFor(450), { level: 3, levelXp: 150, levelNeeded: 300 });
});
