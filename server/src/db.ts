import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SEED_EXERCISES, SEED_SCHEDULE, SEED_WORKOUTS, DEFAULT_REST_SECONDS } from './seed.ts';
import { runDataMigrations } from './migrations.ts';

export type Mode = 'reps' | 'time';

export interface ExerciseRow {
  id: number;
  name: string;
  muscles: string;
  mode: Mode;
  weighted: number;
  unilateral: number;
  notes: string;
  media: string | null;
  anim: string | null;
  builtin: number;
}

export interface WorkoutItemRow {
  id: number;
  workout_id: number;
  exercise_id: number;
  position: number;
  sets: number;
  target_min: number | null;
  target_max: number | null;
  weight: number | null;
}

export interface WorkoutRow {
  id: number;
  name: string;
  subtitle: string;
  warmup: string;
  position: number;
}

export function openDb(pathOrDb: string | DatabaseSync): DatabaseSync {
  let db: DatabaseSync;
  if (typeof pathOrDb === 'string') {
    if (pathOrDb !== ':memory:') mkdirSync(dirname(pathOrDb), { recursive: true });
    db = new DatabaseSync(pathOrDb);
  } else {
    db = pathOrDb;
  }
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      muscles TEXT NOT NULL DEFAULT '',
      mode TEXT NOT NULL DEFAULT 'reps',
      weighted INTEGER NOT NULL DEFAULT 0,
      unilateral INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      media TEXT,
      anim TEXT,
      builtin INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workouts (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      warmup TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workout_items (
      id INTEGER PRIMARY KEY,
      workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
      exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      sets INTEGER NOT NULL,
      target_min INTEGER,
      target_max INTEGER,
      weight REAL
    );
    CREATE INDEX IF NOT EXISTS workout_items_by_workout ON workout_items (workout_id, position);
    CREATE TABLE IF NOT EXISTS schedule (
      weekday INTEGER PRIMARY KEY CHECK (weekday BETWEEN 0 AND 6),
      workout_id INTEGER REFERENCES workouts(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY,
      workout_id INTEGER REFERENCES workouts(id) ON DELETE SET NULL,
      workout_name TEXT NOT NULL,
      local_date TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      finished_at INTEGER NOT NULL,
      xp INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_by_date ON sessions (local_date, finished_at DESC);
    CREATE TABLE IF NOT EXISTS session_sets (
      id INTEGER PRIMARY KEY,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      exercise_id INTEGER REFERENCES exercises(id) ON DELETE SET NULL,
      exercise_name TEXT NOT NULL,
      set_index INTEGER NOT NULL,
      reps INTEGER,
      seconds INTEGER,
      weight REAL
    );
    CREATE INDEX IF NOT EXISTS session_sets_by_exercise ON session_sets (exercise_id, session_id);
  `);
  migrate(db);
  const fresh = seedIfEmpty(db);
  runDataMigrations(db, { fresh });
  return db;
}

/** Databases created before the `anim` (exercises) and `warmup` (workouts) columns or the Garmin link: add them. */
function migrate(db: DatabaseSync): void {
  const cols = (db.prepare('PRAGMA table_info(exercises)').all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes('anim')) db.exec('ALTER TABLE exercises ADD COLUMN anim TEXT');
  const up = db.prepare('UPDATE exercises SET anim = ? WHERE builtin = 1 AND anim IS NULL AND name = ?');
  for (const e of SEED_EXERCISES) up.run(e.anim, e.name);
  const wcols = (db.prepare('PRAGMA table_info(workouts)').all() as { name: string }[]).map((c) => c.name);
  if (!wcols.includes('warmup')) db.exec("ALTER TABLE workouts ADD COLUMN warmup TEXT NOT NULL DEFAULT ''");
  // Garmin Connect: each session keeps the id of its activity, so it is never sent twice.
  const scols = (db.prepare('PRAGMA table_info(sessions)').all() as { name: string }[]).map((c) => c.name);
  if (!scols.includes('garmin_activity_id')) db.exec('ALTER TABLE sessions ADD COLUMN garmin_activity_id TEXT');
  if (!scols.includes('garmin_sets_ok')) db.exec('ALTER TABLE sessions ADD COLUMN garmin_sets_ok INTEGER NOT NULL DEFAULT 0');
  if (!scols.includes('garmin_error')) db.exec('ALTER TABLE sessions ADD COLUMN garmin_error TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS sessions_by_garmin ON sessions (garmin_activity_id)');
  const setCols = (db.prepare('PRAGMA table_info(session_sets)').all() as { name: string }[]).map((c) => c.name);
  if (!setCols.includes('done_at')) db.exec('ALTER TABLE session_sets ADD COLUMN done_at INTEGER');
}

/** First start: exercises, workouts A/B and the weekly schedule. Returns true if the seeding took place. */
function seedIfEmpty(db: DatabaseSync): boolean {
  const seeded = db.prepare("SELECT value FROM settings WHERE key = 'seeded'").get() as { value: string } | undefined;
  if (seeded) return false;
  const now = Date.now();
  const tx = db.prepare('BEGIN');
  tx.run();
  try {
    const insEx = db.prepare(
      'INSERT INTO exercises (name, muscles, mode, weighted, unilateral, notes, media, anim, builtin, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 1, ?)',
    );
    const ids = new Map<string, number>();
    for (const e of SEED_EXERCISES) {
      const r = insEx.run(e.name, e.muscles, e.mode, e.weighted ? 1 : 0, e.unilateral ? 1 : 0, e.notes, e.anim, now);
      ids.set(e.name, Number(r.lastInsertRowid));
    }
    const insW = db.prepare('INSERT INTO workouts (name, subtitle, warmup, position, created_at) VALUES (?, ?, ?, ?, ?)');
    const insI = db.prepare(
      'INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (?, ?, ?, ?, ?, ?, NULL)',
    );
    const workoutIds: number[] = [];
    SEED_WORKOUTS.forEach((w, wi) => {
      const wid = Number(insW.run(w.name, w.subtitle, w.warmup, wi, now).lastInsertRowid);
      workoutIds.push(wid);
      w.items.forEach((it, pos) => {
        const exId = ids.get(it.exercise);
        if (exId === undefined) throw new Error(`exercice de semis inconnu : ${it.exercise}`);
        insI.run(wid, exId, pos, it.sets, it.targetMin, it.targetMax);
      });
    });
    const insS = db.prepare('INSERT INTO schedule (weekday, workout_id) VALUES (?, ?)');
    SEED_SCHEDULE.forEach((w, day) => insS.run(day, w === null ? null : workoutIds[w]));
    const insSet = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    insSet.run('restSeconds', String(DEFAULT_REST_SECONDS));
    insSet.run('seeded', String(now));
    db.prepare('COMMIT').run();
    return true;
  } catch (e) {
    db.prepare('ROLLBACK').run();
    throw e;
  }
}

export function getSetting(db: DatabaseSync, key: string): string | undefined {
  return (db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)?.value;
}

export function setSetting(db: DatabaseSync, key: string, value: string): void {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}
