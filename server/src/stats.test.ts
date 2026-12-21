import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.ts';
import { bucketRanges, daysBetween, granularityFor, statsSummary } from './stats.ts';

type Db = ReturnType<typeof openDb>;
type SetIn = { ex: string; reps?: number; seconds?: number; weight?: number };

const exId = (db: Db, name: string) => (db.prepare('SELECT id FROM exercises WHERE name = ?').get(name) as { id: number }).id;

/** Stores a session straight in the database: 30 min, 50 XP + 10 per set. */
function addSession(db: Db, workout: string, date: string, sets: SetIn[]): number {
  const w = db.prepare('SELECT id FROM workouts WHERE name = ?').get(workout) as { id: number };
  const start = Date.parse(`${date}T18:00:00Z`);
  const id = Number(
    db.prepare('INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, ?, ?, ?, ?, ?)')
      .run(w.id, workout, date, start, start + 30 * 60_000, 50 + 10 * sets.length).lastInsertRowid,
  );
  const ins = db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, ?, ?, ?, ?, ?, ?)');
  sets.forEach((s, i) => ins.run(id, exId(db, s.ex), s.ex, i, s.reps ?? null, s.seconds ?? null, s.weight ?? null));
  return id;
}

const ZERO = { sessions: 0, sets: 0, reps: 0, seconds: 0, volumeKg: 0, durationSeconds: 0, xp: 0 };

test('buckets: calendar weeks or months, clipped to the period', () => {
  assert.equal(daysBetween('2026-12-01', '2026-12-01'), 1);
  assert.equal(daysBetween('2026-11-16', '2026-12-13'), 28);
  // Wednesday 2 to Thursday 17 December: a cut week, a whole one, a cut one
  assert.deepEqual(bucketRanges('2026-12-02', '2026-12-17', 'week'), [
    { start: '2026-12-02', end: '2026-12-06', partial: true },
    { start: '2026-12-07', end: '2026-12-13', partial: false },
    { start: '2026-12-14', end: '2026-12-17', partial: true },
  ]);
  // months, across a year end and a February
  assert.deepEqual(bucketRanges('2026-12-15', '2027-02-28', 'month'), [
    { start: '2026-12-15', end: '2026-12-31', partial: true },
    { start: '2027-01-01', end: '2027-01-31', partial: false },
    { start: '2027-02-01', end: '2027-02-28', partial: false },
  ]);
  assert.equal(granularityFor('2026-09-14', '2026-12-12'), 'week', '13 weeks stay weekly');
  assert.equal(granularityFor('2026-07-01', '2026-12-12'), 'month');
});

test('an empty period gives zeros everywhere and no exercise', () => {
  const db = openDb(':memory:');
  const s = statsSummary(db, 1, { from: '2026-11-16', to: '2026-12-12', date: '2026-12-12' });
  assert.deepEqual([s.from, s.to, s.days, s.all, s.granularity], ['2026-11-16', '2026-12-12', 27, false, 'week']);
  assert.deepEqual(s.totals, ZERO);
  assert.deepEqual(s.previous, { from: '2026-10-20', to: '2026-11-15', totals: ZERO });
  assert.deepEqual(s.delta!.volumeKg, { abs: 0, pct: null });
  assert.deepEqual(s.regularity, { weeks: 4, activeWeeks: 0, sessionsPerWeek: 0, plannedPerWeek: 6, longestStreak: 0, currentStreak: 0 });
  assert.equal(s.buckets.length, 4);
  assert.deepEqual(s.workouts, []);
  assert.deepEqual(s.exercises, []);

  // everything, with nothing recorded: a one-day period, no comparison
  const all = statsSummary(db, 1, { to: '2026-12-12' });
  assert.deepEqual([all.from, all.to, all.days, all.all, all.previous, all.delta], ['2026-12-12', '2026-12-12', 1, true, null, null]);

  assert.throws(() => statsSummary(db, 1, { from: '2026-12-13', to: '2026-12-12' }), RangeError);
  assert.throws(() => statsSummary(db, 1, { from: '2026-02-30', to: '2026-12-12' }), RangeError);
  assert.throws(() => statsSummary(db, 1, { to: 'today' }), RangeError);
});

