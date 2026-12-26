import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../db.ts';
import { SEED_EXERCISES } from '../seed.ts';
import { CATALOG } from './index.ts';
import { LEGACY_ENTRIES } from './entries/legacy.ts';
import { FROZEN_LEGACY_SLUGS, migrateBuiltinsToCatalog, syncCatalog } from './sync.ts';

/** Schema of the release before the catalogue (the tables the fixture fills). */
const RELEASED_SCHEMA = `
  CREATE TABLE users (id INTEGER PRIMARY KEY, oidc_sub TEXT UNIQUE, name TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE TABLE exercises (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, muscles TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT 'reps',
    weighted INTEGER NOT NULL DEFAULT 0, unilateral INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '',
    media TEXT, anim TEXT, builtin INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, user_id INTEGER REFERENCES users(id)
  );
  CREATE TABLE workouts (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', warmup TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id)
  );
  CREATE TABLE workout_items (
    id INTEGER PRIMARY KEY, workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE, position INTEGER NOT NULL,
    sets INTEGER NOT NULL, target_min INTEGER, target_max INTEGER, weight REAL
  );
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE sessions (
    id INTEGER PRIMARY KEY, workout_id INTEGER REFERENCES workouts(id) ON DELETE SET NULL, workout_name TEXT NOT NULL,
    local_date TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER NOT NULL, xp INTEGER NOT NULL,
    user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id),
    garmin_activity_id TEXT, garmin_sets_ok INTEGER NOT NULL DEFAULT 0, garmin_error TEXT
  );
  CREATE TABLE session_sets (
    id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    exercise_id INTEGER REFERENCES exercises(id) ON DELETE SET NULL, exercise_name TEXT NOT NULL,
    set_index INTEGER NOT NULL, reps INTEGER, seconds INTEGER, weight REAL, done_at INTEGER
  );
`;

/** Data migrations already run on the released database. */
const DONE = ['2026-11-09-rowing-appuye-releves', '2026-11-11-echauffement', '2026-11-12-seance-a-sans-banc', '2026-11-16-tractions-recadrees', '2026-11-26-roue-abdominale', '2026-11-29-programme-renforce'];

const ROW = {
  name: 'Rowing haltère à un bras', muscles: 'Dos, arrière d’épaule', mode: 'reps', weighted: true, unilateral: true, anim: 'row',
  notes: 'Une main appuyée sur le banc, dos plat. Tire l’haltère vers la hanche, coude près du corps, puis redescends en contrôlant. Fais les deux côtés.',
};

/** Ids as scattered as in a real database: the old row first, the seeded ones after with gaps. */
const ROW_ID = 3;
const seedId = (i: number) => 10 + i * 2;

function releasedDb(edit: (name: string) => { notes?: string; media?: string } = () => ({})): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(RELEASED_SCHEMA);
  db.exec("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (1, NULL, 'Membre', 0, 1)");
  const ins = db.prepare('INSERT INTO exercises (id, name, muscles, mode, weighted, unilateral, notes, media, anim, builtin, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, NULL)');
  ins.run(ROW_ID, ROW.name, ROW.muscles, ROW.mode, 1, 1, ROW.notes, null, ROW.anim);
  SEED_EXERCISES.forEach((e, i) => {
    const ed = edit(e.name);
    ins.run(seedId(i), e.name, e.muscles, e.mode, e.weighted ? 1 : 0, e.unilateral ? 1 : 0, ed.notes ?? e.notes, ed.media ?? null, e.anim);
  });
  db.exec(`
    INSERT INTO workouts (id, name, created_at, user_id) VALUES (1, 'Séance A', 1, 1);
    INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (1, ${seedId(0)}, 0, 3, 3, 5, NULL), (1, ${ROW_ID}, 1, 3, 8, 12, 14);
    INSERT INTO sessions (id, workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (1, 1, 'Séance A', '2026-12-01', 1, 2, 50, 1);
    INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, weight) VALUES (1, ${seedId(0)}, 'Tractions', 0, 5, NULL), (1, ${ROW_ID}, '${ROW.name}', 1, 10, 14);
    INSERT INTO settings (key, value) VALUES ('seeded', '1');
  `);
  for (const id of DONE) db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(`migrated:${id}`, '1');
  return db;
}

