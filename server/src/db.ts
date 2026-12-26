import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SEED_EXERCISES, SEED_SCHEDULE, SEED_WORKOUTS, DEFAULT_REST_SECONDS } from './seed.ts';
import { migrateBuiltinsToCatalog, syncCatalog } from './catalog/sync.ts';
import { runDataMigrations } from './migrations.ts';
import { LOCAL_USER_ID } from './users.ts';
import { insertWorkout } from './programme.ts';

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
  user_id: number | null;
  /** catalogue exercises only (built-ins): their stable key in code */
  slug: string | null;
  muscle_group: string | null;
  /** JSON array of equipment tags */
  equipment: string | null;
  garmin_category: string | null;
  garmin_name: string | null;
  /** 'strength' | 'pilates' | 'cardio'; a member's own exercise is 'strength' */
  discipline: string;
  /** 'kg' | 'springs' | 'none' (catalogue exercises); NULL on a member's own exercise = from `weighted` */
  load_kind: string | null;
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
  /** rest after each set of this exercise; NULL = the member's general rest */
  rest_seconds: number | null;
  /** a free instruction for this exercise in this workout */
  note: string;
  /** what the exercise is loaded on (see gear.ts); NULL = from the exercise's equipment tags */
  implement: string | null;
  /** 1 = superset: done back to back with the next exercise of the workout, the rest only comes after the pair */
  superset: number;
  /** springs exercises only: the springs of the reformer, 0 to MAX_SPRINGS; NULL = not set (and always on any other exercise) */
  springs: number | null;
}