test('a full period: totals, comparison, buckets, split by workout and progression per exercise', () => {
  const db = openDb(':memory:');
  // previous period (19 October to 15 November)
  addSession(db, 'Séance A', '2026-10-19', [
    { ex: 'Tractions', reps: 4 },
    { ex: 'Curl haltères debout', reps: 10, weight: 8 },
  ]);
  addSession(db, 'Séance B', '2026-11-15', [{ ex: 'Gainage long levier', seconds: 30 }]);
  // before the previous period: ignored
  addSession(db, 'Séance A', '2026-10-18', [{ ex: 'Tractions', reps: 20 }]);
  // the period (16 November to 13 December, four whole weeks)
  addSession(db, 'Séance A', '2026-11-16', [
    { ex: 'Tractions', reps: 5 },
    { ex: 'Tractions', reps: 4 },
    { ex: 'Curl haltères debout', reps: 12, weight: 8 },
    { ex: 'Curl haltères debout', reps: 10, weight: 8 },
  ]);
  addSession(db, 'Séance B', '2026-11-18', [
    { ex: 'Gainage long levier', seconds: 30 },
    { ex: 'Dips', reps: 0 }, // a failed set: counted, never a "best set"
  ]);
  // week of 23 November: nothing
  addSession(db, 'Séance A', '2026-12-01', [
    { ex: 'Tractions', reps: 6 },
    { ex: 'Curl haltères debout', reps: 8, weight: 10 },
  ]);
  addSession(db, 'Séance A', '2026-12-08', [
    { ex: 'Tractions', reps: 6 },
    { ex: 'Curl haltères debout', reps: 9, weight: 10 },
    { ex: 'Curl haltères debout', reps: 8, weight: 10 },
  ]);
  // after the period: ignored
  addSession(db, 'Séance A', '2026-12-14', [{ ex: 'Tractions', reps: 9 }]);

  const s = statsSummary(db, 1, { from: '2026-11-16', to: '2026-12-13', date: '2026-12-13' });

  assert.deepEqual([s.days, s.granularity], [28, 'week']);
  // volume = 12×8 + 10×8 + 8×10 + 9×10 + 8×10
  assert.deepEqual(s.totals, { sessions: 4, sets: 11, reps: 68, seconds: 30, volumeKg: 426, durationSeconds: 7200, xp: 310 });
  assert.deepEqual(s.previous, { from: '2026-10-19', to: '2026-11-15', totals: { sessions: 2, sets: 3, reps: 14, seconds: 30, volumeKg: 80, durationSeconds: 3600, xp: 130 } });
  assert.deepEqual(s.delta!.sessions, { abs: 2, pct: 100 });
  assert.deepEqual(s.delta!.volumeKg, { abs: 346, pct: 432.5 });
  assert.deepEqual(s.delta!.seconds, { abs: 0, pct: 0 });

  assert.deepEqual(s.buckets.map((b) => [b.start, b.end, b.partial, b.sessions, b.sets, b.volumeKg, b.xp]), [
    ['2026-11-16', '2026-11-22', false, 2, 6, 176, 160],
    ['2026-11-23', '2026-11-29', false, 0, 0, 0, 0],
    ['2026-11-30', '2026-12-06', false, 1, 2, 80, 70],
    ['2026-12-07', '2026-12-13', false, 1, 3, 170, 80],
  ]);
  assert.equal(s.buckets.reduce((n, b) => n + b.durationSeconds, 0), s.totals.durationSeconds);

  // the empty week cuts the streak; the current one counts the last two weeks
  assert.deepEqual(s.regularity, { weeks: 4, activeWeeks: 3, sessionsPerWeek: 1, plannedPerWeek: 6, longestStreak: 2, currentStreak: 2 });

  const a = db.prepare("SELECT id FROM workouts WHERE name = 'Séance A'").get() as { id: number };
  const b = db.prepare("SELECT id FROM workouts WHERE name = 'Séance B'").get() as { id: number };
  assert.deepEqual(s.workouts, [
    { workoutId: a.id, name: 'Séance A', sessions: 3, sets: 9, volumeKg: 426, durationSeconds: 5400 },
    { workoutId: b.id, name: 'Séance B', sessions: 1, sets: 2, volumeKg: 0, durationSeconds: 1800 },
  ]);

  assert.deepEqual(s.exercises.map((e) => [e.name, e.kind, e.sessions, e.sets]), [
    ['Curl haltères debout', 'charge', 3, 5],
    ['Tractions', 'reps', 3, 4],
    ['Gainage long levier', 'temps', 1, 1],
    ['Dips', 'reps', 1, 1],
  ], 'most worked first');

  const curl = s.exercises[0];
  assert.deepEqual([curl.reps, curl.volumeKg], [47, 426]);
  assert.deepEqual(curl.best, { weight: 10, reps: 9, seconds: null });
  assert.deepEqual(curl.previousBest, { weight: 8, reps: 10, seconds: null });
  assert.deepEqual(curl.points.map((p) => [p.date, p.sets, p.reps, p.volumeKg, p.best]), [
    ['2026-11-16', 2, 22, 176, { weight: 8, reps: 12, seconds: null }],
    ['2026-12-01', 1, 8, 80, { weight: 10, reps: 8, seconds: null }],
    ['2026-12-08', 2, 17, 170, { weight: 10, reps: 9, seconds: null }],
  ]);

  // bodyweight: no weight, the progression is in reps
  const pull = s.exercises[1];
  assert.deepEqual(pull.points.map((p) => [p.date, p.best?.weight, p.best?.reps, p.volumeKg]), [
    ['2026-11-16', null, 5, 0],
    ['2026-12-01', null, 6, 0],
    ['2026-12-08', null, 6, 0],
  ]);
  assert.deepEqual(pull.previousBest, { weight: null, reps: 4, seconds: null }, 'the 20 reps before the previous period do not count');

  const plank = s.exercises[2];
  assert.deepEqual([plank.seconds, plank.best], [30, { weight: null, reps: null, seconds: 30 }]);
  const dips = s.exercises[3];
  assert.deepEqual([dips.best, dips.previousBest, dips.points[0].best], [null, null, null]);
});