type Row = Record<string, unknown>;
const all = (db: DatabaseSync, sql: string, ...args: (string | number)[]) => (db.prepare(sql).all(...args) as Row[]).map((r) => ({ ...r }));
const one = (db: DatabaseSync, sql: string, ...args: (string | number)[]) => ({ ...(db.prepare(sql).get(...args) as Row) });
const exercisesOf = (db: DatabaseSync) => all(db, 'SELECT * FROM exercises ORDER BY id');

test('a database from before the catalogue keeps ids, history and items', () => {
  const raw = releasedDb();
  const itemsBefore = all(raw, 'SELECT * FROM workout_items ORDER BY id');
  const setsBefore = all(raw, 'SELECT * FROM session_sets ORDER BY id');
  const db = openDb(raw);

  const rows = all(db, 'SELECT id, name, slug, builtin, user_id FROM exercises ORDER BY id');
  assert.equal(rows.length, CATALOG.length, 'no legacy row added: every legacy entry found its row, only the new entries were inserted');
  assert.deepEqual(one(db, 'SELECT id, slug, builtin, user_id FROM exercises WHERE id = ?', ROW_ID), { id: ROW_ID, slug: 'one-arm-row', builtin: 1, user_id: null });
  SEED_EXERCISES.forEach((e, i) => {
    assert.deepEqual(one(db, 'SELECT id, name, slug, builtin, user_id FROM exercises WHERE id = ?', seedId(i)), { id: seedId(i), name: e.name, slug: e.anim, builtin: 1, user_id: null });
  });
  // the columns added since (rest, note, implement) come with their defaults
  assert.deepEqual(all(db, 'SELECT * FROM workout_items ORDER BY id'), itemsBefore.map((r) => ({ ...r, rest_seconds: null, note: '', implement: null, superset: 0, springs: null })));
  assert.deepEqual(all(db, 'SELECT * FROM session_sets ORDER BY id'), setsBefore.map((r) => ({ ...r, springs: null })));
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM (SELECT name FROM exercises WHERE builtin = 1 GROUP BY name HAVING COUNT(*) > 1)').n, 0);
  // the catalogue fields are filled in
  assert.deepEqual(
    one(db, 'SELECT muscle_group, equipment, garmin_category, garmin_name FROM exercises WHERE id = ?', ROW_ID),
    { muscle_group: 'back', equipment: JSON.stringify(['dumbbells', 'bench']), garmin_category: 'ROW', garmin_name: 'ONE_ARM_BENT_OVER_ROW' },
  );
  assert.ok(one(db, "SELECT value FROM settings WHERE key = 'migrated:catalogue-slugs'").value);
});

test('an edited built-in becomes member 1’s exercise and the catalogue entry is added next to it', () => {
  const raw = releasedDb((name) => (name === 'Dips' ? { notes: 'Mes dips à moi' } : name === 'Gainage' ? { media: '/media/plank.png' } : {}));
  const db = openDb(raw);
  const dipsId = seedId(SEED_EXERCISES.findIndex((e) => e.name === 'Dips'));
  const plankId = seedId(SEED_EXERCISES.findIndex((e) => e.name === 'Gainage'));
  assert.deepEqual(one(db, 'SELECT name, notes, slug, builtin, user_id FROM exercises WHERE id = ?', dipsId), { name: 'Dips', notes: 'Mes dips à moi', slug: null, builtin: 0, user_id: 1 });
  assert.deepEqual(one(db, 'SELECT name, media, slug, builtin, user_id FROM exercises WHERE id = ?', plankId), { name: 'Gainage', media: '/media/plank.png', slug: null, builtin: 0, user_id: 1 });
  const dips = one(db, "SELECT id, name, notes, builtin, user_id FROM exercises WHERE slug = 'dip'");
  assert.notEqual(dips.id, dipsId);
  assert.deepEqual({ ...dips, id: 0 }, { id: 0, name: 'Dips', notes: SEED_EXERCISES.find((e) => e.name === 'Dips')!.notes, builtin: 1, user_id: null });
  assert.equal(one(db, "SELECT builtin FROM exercises WHERE slug = 'plank'").builtin, 1);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM exercises').n, CATALOG.length + 2);
});