export interface WorkoutRow {
  id: number;
  name: string;
  subtitle: string;
  warmup: string;
  position: number;
  user_id: number;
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
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      oidc_sub TEXT UNIQUE,
      name TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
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
      created_at INTEGER NOT NULL,
      user_id INTEGER REFERENCES users(id),
      slug TEXT,
      muscle_group TEXT,
      equipment TEXT,
      garmin_category TEXT,
      garmin_name TEXT,
      discipline TEXT NOT NULL DEFAULT 'strength',
      load_kind TEXT
    );
    CREATE TABLE IF NOT EXISTS workouts (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      warmup TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS workout_items (
      id INTEGER PRIMARY KEY,
      workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
      exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      sets INTEGER NOT NULL,
      target_min INTEGER,
      target_max INTEGER,
      weight REAL,
      rest_seconds INTEGER,
      note TEXT NOT NULL DEFAULT '',
      implement TEXT,
      springs INTEGER
    );
    CREATE INDEX IF NOT EXISTS workout_items_by_workout ON workout_items (workout_id, position);
    CREATE TABLE IF NOT EXISTS schedule (
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id),
      weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
      workout_id INTEGER REFERENCES workouts(id) ON DELETE SET NULL,
      PRIMARY KEY (user_id, weekday)
    );
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id INTEGER NOT NULL REFERENCES users(id),
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (user_id, key)
    );
    CREATE TABLE IF NOT EXISTS mcp_tokens (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_used_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS ai_settings (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('anthropic','openai')),
      key_cipher BLOB NOT NULL,
      key_last4 TEXT NOT NULL,
      base_url TEXT,
      model TEXT,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ai_reports (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      body TEXT NOT NULL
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
      xp INTEGER NOT NULL,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id)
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
      weight REAL,
      springs INTEGER
    );
    CREATE INDEX IF NOT EXISTS session_sets_by_exercise ON session_sets (exercise_id, session_id);
    CREATE TABLE IF NOT EXISTS body_weights (
      user_id INTEGER NOT NULL REFERENCES users(id),
      local_date TEXT NOT NULL,
      kg REAL NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, local_date)
    );
    -- Renpho link of a member: login and token sealed like the AI keys (login NULL = access lost, the reason is in last_error)
    CREATE TABLE IF NOT EXISTS renpho (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      login_cipher BLOB,
      token_cipher BLOB,
      connected_at INTEGER NOT NULL,
      last_sync_at INTEGER, last_try_at INTEGER, retry_after INTEGER,
      last_error TEXT,
      -- JSON: classic table name -> rows read so far (the classic store comes oldest first, reading resumes there)
      classic_rows TEXT,
      -- last login at the cloud (ms): a login may sign the phone app out, so they are kept rare
      last_login_at INTEGER,
      -- how often the background beat reads by itself, at night: 'daily' | 'weekly' | 'manual' (never)
      auto_sync TEXT NOT NULL DEFAULT 'weekly'
    );
    -- Body-composition measurements, every one kept; raw is the measurement as received (never leaves the server)
    CREATE TABLE IF NOT EXISTS body_measures (
      user_id INTEGER NOT NULL REFERENCES users(id),
      source TEXT NOT NULL,
      source_id TEXT NOT NULL,
      measured_at INTEGER NOT NULL,
      local_date TEXT NOT NULL,
      weight_kg REAL, fat_pct REAL, muscle_kg REAL, skeletal_muscle_kg REAL,
      water_pct REAL, bone_kg REAL, visceral REAL, bmr_kcal REAL, body_age REAL,
      la_muscle_kg REAL, ra_muscle_kg REAL, trunk_muscle_kg REAL,
      ll_muscle_kg REAL, rl_muscle_kg REAL,
      la_fat_kg REAL, ra_fat_kg REAL, trunk_fat_kg REAL, ll_fat_kg REAL, rl_fat_kg REAL,
      raw TEXT NOT NULL,
      PRIMARY KEY (user_id, source, source_id)
    );
    -- Google Health link of a member: the refresh token sealed like the AI keys (NULL = access lost, the reason is in last_error)
    CREATE TABLE IF NOT EXISTS google_health (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token_cipher BLOB,
      connected_at INTEGER NOT NULL,
      last_sync_at INTEGER,
      last_try_at INTEGER,
      last_sample_at INTEGER,
      last_error TEXT
    );
  `);
  migrate(db);
  // the built-in exercises come from the catalogue in code: slugs for the existing rows once, then the sync
  migrateBuiltinsToCatalog(db);
  syncCatalog(db);
  const fresh = seedIfEmpty(db);
  runDataMigrations(db, { fresh });
  return db;
}

/** Databases created before the `anim` (exercises) and `warmup` (workouts) columns or the Garmin link: add them. */
function migrate(db: DatabaseSync): void {
  db.exec('BEGIN');
  try {
    migrateSchema(db);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function migrateSchema(db: DatabaseSync): void {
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
  // Pilates: the springs of a set on a reformer, beside its kilograms (NULL on any other set).
  if (!setCols.includes('springs')) db.exec('ALTER TABLE session_sets ADD COLUMN springs INTEGER');
  // Renpho link: how far each classic table was read.
  const renphoCols = (db.prepare('PRAGMA table_info(renpho)').all() as { name: string }[]).map((c) => c.name);
  if (!renphoCols.includes('classic_rows')) db.exec('ALTER TABLE renpho ADD COLUMN classic_rows TEXT');
  if (!renphoCols.includes('last_login_at')) db.exec('ALTER TABLE renpho ADD COLUMN last_login_at INTEGER');
  if (!renphoCols.includes('auto_sync')) db.exec("ALTER TABLE renpho ADD COLUMN auto_sync TEXT NOT NULL DEFAULT 'weekly'");

  // Accounts: member 1 is the local member and owns everything that exists before.
  db.prepare("INSERT OR IGNORE INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (?, NULL, 'Membre', 0, ?)").run(LOCAL_USER_ID, Date.now());
  if (!cols.includes('user_id')) db.exec('ALTER TABLE exercises ADD COLUMN user_id INTEGER REFERENCES users(id)');
  db.prepare('UPDATE exercises SET user_id = ? WHERE builtin = 0 AND user_id IS NULL').run(LOCAL_USER_ID);
  // Catalogue: the built-ins are keyed by a slug, with a muscle group, equipment tags and their Garmin exercise.
  for (const col of ['slug', 'muscle_group', 'equipment', 'garmin_category', 'garmin_name']) {
    if (!cols.includes(col)) db.exec(`ALTER TABLE exercises ADD COLUMN ${col} TEXT`);
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS exercises_by_slug ON exercises (slug) WHERE slug IS NOT NULL');
  // Pilates and cardio: each exercise has a discipline and what its sets are loaded with (written by the catalogue sync).
  if (!cols.includes('discipline')) db.exec("ALTER TABLE exercises ADD COLUMN discipline TEXT NOT NULL DEFAULT 'strength'");
  if (!cols.includes('load_kind')) db.exec('ALTER TABLE exercises ADD COLUMN load_kind TEXT');
  // SQLite refuses ADD COLUMN ... REFERENCES with a non-NULL default: migrated databases get the column without the foreign key (member 1 always exists).
  if (!wcols.includes('user_id')) db.exec('ALTER TABLE workouts ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1');
  if (!scols.includes('user_id')) db.exec('ALTER TABLE sessions ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1');
  const schedCols = (db.prepare('PRAGMA table_info(schedule)').all() as { name: string }[]).map((c) => c.name);
  if (!schedCols.includes('user_id')) {
    db.exec(`
      CREATE TABLE schedule_new (
        user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id),
        weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
        workout_id INTEGER REFERENCES workouts(id) ON DELETE SET NULL,
        PRIMARY KEY (user_id, weekday)
      );
      INSERT INTO schedule_new (user_id, weekday, workout_id) SELECT 1, weekday, workout_id FROM schedule;
      DROP TABLE schedule;
      ALTER TABLE schedule_new RENAME TO schedule;
    `);
  }
  // Feed: personal records counted when the session is saved (backfilled by the data migration 'session-records'),
  // and every member's sessions read by finished_at (the rowid breaks ties).
  if (!scols.includes('records')) db.exec('ALTER TABLE sessions ADD COLUMN records INTEGER NOT NULL DEFAULT 0');
  db.exec(`
    CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions (user_id, finished_at DESC);
    CREATE INDEX IF NOT EXISTS sessions_by_finished ON sessions (finished_at);
    CREATE INDEX IF NOT EXISTS workouts_by_user ON workouts (user_id, position);
  `);
  // Likes; like_pushes remembers that a member has liked a session at least once (survives an unlike).
  db.exec(`
    CREATE TABLE IF NOT EXISTS session_likes (
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at INTEGER NOT NULL,
      PRIMARY KEY (session_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS like_pushes (
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      PRIMARY KEY (session_id, user_id)
    );
  `);
  // Web Push: one row per browser; the endpoint is unique, so a shared device belongs to the last member who enabled it.
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS push_subscriptions_by_user ON push_subscriptions (user_id, created_at);
  `);
  // Per exercise of a workout: its own rest time, a free note, and what it is loaded on (bar, dumbbells…).
  const itemCols = (db.prepare('PRAGMA table_info(workout_items)').all() as { name: string }[]).map((c) => c.name);
  if (!itemCols.includes('rest_seconds')) db.exec('ALTER TABLE workout_items ADD COLUMN rest_seconds INTEGER');
  if (!itemCols.includes('note')) db.exec("ALTER TABLE workout_items ADD COLUMN note TEXT NOT NULL DEFAULT ''");
  if (!itemCols.includes('implement')) db.exec('ALTER TABLE workout_items ADD COLUMN implement TEXT');
  // Superset: an exercise linked with the one that follows it in the workout.
  if (!itemCols.includes('superset')) db.exec('ALTER TABLE workout_items ADD COLUMN superset INTEGER NOT NULL DEFAULT 0');
  // Pilates: the springs planned for an exercise on a reformer.
  if (!itemCols.includes('springs')) db.exec('ALTER TABLE workout_items ADD COLUMN springs INTEGER');
  // The rest time and the Garmin link are personal.
  db.prepare("INSERT OR IGNORE INTO user_settings (user_id, key, value) SELECT ?, key, value FROM settings WHERE key IN ('restSeconds', 'garmin:name')").run(LOCAL_USER_ID);
  db.exec("DELETE FROM settings WHERE key IN ('restSeconds', 'garmin:name')");
}

