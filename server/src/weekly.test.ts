import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.ts';
import { compareSets, delta, isValidDate, weekBounds, weeklySummary } from './weekly.ts';

type Db = ReturnType<typeof openDb>;
type SetIn = { ex: string; reps?: number; seconds?: number; weight?: number; springs?: number };

const exId = (db: Db, name: string) => (db.prepare('SELECT id FROM exercises WHERE name = ?').get(name) as { id: number }).id;

/** Stores a session straight in the database: 30 min, 50 XP + 10 per set. */
function addSession(db: Db, workout: string, date: string, sets: SetIn[]): number {
  const w = db.prepare('SELECT id FROM workouts WHERE name = ?').get(workout) as { id: number };
  const start = Date.parse(`${date}T18:00:00Z`);
  const id = Number(
    db.prepare('INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, ?, ?, ?, ?, ?)')
      .run(w.id, workout, date, start, start + 30 * 60_000, 50 + 10 * sets.length).lastInsertRowid,
  );
  const ins = db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight, springs) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  sets.forEach((s, i) => ins.run(id, exId(db, s.ex), s.ex, i, s.reps ?? null, s.seconds ?? null, s.weight ?? null, s.springs ?? null));
  return id;
}

test('the week runs from Monday to Sunday, whatever the day requested', () => {
  assert.deepEqual(weekBounds('2026-12-07'), { start: '2026-12-07', end: '2026-12-13' }); // Monday
  assert.deepEqual(weekBounds('2026-12-13'), { start: '2026-12-07', end: '2026-12-13' }); // Sunday
  assert.deepEqual(weekBounds('2027-01-01'), { start: '2026-12-28', end: '2027-01-03' }); // straddling two years
  assert.equal(isValidDate('2026-12-07'), true);
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('7/12/2026'), false);
  assert.equal(isValidDate(undefined), false);
});

test('deltas: absolute and percentage, no percentage when starting from zero', () => {
  assert.deepEqual(delta(120, 100), { abs: 20, pct: 20 });
  assert.deepEqual(delta(90, 120), { abs: -30, pct: -25 });
  assert.deepEqual(delta(5, 0), { abs: 5, pct: null });
  assert.deepEqual(delta(0, 0), { abs: 0, pct: null });
});

test('best set: weight first, then repetitions, then duration', () => {
  assert.ok(compareSets({ weight: 12, reps: 8, seconds: null }, { weight: 10, reps: 12, seconds: null }) > 0);
  assert.ok(compareSets({ weight: 10, reps: 11, seconds: null }, { weight: 10, reps: 12, seconds: null }) < 0);
  assert.ok(compareSets({ weight: null, reps: null, seconds: 50 }, { weight: null, reps: null, seconds: 45 }) > 0);
  assert.equal(compareSets({ weight: null, reps: 5, seconds: null }, { weight: null, reps: 5, seconds: null }), 0);
});

test('a week without a session gives an empty review, with the sessions planned in the schedule', () => {
  const db = openDb(':memory:');
  const b = weeklySummary(db, 1, '2026-12-09');
  assert.equal(b.date, '2026-12-09');
  assert.deepEqual([b.week.start, b.week.end, b.previous.start, b.previous.end], ['2026-12-07', '2026-12-13', '2026-11-30', '2026-12-06']);
  assert.equal(b.week.sessionsDone, 0);
  assert.equal(b.week.sessionsPlanned, 6, 'planning semé : 6 jours sur 7');
  assert.deepEqual(b.week.totals, { sets: 0, reps: 0, seconds: 0, volumeKg: 0, durationSeconds: 0 });
  assert.deepEqual(b.delta.volumeKg, { abs: 0, pct: null });
  assert.deepEqual(b.exercises, []);
  assert.deepEqual(b.records, []);
  assert.throws(() => weeklySummary(db, 1, '2026-13-40'), RangeError);
});