test('sync twice changes nothing', () => {
  const db = openDb(releasedDb((name) => (name === 'Dips' ? { notes: 'Mes dips à moi' } : {})));
  const before = exercisesOf(db);
  migrateBuiltinsToCatalog(db);
  syncCatalog(db);
  openDb(db);
  assert.deepEqual(exercisesOf(db), before);
  const fresh = openDb(new DatabaseSync(':memory:'));
  const freshBefore = exercisesOf(fresh);
  syncCatalog(fresh);
  openDb(fresh);
  assert.deepEqual(exercisesOf(fresh), freshBefore);
});

test('a renamed entry updates the row in place', () => {
  const db = openDb(releasedDb());
  const dipsId = one(db, "SELECT id FROM exercises WHERE slug = 'dip'").id;
  const count = one(db, 'SELECT COUNT(*) AS n FROM exercises').n;
  const notes = 'Nouvelle consigne des dips lestés, assez longue pour passer la validation du catalogue.';
  const modified = CATALOG.map((e) => (e.slug === 'dip' ? { ...e, name: 'Dips lestés', weighted: true, equipment: ['dip-station' as const, 'dumbbells' as const], notes, garmin: ['TRICEPS_EXTENSION', null] as [string, null] } : e));
  syncCatalog(db, modified);
  assert.deepEqual(
    one(db, "SELECT id, name, weighted, notes, equipment, garmin_category, garmin_name, builtin FROM exercises WHERE slug = 'dip'"),
    { id: dipsId, name: 'Dips lestés', weighted: 1, notes, equipment: JSON.stringify(['dip-station', 'dumbbells']), garmin_category: 'TRICEPS_EXTENSION', garmin_name: null, builtin: 1 },
  );
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM exercises').n, count);
  // an entry that leaves the catalogue leaves its row alone
  syncCatalog(db, CATALOG.filter((e) => e.slug !== 'plank'));
  assert.equal(one(db, "SELECT builtin FROM exercises WHERE slug = 'plank'").builtin, 1);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM exercises').n, count);
});

test('a fresh database gets the catalogue and the seeded programme points to catalogue rows', () => {
  const db = openDb(new DatabaseSync(':memory:'));
  const rows = all(db, 'SELECT slug, name, builtin, user_id, muscle_group, equipment FROM exercises ORDER BY id');
  assert.deepEqual(rows.map((r) => r.slug), CATALOG.map((e) => e.slug));
  assert.ok(rows.every((r) => r.builtin === 1 && r.user_id === null && r.muscle_group !== null && JSON.parse(r.equipment as string).length > 0));
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM workout_items i JOIN exercises e ON e.id = i.exercise_id WHERE e.slug IS NULL OR e.builtin = 0').n, 0);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM workout_items').n, 18);
  assert.deepEqual(LEGACY_ENTRIES.map((e) => e.slug).filter((s) => !rows.some((r) => r.slug === s)), []);
});

test('the frozen legacy name to slug map equals the legacy entries of today', () => {
  // a rename in entries/legacy.ts must be a conscious decision: the frozen map keeps the OLD name
  assert.deepEqual([...FROZEN_LEGACY_SLUGS].sort(), LEGACY_ENTRIES.map((e) => [e.name, e.slug]).sort());
});

test('discipline and load are synced', () => {
  const db = openDb(new DatabaseSync(':memory:'));
  const notes = 'Une consigne assez longue pour passer la validation du catalogue sans aucun problème.';
  const weighted = CATALOG.find((e) => e.weighted)!;
  const reformer = { ...CATALOG.find((e) => !e.weighted)!, slug: 'test-reformer', name: 'Exercice au reformer', notes, garmin: null, discipline: 'pilates' as const, load: 'springs' as const, defaultSprings: 2 };
  syncCatalog(db, [weighted, reformer]);
  const row = (slug: string) => one(db, 'SELECT id, discipline, load_kind FROM exercises WHERE slug = ?', slug);
  assert.deepEqual({ ...row(weighted.slug), id: 0 }, { id: 0, discipline: 'strength', load_kind: 'kg' });
  const before = row('test-reformer');
  assert.deepEqual({ ...before, id: 0 }, { id: 0, discipline: 'pilates', load_kind: 'springs' });
  // a discipline changed in code updates the row in place
  syncCatalog(db, [weighted, { ...reformer, discipline: 'cardio', mode: 'time', load: 'none', defaultSprings: undefined }]);
  assert.deepEqual(row('test-reformer'), { id: before.id, discipline: 'cardio', load_kind: 'none' });
});