test('everything starts at the first session and goes by month once the history is long', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance A', '2026-06-10', [{ ex: 'Tractions', reps: 3 }]);
  addSession(db, 'Séance A', '2026-09-02', [{ ex: 'Tractions', reps: 5 }]);
  addSession(db, 'Séance A', '2026-12-09', [{ ex: 'Tractions', reps: 7 }]);
  addSession(db, 'Séance A', '2026-12-20', [{ ex: 'Tractions', reps: 9 }]); // after `to`

  const s = statsSummary(db, 1, { to: '2026-12-12', date: '2026-12-12' });
  assert.deepEqual([s.from, s.to, s.all, s.granularity, s.previous, s.delta], ['2026-06-10', '2026-12-12', true, 'month', null, null]);
  assert.equal(s.totals.sessions, 3);
  assert.deepEqual(s.buckets.map((b) => [b.start, b.end, b.partial, b.sessions]), [
    ['2026-06-10', '2026-06-30', true, 1],
    ['2026-07-01', '2026-07-31', false, 0],
    ['2026-08-01', '2026-08-31', false, 0],
    ['2026-09-01', '2026-09-30', false, 1],
    ['2026-10-01', '2026-10-31', false, 0],
    ['2026-11-01', '2026-11-30', false, 0],
    ['2026-12-01', '2026-12-12', true, 1],
  ]);
  assert.equal(s.exercises[0].previousBest, null);
  assert.deepEqual([s.regularity.activeWeeks, s.regularity.longestStreak, s.regularity.currentStreak], [3, 1, 1]);

  // the current streak ignores the period and forgives a week that has not started yet
  addSession(db, 'Séance A', '2026-12-02', [{ ex: 'Tractions', reps: 7 }]);
  assert.equal(statsSummary(db, 1, { from: '2026-12-14', to: '2026-12-14', date: '2026-12-14' }).regularity.currentStreak, 2);
  assert.equal(statsSummary(db, 1, { from: '2026-12-21', to: '2026-12-21', date: '2026-12-21' }).regularity.currentStreak, 3, 'Sunday 20 December closes a third week');
  assert.equal(statsSummary(db, 1, { from: '2026-12-28', to: '2026-12-28', date: '2026-12-28' }).regularity.currentStreak, 0, 'a whole week missed');
});

test('a deleted exercise or workout keeps its line under its name, a renamed one stays one line', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance B', '2026-11-30', [{ ex: 'Dips', reps: 8 }, { ex: 'Développé incliné', reps: 10, weight: 12 }]);
  addSession(db, 'Séance B', '2026-12-07', [{ ex: 'Dips', reps: 9 }, { ex: 'Développé incliné', reps: 10, weight: 14 }]);
  addSession(db, 'Séance C', '2026-12-08', [{ ex: 'Squat goblet', reps: 10, weight: 14 }]);
  db.prepare("UPDATE exercises SET name = 'Dips lestés' WHERE name = 'Dips'").run();
  db.prepare("DELETE FROM exercises WHERE name = 'Développé incliné'").run();
  db.prepare("UPDATE workouts SET name = 'Poussée' WHERE name = 'Séance B'").run();
  db.prepare("DELETE FROM workouts WHERE name = 'Séance C'").run();
  const s = statsSummary(db, 1, { from: '2026-11-30', to: '2026-12-13' });
  assert.deepEqual(s.exercises.map((e) => [e.name, e.exerciseId === null, e.points.length]), [
    ['Dips lestés', false, 2],
    ['Développé incliné', true, 2],
    ['Squat goblet', false, 1],
  ]);
  assert.deepEqual(s.workouts.map((w) => [w.name, w.workoutId === null, w.sessions]), [
    ['Poussée', false, 2],
    ['Séance C', true, 1],
  ]);
});

