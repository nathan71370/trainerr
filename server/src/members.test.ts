import { test } from 'node:test';
import assert from 'node:assert/strict';
import { post, put, setup, setupMembers, type Body } from './testHelpers.ts';
import { streakWeeks } from './members.ts';

test('streakWeeks: empty, this week only, a run, a gap', () => {
  const today = '2026-11-06'; // Friday; its week starts Monday 2026-11-02
  assert.equal(streakWeeks([], today), 0);
  assert.equal(streakWeeks(['2026-11-02'], today), 1);
  assert.equal(streakWeeks(['2026-11-06', '2026-11-05', '2026-10-27', '2026-10-20'], today), 3);
  assert.equal(streakWeeks(['2026-11-06', '2026-10-20'], today), 1);
});

test('streakWeeks: nothing this week yet, last week counts; older does not', () => {
  assert.equal(streakWeeks(['2026-10-28', '2026-10-21'], '2026-11-06'), 2);
  assert.equal(streakWeeks(['2026-10-21'], '2026-11-06'), 0);
});

test('streakWeeks: Sunday belongs to the week that ends, Monday starts the next', () => {
  // Sunday 2026-11-01 and Monday 2026-11-02 are two different weeks
  assert.equal(streakWeeks(['2026-11-01', '2026-11-02'], '2026-11-02'), 2);
  assert.equal(streakWeeks(['2026-11-01'], '2026-11-02'), 1);
  assert.equal(streakWeeks(['2026-10-31'], '2026-11-08'), 1); // today = Sunday 11-08: week 11-02..11-08 empty, last week counts
  assert.equal(streakWeeks(['2026-10-31'], '2026-11-09'), 0); // Monday: last week is 11-02..11-08, empty, and the week before does not count
});

test('streakWeeks: across the year boundary', () => {
  // 2026-12-28 is a Monday; 2027-01-04 the next one
  assert.equal(streakWeeks(['2027-01-05', '2026-12-31', '2026-12-22'], '2027-01-06'), 3);
});

const T = Date.parse('2026-11-06T08:00:00Z');

async function world() {
  const ctx = setupMembers();
  const ada = ctx.as('demo-a', { name: 'Ada', admin: true });
  const bob = ctx.as('demo-b', { name: 'Bob' });
  const cleo = ctx.as('demo-c', { name: 'Cleo' });
  const boot = async (who: typeof ada) => (await who('/api/bootstrap?date=2026-11-06')).body;
  const save = async (who: typeof ada, date: string, start: number) => {
    const b = await boot(who);
    return (await who('/api/sessions', post({
      workoutId: b.workouts[0].id, date, startedAt: start, finishedAt: start + 1_800_000,
      sets: [{ exerciseId: b.exercises[0].id, setIndex: 0, reps: 8, weight: 20 }],
    }))).body.id as number;
  };
  await boot(ada);
  await bob('/api/members/1/program/copy', post({})); // Bob gets Ada's workouts to train with
  await boot(cleo); // Cleo exists and never trains
  return { ...ctx, ada, bob, cleo, save, boot };
}

test('members list: weekSessions, streak, order; Cleo with nothing is all zeros', async () => {
  const { ada, bob, cleo, save, cleanup } = await world();
  await save(ada, '2026-11-06', T);
  await save(ada, '2026-10-30', T - 7 * 86_400_000);
  await save(bob, '2026-11-02', T + 10_000_000);
  await save(bob, '2026-11-03', T + 20_000_000);
  const r = await cleo('/api/members?date=2026-11-06');
  assert.equal(r.status, 200);
  const byName = Object.fromEntries((r.body as Body[]).map((m) => [m.name, m]));
  assert.deepEqual(r.body.map((m: Body) => m.name), ['Bob', 'Ada', 'Cleo']);
  assert.deepEqual([byName.Bob.sessions, byName.Bob.weekSessions, byName.Bob.streakWeeks], [2, 2, 1]);
  assert.deepEqual([byName.Ada.sessions, byName.Ada.weekSessions, byName.Ada.streakWeeks], [2, 1, 2]);
  assert.deepEqual([byName.Cleo.sessions, byName.Cleo.weekSessions, byName.Cleo.streakWeeks], [0, 0, 0]);
  assert.equal(typeof byName.Cleo.level, 'number');
  cleanup();
});

test('members list: the XP and the records of the week, back to zero on Monday', async () => {
  const { ada, bob, cleo, boot, cleanup } = await world();
  const b = await boot(ada);
  const send = async (who: typeof ada, date: string, start: number, sets: { reps: number; weight: number }[]) => {
    const own = await boot(who);
    return who('/api/sessions', post({
      workoutId: own.workouts[0].id, date, startedAt: start, finishedAt: start + 1_800_000,
      sets: sets.map((s, i) => ({ exerciseId: b.exercises[0].id, setIndex: i, ...s })),
    }));
  };
  const DAY = 86_400_000;
  // Ada: last week 20 kg, then this week 22 kg (a record) and 24 kg (another one); Bob: one session this week, nothing to beat
  await send(ada, '2026-10-30', T - 7 * DAY, [{ reps: 8, weight: 20 }]);
  await send(ada, '2026-11-02', T - 4 * DAY, [{ reps: 8, weight: 22 }, { reps: 8, weight: 22 }]);
  await send(ada, '2026-11-05', T - DAY, [{ reps: 8, weight: 24 }]);
  await send(bob, '2026-11-04', T - 2 * DAY, [{ reps: 8, weight: 30 }]);
  const of = async (date: string) => Object.fromEntries(((await cleo(`/api/members?date=${date}`)).body as Body[]).map((m) => [m.name, [m.weekSessions, m.weekXp, m.weekRecords]]));
  // 50 XP per session + 10 per set
  assert.deepEqual(await of('2026-11-06'), { Ada: [2, 130, 2], Bob: [1, 60, 0], Cleo: [0, 0, 0] });
  // Sunday still counts, Monday starts from zero
  assert.deepEqual((await of('2026-11-08')).Ada, [2, 130, 2]);
  assert.deepEqual(await of('2026-11-09'), { Ada: [0, 0, 0], Bob: [0, 0, 0], Cleo: [0, 0, 0] });
  // the week before, seen from one of its days
  assert.deepEqual((await of('2026-10-31')).Ada, [1, 60, 0]);
  cleanup();
});

