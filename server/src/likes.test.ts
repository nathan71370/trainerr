import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEL, post, put, setup, setupMembers, type Body } from './testHelpers.ts';

const T = Date.parse('2026-11-06T08:00:00Z');

/** Ada and Bob (and Cleo) with one session each for Ada. */
async function world() {
  const ctx = setupMembers();
  const ada = ctx.as('demo-a', { name: 'Ada', admin: true });
  const bob = ctx.as('demo-b', { name: 'Bob' });
  const cleo = ctx.as('demo-c', { name: 'Cleo' });
  const boot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const ex: number = boot.exercises[0].id;
  const save = async (who: typeof ada, workoutId: number) =>
    (await who('/api/sessions', post({
      workoutId, date: '2026-11-06', startedAt: T, finishedAt: T + 1_800_000,
      sets: [{ exerciseId: ex, setIndex: 0, reps: 8, weight: 20 }],
    }))).body.id as number;
  const adaSession = await save(ada, boot.workouts[0].id);
  return { ...ctx, ada, bob, cleo, adaSession };
}

test('like, like again, unlike, like again: counts and `first`', async () => {
  const { bob, adaSession: s, cleanup } = await world();
  assert.deepEqual((await bob(`/api/sessions/${s}/like`, put({}))).body, { likes: 1, liked: true, first: true });
  assert.deepEqual((await bob(`/api/sessions/${s}/like`, put({}))).body, { likes: 1, liked: true, first: false });
  assert.deepEqual((await bob(`/api/sessions/${s}/like`, DEL)).body, { likes: 0, liked: false });
  assert.deepEqual((await bob(`/api/sessions/${s}/like`, DEL)).body, { likes: 0, liked: false });
  assert.deepEqual((await bob(`/api/sessions/${s}/like`, put({}))).body, { likes: 1, liked: true, first: false });
  cleanup();
});

test('own session refused, unknown session 404', async () => {
  const { ada, bob, adaSession: s, cleanup } = await world();
  const r = await ada(`/api/sessions/${s}/like`, put({}));
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'pas sur ta propre séance');
  assert.equal((await bob('/api/sessions/9999/like', put({}))).status, 404);
  assert.equal((await bob('/api/sessions/9999/like', DEL)).status, 404);
  assert.equal((await bob('/api/sessions/9999/likes')).status, 404);
  cleanup();
});

test('count and liked are per viewer in the feed and the detail; likers oldest first', async () => {
  const { ada, bob, cleo, adaSession: s, cleanup } = await world();
  await bob(`/api/sessions/${s}/like`, put({}));
  await cleo(`/api/sessions/${s}/like`, put({}));
  const feed = async (who: typeof ada) => (await who('/api/feed')).body.items[0] as Body;
  assert.deepEqual([(await feed(bob)).likes, (await feed(bob)).liked], [2, true]);
  assert.deepEqual([(await feed(ada)).likes, (await feed(ada)).liked], [2, false]);
  const d = (await cleo(`/api/sessions/${s}`)).body;
  assert.deepEqual([d.likes, d.liked], [2, true]);
  const d2 = (await ada(`/api/sessions/${s}`)).body;
  assert.deepEqual([d2.likes, d2.liked], [2, false]);
  assert.deepEqual((await ada(`/api/sessions/${s}/likes`)).body, [{ id: 2, name: 'Bob' }, { id: 3, name: 'Cleo' }]);
  cleanup();
});

test('deleting a liked session removes its likes', async () => {
  const { db, ada, bob, adaSession: s, cleanup } = await world();
  await bob(`/api/sessions/${s}/like`, put({}));
  assert.equal((await ada(`/api/sessions/${s}`, DEL)).status, 200);
  for (const t of ['session_likes', 'like_pushes']) assert.equal((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as Body).n, 0);
  cleanup();
});

test('none mode: 404 indisponible', async () => {
  const { json, cleanup } = setup();
  for (const [m, p] of [['PUT', '/api/sessions/1/like'], ['DELETE', '/api/sessions/1/like'], ['GET', '/api/sessions/1/likes']]) {
    const r = await json(p, { method: m });
    assert.deepEqual([r.status, r.body], [404, { error: 'indisponible' }]);
  }
  cleanup();
});

test('a non-numeric or fractional session id is 404 on the like routes', async () => {
  const { bob, cleanup } = await world();
  for (const id of ['abc', '1.5', '1e0', '-1']) {
    assert.equal((await bob(`/api/sessions/${id}/like`, put({}))).status, 404, id);
    assert.equal((await bob(`/api/sessions/${id}/like`, DEL)).status, 404, id);
    assert.equal((await bob(`/api/sessions/${id}/likes`)).status, 404, id);
  }
  cleanup();
});