test('full review: totals, deltas, trends per exercise and records', () => {
  const db = openDb(':memory:');
  // long before: the reference for the records
  addSession(db, 'Séance A', '2026-11-16', [
    { ex: 'Tractions', reps: 5 },
    { ex: 'Curl haltères debout', reps: 12, weight: 8 },
    { ex: 'Roue abdominale', reps: 9 },
  ]);
  // previous week (30 Nov → 6 Dec)
  addSession(db, 'Séance A', '2026-11-30', [
    { ex: 'Tractions', reps: 4 },
    { ex: 'Tractions', reps: 3 },
    { ex: 'Curl haltères debout', reps: 10, weight: 8 },
    { ex: 'Curl haltères debout', reps: 9, weight: 8 },
    { ex: 'Roue abdominale', reps: 8 },
    { ex: 'Oiseau buste penché', reps: 12, weight: 4 },
  ]);
  addSession(db, 'Séance B', '2026-12-06', [
    { ex: 'Gainage long levier', seconds: 30 },
    { ex: 'Gainage long levier', seconds: 25 },
    { ex: 'Dips', reps: 8 },
  ]);
  // requested week (7 → 13 Dec)
  addSession(db, 'Séance A', '2026-12-07', [
    { ex: 'Tractions', reps: 4 },
    { ex: 'Tractions', reps: 4 },
    { ex: 'Curl haltères debout', reps: 8, weight: 10 },
    { ex: 'Curl haltères debout', reps: 8, weight: 10 },
    { ex: 'Roue abdominale', reps: 7 },
    { ex: 'Curl marteau', reps: 10, weight: 7.5 },
  ]);
  addSession(db, 'Séance B', '2026-12-13', [
    { ex: 'Gainage long levier', seconds: 40 },
    { ex: 'Gainage long levier', seconds: 35 },
    { ex: 'Dips', reps: 0 }, // failed set: counted, but never a "best set"
  ]);
  // following week: must not count
  addSession(db, 'Séance A', '2026-12-14', [{ ex: 'Tractions', reps: 9 }]);

  const b = weeklySummary(db, 1, '2026-12-10');

  assert.equal(b.week.sessionsDone, 2);
  assert.deepEqual(b.week.sessions.map((s) => [s.workoutName, s.date, s.durationSeconds, s.xp, s.setsDone]), [
    ['Séance A', '2026-12-07', 1800, 110, 6],
    ['Séance B', '2026-12-13', 1800, 80, 3],
  ]);
  assert.equal(b.week.xp, 190);
  // volume = 8×10 + 8×10 + 10×7.5; pull-ups, the wheel and the plank have none
  assert.deepEqual(b.week.totals, { sets: 9, reps: 41, seconds: 75, volumeKg: 235, durationSeconds: 3600 });
  assert.deepEqual(b.previous.totals, { sets: 9, reps: 54, seconds: 55, volumeKg: 200, durationSeconds: 3600 });
  assert.deepEqual(b.delta.sessionsDone, { abs: 0, pct: 0 });
  assert.deepEqual(b.delta.volumeKg, { abs: 35, pct: 17.5 });
  assert.deepEqual(b.delta.reps, { abs: -13, pct: -24.1 });
  assert.deepEqual(b.delta.seconds, { abs: 20, pct: 36.4 });

  const by = Object.fromEntries(b.exercises.map((e) => [e.name, e]));
  assert.deepEqual(Object.fromEntries(b.exercises.map((e) => [e.name, e.tendance])), {
    'Tractions': 'stable',
    'Curl haltères debout': 'progression',
    'Gainage long levier': 'progression',
    'Curl marteau': 'nouveau',
    'Roue abdominale': 'recul',
    'Dips': 'recul',
    'Oiseau buste penché': 'absent',
  });
  assert.deepEqual(b.exercises.map((e) => e.tendance), ['progression', 'progression', 'nouveau', 'stable', 'recul', 'recul', 'absent'], 'triés par tendance');

  const curl = by['Curl haltères debout'];
  assert.equal(curl.kind, 'charge');
  assert.equal(curl.exerciseId, exId(db, 'Curl haltères debout'));
  assert.deepEqual(curl.week, { sets: 2, reps: 16, seconds: 0, volumeKg: 160, best: { weight: 10, reps: 8, seconds: null } });
  assert.deepEqual(curl.previous, { sets: 2, reps: 19, seconds: 0, volumeKg: 152, best: { weight: 8, reps: 10, seconds: null } });
  assert.deepEqual(curl.delta!.volumeKg, { abs: 8, pct: 5.3 });
  assert.deepEqual(curl.delta!.bestWeight, { abs: 2, pct: 25 });
  assert.deepEqual(curl.delta!.bestReps, { abs: -2, pct: -20 });

  const pull = by['Tractions'];
  assert.equal(pull.kind, 'reps');
  assert.deepEqual(pull.week, { sets: 2, reps: 8, seconds: 0, volumeKg: 0, best: { weight: null, reps: 4, seconds: null } });
  assert.deepEqual(pull.delta!.reps, { abs: 1, pct: 14.3 });
  assert.deepEqual(pull.delta!.volumeKg, { abs: 0, pct: null });

  const plank = by['Gainage long levier'];
  assert.equal(plank.kind, 'temps');
  assert.deepEqual(plank.week, { sets: 2, reps: 0, seconds: 75, volumeKg: 0, best: { weight: null, reps: null, seconds: 40 } });
  assert.deepEqual(plank.delta!.bestSeconds, { abs: 10, pct: 33.3 });

  assert.equal(by['Dips'].week!.best, null);
  assert.deepEqual([by['Curl marteau'].previous, by['Curl marteau'].delta], [null, null]);
  assert.deepEqual([by['Oiseau buste penché'].week, by['Oiseau buste penché'].delta], [null, null]);

  // records: the curl (10 kg against 8) and the plank (40 s against 30); not the pull-ups (5 already done),
  // nor the hammer curl (no history before the week)
  assert.deepEqual(b.records, [
    { exerciseId: curl.exerciseId, name: 'Curl haltères debout', date: '2026-12-07', best: { weight: 10, reps: 8, seconds: null }, previousBest: { weight: 8, reps: 12, seconds: null } },
    { exerciseId: plank.exerciseId, name: 'Gainage long levier', date: '2026-12-13', best: { weight: null, reps: null, seconds: 40 }, previousBest: { weight: null, reps: null, seconds: 30 } },
  ]);
});

