import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.ts';
import { exerciseDetail, exerciseRef, historySummary } from './context.ts';

type Db = ReturnType<typeof openDb>;

const slugId = (db: Db, slug: string) => (db.prepare('SELECT id FROM exercises WHERE slug = ?').get(slug) as { id: number }).id;

function addSession(db: Db, userId: number, date: string, sets: { exerciseId: number; name: string; reps?: number; seconds?: number; weight?: number; springs?: number }[]) {
  const start = Date.parse(`${date}T18:00:00Z`);
  const id = Number(db.prepare('INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (NULL, ?, ?, ?, ?, 50, ?)')
    .run('Séance', date, start, start + 1_800_000, userId).lastInsertRowid);
  const ins = db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight, springs) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  sets.forEach((s, i) => ins.run(id, s.exerciseId, s.name, i, s.reps ?? null, s.seconds ?? null, s.weight ?? null, s.springs ?? null));
}

test('no session in the last 8 weeks: null', () => {
  const db = openDb(':memory:');
  assert.equal(historySummary(db, 1, '2026-12-14'), null);
  addSession(db, 1, '2026-10-20', [{ exerciseId: slugId(db, 'push-up'), name: 'x', reps: 5 }]); // 9 weeks back
  assert.equal(historySummary(db, 1, '2026-12-14'), null);
});

test('8 weeks, oldest first, the current one included; refs are slugs or own-<id>', () => {
  const db = openDb(':memory:');
  const own = Number(db.prepare("INSERT INTO exercises (name, mode, created_at, user_id) VALUES ('Mon mouvement', 'reps', 0, 1)").run().lastInsertRowid);
  const push = slugId(db, 'push-up');
  addSession(db, 1, '2026-10-27', [{ exerciseId: push, name: 'Pompes', reps: 10 }]); // Tuesday of the oldest week
  addSession(db, 1, '2026-12-14', [{ exerciseId: push, name: 'Pompes', reps: 12 }, { exerciseId: push, name: 'Pompes', reps: 8 }, { exerciseId: own, name: 'Mon mouvement', reps: 5, weight: 20 }]);
  addSession(db, 1, '2026-12-15', [{ exerciseId: push, name: 'Pompes', reps: 15 }]); // later the same week
  const h = historySummary(db, 1, '2026-12-14')!;
  assert.equal(h.length, 8);
  assert.equal(h[0].start, '2026-10-26');
  assert.equal(h[7].start, '2026-12-14');
  assert.deepEqual(h[0], { start: '2026-10-26', sessions: 1, sets: 1, volumeKg: 0, exercises: [{ ref: 'push-up', name: h[0].exercises[0].name, bestSet: { weight: null, reps: 10, seconds: null }, sessions: 1 }] });
  assert.deepEqual(h[3], { start: '2026-11-16', sessions: 0, sets: 0, volumeKg: 0, exercises: [] });
  const last = h[7];
  assert.equal(last.sessions, 2);
  assert.equal(last.sets, 4);
  assert.equal(last.volumeKg, 100);
  const byRef = Object.fromEntries(last.exercises.map((e) => [e.ref, e]));
  assert.equal(byRef['push-up'].sessions, 2);
  assert.deepEqual(byRef['push-up'].bestSet, { weight: null, reps: 15, seconds: null });
  assert.equal(byRef[`own-${own}`].name, 'Mon mouvement');
  assert.deepEqual(byRef[`own-${own}`].bestSet, { weight: 20, reps: 5, seconds: null });
});

test("another member's sessions are not read", () => {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users (id, name, created_at) VALUES (2, 'Autre', 0)").run();
  addSession(db, 2, '2026-12-14', [{ exerciseId: slugId(db, 'push-up'), name: 'Pompes', reps: 9 }]);
  assert.equal(historySummary(db, 1, '2026-12-14'), null);
  assert.equal(historySummary(db, 2, '2026-12-14')!.length, 8);
});

test('exerciseRef: the slug, else own-<id>', () => {
  assert.equal(exerciseRef({ id: 5, slug: 'push-up' }), 'push-up');
  assert.equal(exerciseRef({ id: 5, slug: null }), 'own-5');
});

test('exerciseDetail: strength keeps its keys, Pilates reads springs, the bike minutes, each with its discipline', () => {
  const db = openDb(':memory:');
  addSession(db, 1, '2026-12-14', [
    { exerciseId: slugId(db, 'push-up'), name: 'Pompes', reps: 12, weight: 10 },
    { exerciseId: slugId(db, 'reformer-footwork-heels'), name: 'Footwork talons', reps: 10, springs: 3 },
    { exerciseId: slugId(db, 'reformer-hundred'), name: 'Le hundred', seconds: 60, springs: 2 },
    { exerciseId: slugId(db, 'exercise-bike'), name: 'Vélo', seconds: 1200 },
  ]);
  const d = exerciseDetail(db, 1, '2026-12-14');
  assert.deepEqual(d, [
    { ref: 'push-up', name: 'Pompes', sessions: [{ date: '2026-12-14', sets: [{ reps: 12, seconds: null, weight: 10 }] }] },
    { ref: 'reformer-footwork-heels', name: 'Footwork talons', discipline: 'pilates', sessions: [{ date: '2026-12-14', sets: [{ reps: 10, seconds: null, springs: 3 }] }] },
    { ref: 'reformer-hundred', name: 'Le hundred', discipline: 'pilates', sessions: [{ date: '2026-12-14', sets: [{ reps: null, seconds: 60, springs: 2 }] }] },
    { ref: 'exercise-bike', name: 'Vélo', discipline: 'cardio', sessions: [{ date: '2026-12-14', sets: [{ minutes: 20 }] }] },
  ]);
});