test('the stats change nothing in the database', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance A', '2026-12-07', [{ ex: 'Tractions', reps: 4 }]);
  const changes = () => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
  const n = changes();
  statsSummary(db, 1, { to: '2026-12-07' });
  statsSummary(db, 1, { from: '2026-11-01', to: '2026-12-07' });
  assert.equal(changes(), n);
});

/** A second member with one session of 5 sets, the given day. */
function addOtherMember(db: Db, date: string): void {
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 's2', 'Deux', 0, 0)").run();
  const start = Date.parse(`${date}T18:00:00Z`);
  const id = Number(
    db.prepare('INSERT INTO sessions (user_id, workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (2, NULL, ?, ?, ?, ?, 100)')
      .run('Autre', date, start, start + 60_000).lastInsertRowid,
  );
  const ins = db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, NULL, ?, ?, 10, NULL, 20)');
  for (let i = 0; i < 5; i++) ins.run(id, 'Autre exo', i);
}

test('stats only count the member\'s own sessions', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance A', '2026-12-08', [{ ex: 'Tractions', reps: 5 }, { ex: 'Tractions', reps: 5 }]);
  const opts = { from: '2026-12-07', to: '2026-12-13', date: '2026-12-13' };
  const before = statsSummary(db, 1, opts);
  addOtherMember(db, '2026-12-08');
  assert.deepEqual(statsSummary(db, 1, opts), before);
  const two = statsSummary(db, 2, opts);
  assert.equal(two.totals.sessions, 1);
  assert.equal(two.totals.sets, 5);
  assert.equal(two.regularity.plannedPerWeek, 0);
  assert.equal(statsSummary(db, 2, { to: '2026-12-13' }).totals.sessions, 1);
});

test('own stats: the exercises where the body is lifted carry the body weight of each session', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance A', '2026-11-16', [{ ex: 'Tractions', reps: 5 }, { ex: 'Curl haltères debout', reps: 10, weight: 8 }]);
  addSession(db, 'Séance A', '2026-11-24', [{ ex: 'Tractions', reps: 5, weight: 5 }, { ex: 'Pompes', reps: 12 }]);
  addSession(db, 'Séance A', '2026-12-08', [{ ex: 'Tractions', reps: 6, weight: 5 }, { ex: 'Dips', reps: 8 }]);
  const range = { from: '2026-11-16', to: '2026-12-13', date: '2026-12-13' };
  const before = statsSummary(db, 1, range);

  // no body weight noted: nothing changes, even on one's own stats
  assert.deepEqual(statsSummary(db, 1, { ...range, own: true }), before);

  const ins = db.prepare("INSERT INTO body_weights (user_id, local_date, kg, source, created_at) VALUES (1, ?, ?, 'manual', 0)");
  ins.run('2026-11-20', 73);
  ins.run('2026-12-08', 72.4);
  const own = statsSummary(db, 1, { ...range, own: true });
  const pull = own.exercises.find((e) => e.name === 'Tractions')!;
  assert.equal(pull.bodyLoad, true);
  // 16 November is before the first value: the earliest after; then the latest on or before the day
  assert.deepEqual(pull.points.map((p) => [p.date, p.bodyKg, p.best]), [
    ['2026-11-16', 73, { weight: null, reps: 5, seconds: null }],
    ['2026-11-24', 73, { weight: 5, reps: 5, seconds: null }],
    ['2026-12-08', 72.4, { weight: 5, reps: 6, seconds: null }],
  ]);
  assert.equal(own.exercises.find((e) => e.name === 'Dips')!.bodyLoad, true);
  // push-ups and weighted exercises are left alone
  for (const name of ['Pompes', 'Curl haltères debout']) {
    const e = own.exercises.find((x) => x.name === name)!;
    assert.equal(e.bodyLoad, undefined, name);
    assert.equal(e.points.every((p) => p.bodyKg === undefined), true, name);
  }
  // totals, volume and bests are untouched
  const strip = (s: typeof own) => ({ ...s, exercises: s.exercises.map(({ bodyLoad: _b, ...e }) => ({ ...e, points: e.points.map(({ bodyKg: _k, ...p }) => p) })) });
  assert.deepEqual(strip(own), strip(before));
  // someone else's page (no `own`): no trace of the body weight
  const other = statsSummary(db, 1, range);
  assert.deepEqual(other, before);
  assert.equal(JSON.stringify(other).includes('bodyKg'), false);
});
