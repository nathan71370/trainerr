import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DatabaseSync } from 'node:sqlite';
import { openDb } from './db.ts';
import { sessionRecords } from './records.ts';

type SetIn = { ex: number; reps?: number; weight?: number; seconds?: number };

/** A database with two members and two exercises of the catalogue. */
function fixture() {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'demo-b', 'Bob', 0, 1)").run();
  const [a, b] = (db.prepare('SELECT id FROM exercises WHERE builtin = 1 ORDER BY id LIMIT 2').all() as { id: number }[]).map((r) => r.id);
  return { db, a, b };
}

/** Saves a finished session directly; returns its id. */
function addSession(db: DatabaseSync, userId: number, finishedAt: number, sets: SetIn[]): number {
  const id = Number(
    db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (NULL, 'Séance', '2026-11-06', ?, ?, 50, ?)")
      .run(finishedAt - 1000, finishedAt, userId).lastInsertRowid,
  );
  const ins = db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, ?, ?, ?, ?, ?, ?)');
  sets.forEach((s, i) => ins.run(id, s.ex, `Exercice ${s.ex}`, i, s.reps ?? null, s.seconds ?? null, s.weight ?? null));
  return id;
}

test('the first session ever has no record', () => {
  const { db, a } = fixture();
  const id = addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  assert.equal(sessionRecords(db, id), 0);
});

test('a heavier weight is a record', () => {
  const { db, a } = fixture();
  addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: a, reps: 5, weight: 22.5 }]);
  assert.equal(sessionRecords(db, id), 1);
});

test('more repetitions at the same weight is a record', () => {
  const { db, a } = fixture();
  addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: a, reps: 9, weight: 20 }]);
  assert.equal(sessionRecords(db, id), 1);
});

test('a longer hold on a timed exercise is a record', () => {
  const { db, a } = fixture();
  addSession(db, 1, 1_000_000, [{ ex: a, seconds: 40 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: a, seconds: 45 }]);
  assert.equal(sessionRecords(db, id), 1);
});

test('equalling the best set is not a record', () => {
  const { db, a } = fixture();
  addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: a, reps: 8, weight: 20 }, { ex: a, reps: 6, weight: 20 }]);
  assert.equal(sessionRecords(db, id), 0);
});

test('another member’s better set does not count', () => {
  const { db, a } = fixture();
  addSession(db, 2, 500_000, [{ ex: a, reps: 10, weight: 100 }]);
  const first = addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  const second = addSession(db, 1, 2_000_000, [{ ex: a, reps: 8, weight: 25 }]);
  assert.equal(sessionRecords(db, first), 0, 'still the member’s first session');
  assert.equal(sessionRecords(db, second), 1);
});

test('two exercises beaten make two records, a set left undone counts for nothing', () => {
  const { db, a, b } = fixture();
  addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }, { ex: b, reps: 10 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: a, reps: 8, weight: 25 }, { ex: b, reps: 12 }, { ex: b, reps: 0, weight: 50 }]);
  assert.equal(sessionRecords(db, id), 2);
});

test('only the sessions finished earlier count, whatever the order they were saved in (then by id)', () => {
  const { db, a } = fixture();
  addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  const later = addSession(db, 1, 3_000_000, [{ ex: a, reps: 8, weight: 30 }]);
  // saved after, finished before `later`: only the 20 kg counts
  const late = addSession(db, 1, 2_000_000, [{ ex: a, reps: 8, weight: 25 }]);
  assert.equal(sessionRecords(db, late), 1);
  assert.equal(sessionRecords(db, later), 1);
  // same finished_at: the lower id is the earlier one
  const tieA = addSession(db, 1, 4_000_000, [{ ex: a, reps: 8, weight: 35 }]);
  const tieB = addSession(db, 1, 4_000_000, [{ ex: a, reps: 8, weight: 40 }]);
  assert.equal(sessionRecords(db, tieA), 1);
  assert.equal(sessionRecords(db, tieB), 1);
  const tieC = addSession(db, 1, 4_000_000, [{ ex: a, reps: 8, weight: 38 }]);
  assert.equal(sessionRecords(db, tieC), 0, 'tieB (lower id) already lifted 40');
});