test('members list without a date still works; a bad date is a 400', async () => {
  const { ada, cleanup } = await world();
  const r = await ada('/api/members');
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 3);
  assert.equal((await ada('/api/members?date=nope')).status, 400);
  cleanup();
});

test('member page of another member: card, profile, recent sessions as feed items for the viewer', async () => {
  const { ada, bob, save, cleanup } = await world();
  const id = await save(ada, '2026-11-06', T);
  await bob(`/api/sessions/${id}/like`, put({}));
  const adaId = (await ada('/api/bootstrap')).body.me.id;
  const r = await bob(`/api/members/${adaId}?date=2026-11-06`);
  assert.equal(r.status, 200);
  assert.equal(r.body.member.name, 'Ada');
  assert.equal(r.body.member.weekSessions, 1);
  assert.equal(r.body.profile.sessions, 1);
  assert.equal(r.body.recentSessions.length, 1);
  const s = r.body.recentSessions[0];
  assert.equal(s.id, id);
  assert.deepEqual([s.likes, s.liked, s.mine, s.member.id], [1, true, false, adaId]);
  assert.equal((await ada(`/api/members/${adaId}`)).body.recentSessions[0].mine, true);
  cleanup();
});

test('member page: only that member’s sessions, 20 newest', async () => {
  const { ada, bob, save, cleanup } = await world();
  // hourly sessions back from T (the test clock is TEST_NOW: a session cannot end after it)
  for (let i = 0; i < 22; i++) await save(ada, '2026-11-06', T - i * 3_600_000);
  await save(bob, '2026-11-06', T);
  const adaId = (await ada('/api/bootstrap')).body.me.id;
  const r = await bob(`/api/members/${adaId}?date=2026-11-06`);
  assert.equal(r.body.recentSessions.length, 20);
  assert.ok(r.body.recentSessions.every((s: Body) => s.member.id === adaId));
  assert.ok(r.body.recentSessions[0].finishedAt > r.body.recentSessions[19].finishedAt);
  assert.equal(r.body.member.sessions, 22);
  cleanup();
});

test('stats of another member equal that member’s own /api/stats; same validation', async () => {
  const { ada, bob, save, cleanup } = await world();
  await save(ada, '2026-11-06', T);
  await save(ada, '2026-10-30', T - 7 * 86_400_000);
  const adaId = (await ada('/api/bootstrap')).body.me.id;
  const q = 'from=2026-10-01&to=2026-11-06&date=2026-11-06';
  const own = await ada(`/api/stats?${q}`);
  const other = await bob(`/api/members/${adaId}/stats?${q}`);
  assert.equal(other.status, 200);
  assert.deepEqual(other.body, own.body);
  assert.equal((await bob(`/api/members/${adaId}/stats?date=bad`)).status, 400);
  assert.equal((await bob(`/api/members/${adaId}/stats?from=2026-11-06&to=2026-11-01`)).status, 400);
  cleanup();
});

test('a member with no session at all: page and stats are empty, never an error', async () => {
  const { ada, cleo, cleanup } = await world();
  const cleoId = (await cleo('/api/bootstrap')).body.me.id;
  const page = await ada(`/api/members/${cleoId}?date=2026-11-06`);
  assert.equal(page.status, 200);
  assert.deepEqual([page.body.member.sessions, page.body.member.weekSessions, page.body.member.streakWeeks], [0, 0, 0]);
  assert.equal(page.body.profile.sessions, 0);
  assert.deepEqual(page.body.recentSessions, []);
  const stats = await ada(`/api/members/${cleoId}/stats?date=2026-11-06`);
  assert.equal(stats.status, 200);
  cleanup();
});

test('unknown member: 404 on the page and the stats', async () => {
  const { ada, cleanup } = await world();
  for (const p of ['/api/members/9999', '/api/members/abc', '/api/members/9999/stats']) assert.equal((await ada(p)).status, 404, p);
  cleanup();
});

test('none mode: page and stats are 404 indisponible, the list still shows the local member', async () => {
  const { json, cleanup } = setup();
  const list = await json('/api/members?date=2026-11-06');
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 1);
  assert.deepEqual([list.body[0].weekSessions, list.body[0].streakWeeks], [0, 0]);
  for (const p of [`/api/members/${list.body[0].id}`, `/api/members/${list.body[0].id}/stats`]) {
    const r = await json(p);
    assert.deepEqual([r.status, r.body], [404, { error: 'indisponible' }]);
  }
  cleanup();
});

test('a member cannot correct the sets of another member\'s session', async () => {
  const { ada, bob, save, cleanup } = await world();
  const id = await save(ada, '2026-11-05', T - 86_400_000);
  const sets = (await bob(`/api/sessions/${id}`)).body.sets;
  const r = await bob(`/api/sessions/${id}/sets`, { method: 'PUT', body: JSON.stringify({ sets: [{ id: sets[0].id, reps: 99, weight: 99 }] }) });
  assert.equal(r.status, 404);
  assert.equal((await ada(`/api/sessions/${id}`)).body.sets[0].reps, 8);
  cleanup();
});
