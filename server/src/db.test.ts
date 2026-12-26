import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { getSetting, getUserSetting, openDb, setUserSetting } from './db.ts';
import { SEED_EXERCISES } from './seed.ts';

/** Schema of the last release before accounts. */
const PRE_ACCOUNTS_SCHEMA = `
  CREATE TABLE exercises (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, muscles TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT 'reps',
    weighted INTEGER NOT NULL DEFAULT 0, unilateral INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '',
    media TEXT, anim TEXT, builtin INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  );
  CREATE TABLE workouts (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', warmup TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  );
  CREATE TABLE workout_items (
    id INTEGER PRIMARY KEY, workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE, position INTEGER NOT NULL,
    sets INTEGER NOT NULL, target_min INTEGER, target_max INTEGER, weight REAL
  );
  CREATE TABLE schedule (
    weekday INTEGER PRIMARY KEY CHECK (weekday BETWEEN 0 AND 6),
    workout_id INTEGER REFERENCES workouts(id) ON DELETE SET NULL
  );
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE sessions (
    id INTEGER PRIMARY KEY, workout_id INTEGER REFERENCES workouts(id) ON DELETE SET NULL, workout_name TEXT NOT NULL,
    local_date TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER NOT NULL, xp INTEGER NOT NULL,
    garmin_activity_id TEXT, garmin_sets_ok INTEGER NOT NULL DEFAULT 0, garmin_error TEXT
  );
  CREATE TABLE session_sets (
    id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    exercise_id INTEGER REFERENCES exercises(id) ON DELETE SET NULL, exercise_name TEXT NOT NULL,
    set_index INTEGER NOT NULL, reps INTEGER, seconds INTEGER, weight REAL, done_at INTEGER
  );
`;

function legacyDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(PRE_ACCOUNTS_SCHEMA);
  db.exec(`
    INSERT INTO exercises (id, name, builtin, created_at) VALUES (1, 'Mine', 0, 1);
    INSERT INTO workouts (id, name, created_at) VALUES (1, 'Séance A', 1);
    INSERT INTO schedule (weekday, workout_id) VALUES (0, 1);
    INSERT INTO sessions (id, workout_id, workout_name, local_date, started_at, finished_at, xp, garmin_activity_id, garmin_sets_ok) VALUES (1, 1, 'Séance A', '2026-11-06', 1, 2, 10, '987654321', 1);
    INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps) VALUES (1, 1, 'Mine', 0, 8);
    INSERT INTO settings (key, value) VALUES ('restSeconds', '120'), ('garminEmail', 'x'), ('garmin:name', 'Alex'), ('seeded', '1');
  `);
  // an unedited built-in (same text as the seed): it stays a shared catalogue exercise
  const pull = SEED_EXERCISES[0];
  db.prepare('INSERT INTO exercises (id, name, muscles, notes, anim, builtin, created_at) VALUES (2, ?, ?, ?, ?, 1, 1)').run(pull.name, pull.muscles, pull.notes, pull.anim);
  return db;
}

const one = (db: DatabaseSync, sql: string) => db.prepare(sql).get() as Record<string, unknown>;
const count = (db: DatabaseSync, table: string) => (one(db, `SELECT COUNT(*) AS n FROM ${table}`).n as number);

test('a database from before accounts is migrated to member 1', () => {
  const db = openDb(legacyDb());
  assert.equal(one(db, 'SELECT user_id FROM workouts WHERE id = 1').user_id, 1);
  assert.equal(one(db, 'SELECT user_id FROM sessions WHERE id = 1').user_id, 1);
  // the Garmin link survives: a session already sent is not sent twice
  assert.deepEqual({ ...one(db, 'SELECT garmin_activity_id, garmin_sets_ok FROM sessions WHERE id = 1') }, { garmin_activity_id: '987654321', garmin_sets_ok: 1 });
  assert.deepEqual({ ...one(db, 'SELECT user_id, weekday, workout_id FROM schedule WHERE weekday = 0') }, { user_id: 1, weekday: 0, workout_id: 1 });
  assert.equal(one(db, 'SELECT user_id FROM exercises WHERE id = 1').user_id, 1);
  assert.equal(one(db, 'SELECT user_id FROM exercises WHERE id = 2').user_id, null);
  assert.equal(getUserSetting(db, 1, 'restSeconds'), '120');
  assert.equal(getSetting(db, 'restSeconds'), undefined);
  assert.equal(getSetting(db, 'garminEmail'), 'x');
  assert.equal(getUserSetting(db, 1, 'garmin:name'), 'Alex');
  assert.equal(getSetting(db, 'garmin:name'), undefined);
  assert.equal(getSetting(db, 'seeded'), '1');
  assert.equal(count(db, 'session_sets'), 1);
  const users = db.prepare('SELECT id, oidc_sub, name FROM users').all();
  assert.deepEqual(users.map((u) => ({ ...u })), [{ id: 1, oidc_sub: null, name: 'Membre' }]);
});