test('a deleted exercise stays in the review under its name, a renamed exercise keeps a single line', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance B', '2026-11-30', [{ ex: 'Dips', reps: 8 }, { ex: 'Développé incliné', reps: 10, weight: 12 }]);
  addSession(db, 'Séance B', '2026-12-07', [{ ex: 'Dips', reps: 9 }, { ex: 'Développé incliné', reps: 10, weight: 14 }]);
  db.prepare("UPDATE exercises SET name = 'Dips lestés' WHERE name = 'Dips'").run();
  db.prepare("DELETE FROM exercises WHERE name = 'Développé incliné'").run();
  const b = weeklySummary(db, 1, '2026-12-07');
  assert.deepEqual(b.exercises.map((e) => [e.name, e.exerciseId === null, e.tendance]), [
    ['Dips lestés', false, 'progression'],
    ['Développé incliné', true, 'progression'],
  ]);
});

test('the review changes nothing in the database', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance A', '2026-12-07', [{ ex: 'Tractions', reps: 4 }]);
  const before = (db.prepare('PRAGMA data_version').get() as { data_version: number }).data_version;
  const changes = () => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
  const n = changes();
  weeklySummary(db, 1, '2026-12-07');
  assert.equal(changes(), n);
  assert.equal((db.prepare('PRAGMA data_version').get() as { data_version: number }).data_version, before);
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

test('the weekly review only counts the member\'s own sessions', () => {
  const db = openDb(':memory:');
  addSession(db, 'Séance A', '2026-12-08', [{ ex: 'Tractions', reps: 5 }, { ex: 'Tractions', reps: 5 }]);
  const before = weeklySummary(db, 1, '2026-12-09');
  addOtherMember(db, '2026-12-08');
  assert.deepEqual(weeklySummary(db, 1, '2026-12-09'), before);
  const two = weeklySummary(db, 2, '2026-12-09');
  assert.equal(two.week.sessionsDone, 1);
  assert.equal(two.week.totals.sets, 5);
  assert.equal(two.week.sessionsPlanned, 0);
});

// ---- Pilates and the bike ----
const nameOf = (db: Db, slug: string) => (db.prepare('SELECT name FROM exercises WHERE slug = ?').get(slug) as { name: string }).name;

test('the week\'s volume ignores springs', () => {
  const db = openDb(':memory:');
  const footwork = nameOf(db, 'reformer-footwork-heels');
  addSession(db, 'Séance A', '2026-12-08', [
    { ex: 'Curl haltères debout', reps: 10, weight: 10 },
    { ex: footwork, reps: 8, springs: 3 },
    { ex: footwork, reps: 8, springs: 3 },
  ]);
  const b = weeklySummary(db, 1, '2026-12-09');
  assert.equal(b.week.totals.volumeKg, 100);
  assert.equal(b.week.totals.reps, 26);
  const fw = b.exercises.find((e) => e.name === footwork)!;
  assert.equal(fw.week!.volumeKg, 0);
  assert.equal(fw.kind, 'reps');
});

test('a best set with springs carries them, a strength one has no springs key', () => {
  const db = openDb(':memory:');
  const footwork = nameOf(db, 'reformer-footwork-heels');
  addSession(db, 'Séance A', '2026-12-08', [
    { ex: 'Curl haltères debout', reps: 10, weight: 10 },
    { ex: 'Tractions', reps: 6 },
    { ex: footwork, reps: 8, springs: 3 },
    { ex: footwork, reps: 10, springs: 2 },
  ]);
  const b = weeklySummary(db, 1, '2026-12-09');
  const best = (name: string) => b.exercises.find((e) => e.name === name)!.week!.best!;
  // springs never decide the best set: the repetitions do
  assert.deepEqual(best(footwork), { weight: null, reps: 10, seconds: null, springs: 2 });
  assert.ok(!('springs' in best('Curl haltères debout')));
  assert.ok(!('springs' in best('Tractions')));
  assert.deepEqual(compareSets({ weight: null, reps: 8, seconds: null, springs: 1 }, { weight: null, reps: 8, seconds: null, springs: 4 }), 0);
});

test('each exercise says its discipline', () => {
  const db = openDb(':memory:');
  const footwork = nameOf(db, 'reformer-footwork-heels');
  const bike = nameOf(db, 'exercise-bike');
  addSession(db, 'Séance A', '2026-12-08', [
    { ex: 'Tractions', reps: 6 },
    { ex: footwork, reps: 8, springs: 3 },
    { ex: bike, seconds: 1200 },
  ]);
  // a set whose exercise was deleted since reads as strength
  db.prepare("UPDATE session_sets SET exercise_id = NULL, exercise_name = 'Ancien exo' WHERE exercise_name = 'Tractions'").run();
  const b = weeklySummary(db, 1, '2026-12-09');
  assert.deepEqual(Object.fromEntries(b.exercises.map((e) => [e.name, e.discipline])), { 'Ancien exo': 'strength', [footwork]: 'pilates', [bike]: 'cardio' });
});

test('the week\'s records count strength only: more reps on Pilates or a longer ride is never one', () => {
  const db = openDb(':memory:');
  const footwork = nameOf(db, 'reformer-footwork-heels');
  const bike = nameOf(db, 'exercise-bike');
  addSession(db, 'Séance A', '2026-11-30', [{ ex: 'Tractions', reps: 5 }, { ex: footwork, reps: 8, springs: 3 }, { ex: bike, seconds: 1200 }]);
  addSession(db, 'Séance A', '2026-12-08', [{ ex: 'Tractions', reps: 6 }, { ex: footwork, reps: 10, springs: 2 }, { ex: bike, seconds: 1800 }]);
  const b = weeklySummary(db, 1, '2026-12-09');
  assert.deepEqual(b.records.map((r) => r.name), ['Tractions']);
});

test('« Temps tenu » counts holds only, never the bike\'s minutes', () => {
  const db = openDb(':memory:');
  const bike = nameOf(db, 'exercise-bike');
  addSession(db, 'Séance A', '2026-12-08', [{ ex: 'Gainage', seconds: 45 }, { ex: bike, seconds: 1200 }]);
  const b = weeklySummary(db, 1, '2026-12-09');
  assert.equal(b.week.totals.seconds, 45);
  assert.equal(b.week.totals.sets, 2);
  // the bike keeps its own duration on its line
  assert.equal(b.exercises.find((e) => e.name === bike)!.week!.seconds, 1200);
});

test('Pilates and the bike never get a trend: more reps or a longer ride is neither progress nor a step back', () => {
  const db = openDb(':memory:');
  const footwork = nameOf(db, 'reformer-footwork-heels');
  const bike = nameOf(db, 'exercise-bike');
  addSession(db, 'Séance A', '2026-11-30', [{ ex: 'Tractions', reps: 5 }, { ex: footwork, reps: 8, springs: 3 }, { ex: bike, seconds: 1800 }]);
  addSession(db, 'Séance A', '2026-12-08', [{ ex: 'Tractions', reps: 6 }, { ex: footwork, reps: 10, springs: 2 }, { ex: bike, seconds: 1200 }]);
  const b = weeklySummary(db, 1, '2026-12-09');
  assert.deepEqual(Object.fromEntries(b.exercises.map((e) => [e.name, e.tendance])), { Tractions: 'progression', [footwork]: 'stable', [bike]: 'stable' });
  // new and missed stay facts
  const one = weeklySummary(db, 1, '2026-12-01');
  assert.equal(one.exercises.find((e) => e.name === footwork)!.tendance, 'nouveau');
});
