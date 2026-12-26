/** What the editor routes, the "copy a programme" route and the AI routes share: the item check, inserting workouts, the schedule. */
import type { DatabaseSync } from 'node:sqlite';
import { isImplement, type Implement } from './gear.ts';
import { MAX_SPRINGS } from './catalog/types.ts';

type Json = Record<string, unknown>;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A number of springs a set or an item can hold: an integer from 0 to MAX_SPRINGS. */
export const isSprings = (v: unknown): v is number => isInt(v) && v >= 0 && v <= MAX_SPRINGS;
export const SPRINGS_ERROR = `ressorts entre 0 et ${MAX_SPRINGS}`;

export type ItemInput = {
  exerciseId: number;
  sets: number;
  targetMin: number | null;
  targetMax: number | null;
  weight: number | null;
  /** null = the member's general rest; 0 = straight on to the next set */
  restSeconds: number | null;
  note: string;
  /** null = automatic, from the exercise's equipment tags */
  implement: Implement | null;
  /** superset: done back to back with the next exercise, the rest only comes after the pair; absent = false */
  superset?: boolean;
  /** springs exercises only: the springs planned, 0 to MAX_SPRINGS; null or absent = not set */
  springs?: number | null;
};

/**
 * Supersets are pairs: a link only holds on an exercise that has one after it and is not itself the second of a pair.
 * Anything else (a link on the last exercise, three in a row) is dropped rather than refused. Same rule as client/src/superset.ts.
 */
export function pairLinks(links: boolean[]): boolean[] {
  const out: boolean[] = [];
  links.forEach((linked, i) => out.push(linked && i < links.length - 1 && !out[i - 1]));
  return out;
}

export const MAX_NOTE_LENGTH = 200;
/** The longest duration a set or a timed target can hold, in seconds (10 h): the bound of the correction of a session too. */
export const MAX_SECONDS = 36000;

/** The range of repetitions an exercise off strength counts in place of « to failure » (same value in client/src/editor.ts). */
export const FLOW_RANGE = { min: 6, max: 10 } as const;

/** The items of a workout as the editor sends them: a message in French when something is wrong. */
export function parseItems(db: DatabaseSync, v: unknown, userId: number): ItemInput[] | string {
  if (!Array.isArray(v)) return 'liste d’exercices attendue';
  const exercise = db.prepare('SELECT id, load_kind, discipline, mode FROM exercises WHERE id = ? AND (user_id IS NULL OR user_id = ?)');
  const out: ItemInput[] = [];
  for (const raw of v) {
    const it = (raw ?? {}) as Json;
    const ex = isInt(it.exerciseId) ? (exercise.get(it.exerciseId, userId) as { id: number; load_kind: string | null; discipline: string; mode: string } | undefined) : undefined;
    if (!ex) return 'exercice inconnu';
    if (!isInt(it.sets) || it.sets < 1 || it.sets > 20) return 'nombre de séries entre 1 et 20';
    const tMin = it.targetMin == null ? null : isInt(it.targetMin) && it.targetMin > 0 ? it.targetMin : NaN;
    const tMax = it.targetMax == null ? null : isInt(it.targetMax) && it.targetMax > 0 ? it.targetMax : NaN;
    if (Number.isNaN(tMin) || Number.isNaN(tMax)) return 'objectif invalide';
    if (tMin !== null && tMax !== null && tMin > tMax) return 'objectif min > max';
    if (ex.mode === 'time' && ((tMin ?? 0) > MAX_SECONDS || (tMax ?? 0) > MAX_SECONDS)) return `durée visée de ${MAX_SECONDS} s au plus`;
    // « to failure » is strength only: off strength, repetitions with no target count the flow range
    const toFailure = ex.discipline !== 'strength' && ex.mode === 'reps' && tMin === null && tMax === null;
    const weight = it.weight == null ? null : isNum(it.weight) && it.weight >= 0 ? it.weight : NaN;
    if (Number.isNaN(weight)) return 'charge invalide';
    if (it.restSeconds != null && (!isInt(it.restSeconds) || (it.restSeconds !== 0 && (it.restSeconds < 10 || it.restSeconds > 600)))) return 'repos entre 10 et 600 s, ou 0 pour enchaîner';
    if (it.note != null && typeof it.note !== 'string') return 'consigne invalide';
    const note = (it.note ?? '').trim();
    if (note.length > MAX_NOTE_LENGTH) return `consigne trop longue (${MAX_NOTE_LENGTH} caractères au plus)`;
    if (it.implement != null && !isImplement(it.implement)) return 'matériel de l’exercice inconnu';
    if (it.superset != null && typeof it.superset !== 'boolean') return 'superset invalide';
    if (it.springs != null && !isSprings(it.springs)) return SPRINGS_ERROR;
    // springs only on an exercise loaded in springs, kilograms and an implement only on the others
    const onSprings = ex.load_kind === 'springs';
    const springs = isSprings(it.springs) ? it.springs : null;
    out.push({
      exerciseId: ex.id, sets: it.sets, targetMin: toFailure ? FLOW_RANGE.min : tMin, targetMax: toFailure ? FLOW_RANGE.max : tMax, weight: onSprings ? null : weight, restSeconds: it.restSeconds ?? null, note,
      implement: onSprings ? null : it.implement ?? null, superset: it.superset === true, springs: onSprings ? springs : null,
    });
  }
  pairLinks(out.map((it) => it.superset === true)).forEach((linked, i) => (out[i].superset = linked));
  return out;
}