test('an unknown session has no record', () => {
  const { db } = fixture();
  assert.equal(sessionRecords(db, 9999), 0);
});

test('migration: a database without the records column gets it, backfilled chronologically, once', () => {
  const { db, a, b } = fixture();
  const s1 = addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  const s2 = addSession(db, 2, 1_500_000, [{ ex: a, reps: 8, weight: 80 }]);
  const s3 = addSession(db, 1, 3_000_000, [{ ex: a, reps: 8, weight: 22 }, { ex: b, reps: 10 }]);
  const s4 = addSession(db, 1, 2_000_000, [{ ex: a, reps: 9, weight: 20 }, { ex: b, reps: 8 }]); // saved late
  const s5 = addSession(db, 1, 4_000_000, [{ ex: a, reps: 9, weight: 22 }, { ex: b, reps: 12 }]);
  // back to the state before the feed release
  db.exec('ALTER TABLE sessions DROP COLUMN records');
  db.prepare("DELETE FROM settings WHERE key = 'migrated:session-records'").run();

  openDb(db);
  const cols = (db.prepare('PRAGMA table_info(sessions)').all() as { name: string }[]).map((c) => c.name);
  assert.ok(cols.includes('records'));
  const stored = () => (db.prepare('SELECT id, records FROM sessions ORDER BY id').all() as { id: number; records: number }[]).map((r) => [r.id, r.records]);
  assert.deepEqual(stored(), [[s1, 0], [s2, 0], [s3, 2], [s4, 1], [s5, 2]]);
  assert.deepEqual(stored(), [s1, s2, s3, s4, s5].map((id) => [id, sessionRecords(db, id)]));

  // second start: nothing is recomputed (the marker is set), nothing fails
  db.prepare('UPDATE sessions SET records = 7 WHERE id = ?').run(s5);
  openDb(db);
  assert.equal((db.prepare('SELECT records FROM sessions WHERE id = ?').get(s5) as { records: number }).records, 7);
  assert.ok(db.prepare("SELECT 1 FROM settings WHERE key = 'migrated:session-records'").get());
});

test('a fresh database has the column and the migration marked as done', () => {
  const { db } = fixture();
  assert.ok((db.prepare('PRAGMA table_info(sessions)').all() as { name: string }[]).some((c) => c.name === 'records'));
  assert.ok(db.prepare("SELECT 1 FROM settings WHERE key = 'migrated:session-records'").get());
});

const bySlug = (db: DatabaseSync, slug: string) => (db.prepare('SELECT id FROM exercises WHERE slug = ?').get(slug) as { id: number }).id;

test('more reps on a Pilates exercise is not a record', () => {
  const { db } = fixture();
  const footwork = bySlug(db, 'reformer-footwork-heels');
  const bike = bySlug(db, 'exercise-bike');
  addSession(db, 1, 1_000_000, [{ ex: footwork, reps: 8 }, { ex: bike, seconds: 1200 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: footwork, reps: 10 }, { ex: bike, seconds: 1800 }]);
  assert.equal(sessionRecords(db, id), 0);
});

test('a mixed session counts its strength record only', () => {
  const { db, a } = fixture();
  const footwork = bySlug(db, 'reformer-footwork-heels');
  addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }, { ex: footwork, reps: 8 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: a, reps: 9, weight: 20 }, { ex: footwork, reps: 10 }]);
  assert.equal(sessionRecords(db, id), 1);
});

test('a set whose exercise was deleted since still counts as strength', () => {
  const { db, a } = fixture();
  addSession(db, 1, 1_000_000, [{ ex: a, reps: 8, weight: 20 }]);
  const id = addSession(db, 1, 2_000_000, [{ ex: a, reps: 9, weight: 20 }]);
  db.prepare("UPDATE session_sets SET exercise_id = NULL, exercise_name = 'Ancien exo'").run();
  assert.equal(sessionRecords(db, id), 1);
});