test('opening twice changes nothing', () => {
  const raw = legacyDb();
  const db = openDb(raw);
  const before = ['users', 'exercises', 'workouts', 'workout_items', 'schedule', 'sessions', 'session_sets', 'settings', 'user_settings'].map((t) => count(db, t));
  setUserSetting(db, 1, 'restSeconds', '75');
  openDb(raw);
  const after = ['users', 'exercises', 'workouts', 'workout_items', 'schedule', 'sessions', 'session_sets', 'settings', 'user_settings'].map((t) => count(db, t));
  assert.deepEqual(after, before);
  assert.equal(getUserSetting(db, 1, 'restSeconds'), '75');
});

test('a Renpho link table from before classic_rows and auto_sync gets the columns, its rows kept (weekly)', () => {
  const raw = legacyDb();
  raw.exec(`CREATE TABLE renpho (
    user_id INTEGER PRIMARY KEY, login_cipher BLOB, token_cipher BLOB, connected_at INTEGER NOT NULL,
    last_sync_at INTEGER, last_try_at INTEGER, retry_after INTEGER, last_error TEXT
  ); INSERT INTO renpho (user_id, connected_at) VALUES (1, 5);`);
  const db = openDb(raw);
  assert.deepEqual({ ...one(db, 'SELECT user_id, connected_at, classic_rows, auto_sync FROM renpho') }, { user_id: 1, connected_at: 5, classic_rows: null, auto_sync: 'weekly' });
});

test('a fresh database seeds the programme for member 1 only', () => {
  const db = openDb(new DatabaseSync(':memory:'));
  assert.equal(count(db, 'users'), 1);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM workouts WHERE user_id <> 1').n, 0);
  assert.equal(count(db, 'workouts'), 3);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM schedule WHERE user_id <> 1').n, 0);
  assert.equal(count(db, 'schedule'), 7);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM exercises WHERE user_id IS NOT NULL').n, 0);
  assert.equal(getUserSetting(db, 1, 'restSeconds'), '90');
  assert.equal(getSetting(db, 'restSeconds'), undefined);
});

test('an old database gains exercises.discipline and load_kind', () => {
  const db = openDb(legacyDb());
  // a member's own exercise: strength, its load read from weighted
  assert.deepEqual({ ...one(db, 'SELECT discipline, load_kind FROM exercises WHERE id = 1') }, { discipline: 'strength', load_kind: null });
  // a built-in gets both from the catalogue
  assert.deepEqual({ ...one(db, "SELECT discipline, load_kind FROM exercises WHERE slug = 'pullup'") }, { discipline: 'strength', load_kind: 'none' });
});

test('an old database gains workout_items.springs and session_sets.springs', () => {
  const raw = legacyDb();
  raw.exec('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (1, 1, 0, 3, 8, 12, 20)');
  const db = openDb(raw);
  const names = (table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
  assert.ok(names('workout_items').includes('springs'));
  assert.ok(names('session_sets').includes('springs'));
  // the rows from before keep their values and have no springs
  assert.deepEqual({ ...one(db, 'SELECT weight, springs FROM workout_items WHERE workout_id = 1') }, { weight: 20, springs: null });
  assert.deepEqual({ ...one(db, 'SELECT reps, springs FROM session_sets WHERE session_id = 1') }, { reps: 8, springs: null });
});