export function replaceItems(db: DatabaseSync, workoutId: number, items: ItemInput[]): void {
  db.prepare('DELETE FROM workout_items WHERE workout_id = ?').run(workoutId);
  const ins = db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight, rest_seconds, note, implement, superset, springs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const links = pairLinks(items.map((it) => it.superset === true));
  items.forEach((it, i) => ins.run(workoutId, it.exerciseId, i, it.sets, it.targetMin, it.targetMax, it.weight, it.restSeconds, it.note, it.implement, links[i] ? 1 : 0, it.springs ?? null));
}

export const nextWorkoutPosition = (db: DatabaseSync, userId: number): number =>
  (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM workouts WHERE user_id = ?').get(userId) as { p: number }).p;

export const setScheduleDay = (db: DatabaseSync, userId: number, weekday: number, workoutId: number | null): void => {
  db.prepare('INSERT INTO schedule (user_id, weekday, workout_id) VALUES (?, ?, ?) ON CONFLICT(user_id, weekday) DO UPDATE SET workout_id = excluded.workout_id')
    .run(userId, weekday, workoutId);
};

/** The 7 days of the member's schedule, Monday (0) first. */
export function scheduleOf(db: DatabaseSync, userId: number): (number | null)[] {
  const days: (number | null)[] = Array(7).fill(null);
  for (const r of db.prepare('SELECT weekday, workout_id FROM schedule WHERE user_id = ? ORDER BY weekday').all(userId) as { weekday: number; workout_id: number | null }[]) days[r.weekday] = r.workout_id;
  return days;
}

export type WorkoutRow = { name: string; subtitle: string; warmup: string; position: number; createdAt: number; userId?: number };

/**
 * The one way to insert a workout. SQLite reuses the id of a deleted newest row (INTEGER PRIMARY KEY without AUTOINCREMENT),
 * so a stored suggestion or a run kept on another device could point at a different workout: ids come from a high-water mark
 * kept in `settings` (`workout_id_seq`), never below the largest id in the table. An absent mark means MAX(id).
 */
export function insertWorkout(db: DatabaseSync, w: WorkoutRow): number {
  const mark = Number((db.prepare("SELECT value FROM settings WHERE key = 'workout_id_seq'").get() as { value: string } | undefined)?.value) || 0;
  const max = (db.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM workouts').get() as { m: number }).m;
  const id = Math.max(mark, max) + 1;
  if (w.userId === undefined) db.prepare('INSERT INTO workouts (id, name, subtitle, warmup, position, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, w.name, w.subtitle, w.warmup, w.position, w.createdAt);
  else db.prepare('INSERT INTO workouts (id, name, subtitle, warmup, position, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, w.name, w.subtitle, w.warmup, w.position, w.createdAt, w.userId);
  db.prepare("INSERT INTO settings (key, value) VALUES ('workout_id_seq', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(id));
  return id;
}

export type NewWorkout = {
  name: string;
  subtitle: string;
  warmup: string;
  items: { exerciseId: number; sets: number; targetMin: number | null; targetMax: number | null; restSeconds?: number | null; note?: string; implement?: Implement | null; superset?: boolean; springs?: number | null }[];
};

/** Appends workouts after the member's existing ones (weights NULL; rest, note, implement, supersets and springs kept when given); returns their ids in order. Call inside a transaction. */
export function appendWorkouts(db: DatabaseSync, userId: number, createdAt: number, workouts: NewWorkout[]): number[] {
  let pos = nextWorkoutPosition(db, userId);
  const insI = db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight, rest_seconds, note, implement, superset, springs) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)');
  return workouts.map((w) => {
    const id = insertWorkout(db, { name: w.name, subtitle: w.subtitle, warmup: w.warmup, position: pos++, createdAt, userId });
    const links = pairLinks(w.items.map((it) => it.superset === true));
    w.items.forEach((it, i) => insI.run(id, it.exerciseId, i, it.sets, it.targetMin, it.targetMax, it.restSeconds ?? null, it.note ?? '', it.implement ?? null, links[i] ? 1 : 0, it.springs ?? null));
    return id;
  });
}

/** Puts a workout on each weekday of `days` (Monday first, null = leave it) where the member's schedule is still empty. */
export function fillEmptyDays(db: DatabaseSync, userId: number, days: (number | null)[]): void {
  const mine = scheduleOf(db, userId);
  days.forEach((d, day) => {
    if (d !== null && mine[day] === null) setScheduleDay(db, userId, day, d);
  });
}

/** Runs `fn` in one transaction: everything or nothing. */
export function inTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.prepare('BEGIN').run();
  try {
    const r = fn();
    db.prepare('COMMIT').run();
    return r;
  } catch (e) {
    db.prepare('ROLLBACK').run();
    throw e;
  }
}