/** First start: workouts A/B/C on the catalogue exercises (synced before) and the weekly schedule. Returns true if the seeding took place. */
function seedIfEmpty(db: DatabaseSync): boolean {
  const seeded = db.prepare("SELECT value FROM settings WHERE key = 'seeded'").get() as { value: string } | undefined;
  if (seeded) return false;
  const now = Date.now();
  const tx = db.prepare('BEGIN');
  tx.run();
  try {
    const byName = db.prepare('SELECT id FROM exercises WHERE builtin = 1 AND slug IS NOT NULL AND name = ? ORDER BY id LIMIT 1');
    const ids = new Map<string, number>();
    for (const w of SEED_WORKOUTS) {
      for (const it of w.items) {
        const found = byName.get(it.exercise) as { id: number } | undefined;
        if (found) ids.set(it.exercise, found.id);
      }
    }
    const insI = db.prepare(
      'INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (?, ?, ?, ?, ?, ?, NULL)',
    );
    const workoutIds: number[] = [];
    SEED_WORKOUTS.forEach((w, wi) => {
      const wid = insertWorkout(db, { name: w.name, subtitle: w.subtitle, warmup: w.warmup, position: wi, createdAt: now });
      workoutIds.push(wid);
      w.items.forEach((it, pos) => {
        const exId = ids.get(it.exercise);
        if (exId === undefined) throw new Error(`exercice de semis inconnu : ${it.exercise}`);
        insI.run(wid, exId, pos, it.sets, it.targetMin, it.targetMax);
      });
    });
    const insS = db.prepare('INSERT INTO schedule (user_id, weekday, workout_id) VALUES (?, ?, ?)');
    SEED_SCHEDULE.forEach((w, day) => insS.run(LOCAL_USER_ID, day, w === null ? null : workoutIds[w]));
    setUserSetting(db, LOCAL_USER_ID, 'restSeconds', String(DEFAULT_REST_SECONDS));
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('seeded', String(now));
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

export function getUserSetting(db: DatabaseSync, userId: number, key: string): string | undefined {
  return (db.prepare('SELECT value FROM user_settings WHERE user_id = ? AND key = ?').get(userId, key) as { value: string } | undefined)?.value;
}

export function setUserSetting(db: DatabaseSync, userId: number, key: string, value: string): void {
  db.prepare('INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value').run(userId, key, value);
}
