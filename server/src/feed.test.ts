import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedPage } from './feed.ts';
import { post, setup, setupMembers, type Body } from './testHelpers.ts';

const HOUR = 3_600_000;
const T = Date.parse('2026-11-06T08:00:00Z');
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Two members, Ada (admin, seeded workouts) and Bob (one workout of his own), on the same catalogue exercise. */
async function world() {
  const ctx = setupMembers();
  const ada = ctx.as('demo-a', { name: 'Ada', admin: true });
  const bob = ctx.as('demo-b', { name: 'Bob' });
  const boot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const ex: number = boot.exercises[0].id;
  const adaWorkout: number = boot.workouts[0].id;
  const bobWorkout: number = (await bob('/api/workouts', post({ name: 'Haut du corps', items: [{ exerciseId: ex, sets: 2 }] }))).body.id;
  type Who = typeof ada;
  /** two sets of 8 and 6 at `weight`, 30 minutes long */
  const save = (who: Who, workoutId: number, finishedAt: number, weight: number, startedAt = finishedAt - HOUR / 2) =>
    who('/api/sessions', post({
      workoutId, date: dayOf(finishedAt), startedAt, finishedAt,
      sets: [{ exerciseId: ex, setIndex: 0, reps: 8, weight }, { exerciseId: ex, setIndex: 1, reps: 6, weight }],
    }));
  const saveAda = (finishedAt: number, weight: number, startedAt?: number) => save(ada, adaWorkout, finishedAt, weight, startedAt);
  const saveBob = (finishedAt: number, weight: number, startedAt?: number) => save(bob, bobWorkout, finishedAt, weight, startedAt);
  return { ...ctx, ada, bob, ex, saveAda, saveBob };
}

test('the feed holds every member’s finished sessions, newest first', async () => {
  const { ada, bob, saveAda, saveBob, cleanup } = await world();
  const a1 = (await saveAda(T, 20)).body.id;
  const b2 = (await saveBob(T + HOUR, 30)).body.id;
  const a3 = (await saveAda(T + 2 * HOUR, 22.5)).body.id;
  const b4 = (await saveBob(T + 3 * HOUR, 32.5)).body.id;

  const r = await bob('/api/feed');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items.map((i: Body) => i.id), [b4, a3, b2, a1]);
  assert.equal(r.body.next, null);
  assert.deepEqual(r.body.items[0], {
    id: b4,
    member: { id: 2, name: 'Bob', level: 2 },
    workoutName: 'Haut du corps',
    date: '2026-11-06',
    finishedAt: T + 3 * HOUR,
    durationSeconds: 1800,
    setsDone: 2,
    volume: 455,
    xp: 70,
    records: 1,
    likes: 0,
    liked: false,
    mine: true,
  });
  assert.deepEqual(r.body.items.map((i: Body) => [i.member.name, i.mine, i.records, i.volume]), [
    ['Bob', true, 1, 455],
    ['Ada', false, 1, 315],
    ['Bob', true, 0, 420],
    ['Ada', false, 0, 280],
  ]);
  // the same page seen by Ada: only `mine` changes
  const seen = (await ada('/api/feed')).body.items;
  assert.deepEqual(seen.map((i: Body) => i.mine), [false, true, false, true]);
  assert.deepEqual(seen.map((i: Body) => ({ ...i, mine: !i.mine })), r.body.items);
  cleanup();
});

test('a member with no session and an empty feed get an empty page', async () => {
  const { bob, cleanup } = await world();
  assert.deepEqual((await bob('/api/feed')).body, { items: [], next: null });
  cleanup();
});

test('paging with `next` neither drops nor repeats sessions finished at the same time', async () => {
  const { bob, saveAda, saveBob, cleanup } = await world();
  // 7 sessions, 4 of them finished at the same millisecond (the page boundaries fall inside the group)
  await saveAda(T, 20);
  await saveBob(T + HOUR, 30);
  for (let i = 0; i < 2; i++) {
    await saveAda(T + 2 * HOUR, 21 + i, T + HOUR + i);
    await saveBob(T + 2 * HOUR, 31 + i, T + HOUR + i);
  }
  await saveAda(T + 3 * HOUR, 25);

  const all = (await bob('/api/feed?limit=50')).body;
  assert.equal(all.items.length, 7);
  assert.equal(all.next, null);
  const order = all.items.map((i: Body) => i.id);
  // ties: newest saved (highest id) first
  const tied = all.items.filter((i: Body) => i.finishedAt === T + 2 * HOUR).map((i: Body) => i.id);
  assert.deepEqual(tied, [...tied].sort((x, y) => y - x));

  for (const limit of [1, 2, 3, 7]) {
    const seen: number[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const r: { status: number; body: Body } = await bob(`/api/feed?limit=${limit}${cursor === null ? '' : `&before=${encodeURIComponent(cursor)}`}`);
      assert.equal(r.status, 200);
      assert.ok(r.body.items.length > 0, 'never an empty page before the end');
      seen.push(...r.body.items.map((i: Body) => i.id));
      cursor = r.body.next;
      pages++;
    } while (cursor !== null);
    assert.deepEqual(seen, order, `limit ${limit}`);
    assert.equal(pages, Math.ceil(7 / limit), `limit ${limit}`);
  }
  cleanup();
});

test('page size: 20 by default, 50 at most, an invalid cursor is refused', async () => {
  const { db, bob, cleanup } = await world();
  const ins = db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (NULL, 'Séance', '2026-11-06', ?, ?, 50, 1)");
  for (let i = 0; i < 60; i++) ins.run(T + i, T + i + 1000);
  assert.equal(feedPage(db, 1, {}).items.length, 20);
  assert.equal(feedPage(db, 1, { limit: 500 }).items.length, 50);
  assert.equal(feedPage(db, 1, { limit: 0 }).items.length, 1);
  assert.equal((await bob('/api/feed')).body.items.length, 20);
  assert.equal((await bob('/api/feed?limit=500')).body.items.length, 50);
  assert.equal((await bob('/api/feed?limit=abc')).body.items.length, 20);
  for (const bad of ['abc', '12', '_3', '1_x', '1_-2', '1_2.5']) {
    assert.deepEqual(await bob(`/api/feed?before=${encodeURIComponent(bad)}`), { status: 400, body: { error: 'curseur invalide' } }, bad);
  }
  cleanup();
});

test('without sign-in (AUTH_MODE=none) there is no feed', async () => {
  const { json, cleanup } = setup();
  assert.deepEqual(await json('/api/feed'), { status: 404, body: { error: 'indisponible' } });
  cleanup();
});

test('a session sent again after a lost answer is one card, its records are not recomputed (Review Focus 1)', async () => {
  const { db, bob, saveBob, cleanup } = await world();
  await saveBob(T, 25);
  const first = await saveBob(T + HOUR, 30);
  assert.equal(first.status, 201);
  assert.equal((db.prepare('SELECT records FROM sessions WHERE id = ?').get(first.body.id) as { records: number }).records, 1);
  // a value the computation would not give: a recomputation would overwrite it
  db.prepare('UPDATE sessions SET records = 5 WHERE id = ?').run(first.body.id);
  const again = await saveBob(T + HOUR, 30);
  assert.equal(again.status, 200);
  assert.equal(again.body.id, first.body.id);
  const items = (await bob('/api/feed')).body.items;
  assert.deepEqual(items.map((i: Body) => [i.id, i.records]), [[first.body.id, 5], [first.body.id - 1, 0]]);
  cleanup();
});

test('an old session saved late takes its real place in the feed (Review Focus 5)', async () => {
  const { bob, saveAda, saveBob, cleanup } = await world();
  const s1 = (await saveAda(T + 2 * HOUR, 20)).body.id;
  const s2 = (await saveBob(T + 6 * HOUR, 30)).body.id;
  // offline since yesterday evening, then a session from this morning
  const s3 = (await saveAda(T - 12 * HOUR, 18)).body.id;
  const s4 = (await saveBob(T + 4 * HOUR, 28)).body.id;
  const items = (await bob('/api/feed')).body.items;
  assert.deepEqual(items.map((i: Body) => i.id), [s2, s4, s1, s3]);
  const late = items.find((i: Body) => i.id === s3);
  assert.equal(late.finishedAt, T - 12 * HOUR);
  assert.equal(late.date, '2026-11-05');
  cleanup();
});

test('a session read alone, and the recent sessions, carry their records and their member', async () => {
  const { ada, bob, saveBob, cleanup } = await world();
  await saveBob(T, 25);
  const id = (await saveBob(T + HOUR, 30)).body.id;
  const one = await ada(`/api/sessions/${id}`);
  assert.equal(one.status, 200);
  assert.equal(one.body.records, 1);
  assert.deepEqual(one.body.member, { id: 2, name: 'Bob' });
  const recent = (await bob('/api/bootstrap?date=2026-11-06')).body.recentSessions;
  assert.deepEqual(recent.map((s: Body) => [s.records, s.member]), [[1, { id: 2, name: 'Bob' }], [0, { id: 2, name: 'Bob' }]]);
  cleanup();
});
