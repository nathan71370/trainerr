/** Weekly review: a plain computation over the recorded sessions, read only. */
import type { DatabaseSync } from 'node:sqlite';
import type { Discipline } from './catalog/types.ts';

export type Tendance = 'progression' | 'stable' | 'recul' | 'nouveau' | 'absent';
/** `charge` = sets with a weight (volume in kg), `reps` = bodyweight, `temps` = timed hold */
export type ExerciseKind = 'charge' | 'reps' | 'temps';

export interface Delta {
  /** absolute difference with the previous week */
  abs: number;
  /** difference in % (one decimal); null when the previous week is 0 */
  pct: number | null;
}

export interface BestSet {
  weight: number | null;
  reps: number | null;
  seconds: number | null;
  /** only on a set with springs (never `springs: null`): what it was done on, never compared */
  springs?: number;
}

export interface WeekSession {
  id: number;
  workoutId: number | null;
  workoutName: string;
  date: string;
  durationSeconds: number;
  xp: number;
  setsDone: number;
}

export interface WeekTotals {
  sets: number;
  reps: number;
  /** seconds held on timed exercises (never the bike's) */
  seconds: number;
  /** sum of weight × reps; sets without a weight do not count */
  volumeKg: number;
  durationSeconds: number;
}

export interface WeekBlock {
  /** Monday */
  start: string;
  /** Sunday */
  end: string;
  sessionsDone: number;
  /** days with a workout in the current schedule (the schedule has no history) */
  sessionsPlanned: number;
  xp: number;
  sessions: WeekSession[];
  totals: WeekTotals;
}

export interface ExerciseWeek {
  sets: number;
  reps: number;
  seconds: number;
  volumeKg: number;
  best: BestSet | null;
}

export interface ExerciseSummary {
  /** null if the exercise has been deleted since */
  exerciseId: number | null;
  name: string;
  kind: ExerciseKind;
  /** of the exercise today; an exercise deleted since reads as strength */
  discipline: Discipline;
  tendance: Tendance;
  week: ExerciseWeek | null;
  previous: ExerciseWeek | null;
  /** null if the exercise was only done in one of the two weeks */
  delta: { sets: Delta; reps: Delta; seconds: Delta; volumeKg: Delta; bestWeight: Delta; bestReps: Delta; bestSeconds: Delta } | null;
}

export interface WeekRecord {
  exerciseId: number | null;
  name: string;
  date: string;
  best: BestSet;
  previousBest: BestSet;
}

export interface WeeklySummary {
  date: string;
  week: WeekBlock;
  previous: WeekBlock;
  delta: { sessionsDone: Delta; xp: Delta; sets: Delta; reps: Delta; seconds: Delta; volumeKg: Delta; durationSeconds: Delta };
  exercises: ExerciseSummary[];
  /** all-time best set beaten this week (a history before the week is required) */
  records: WeekRecord[];
}

const DAY_MS = 86_400_000;

export function isValidDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Monday and Sunday of the week that contains `date`. */
export function weekBounds(date: string): { start: string; end: string } {
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const start = addDays(date, -weekday);
  return { start, end: addDays(start, 6) };
}

export const round = (n: number, digits = 1) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

export function delta(current: number, previous: number): Delta {
  return { abs: round(current - previous, 2), pct: previous === 0 ? null : round(((current - previous) / previous) * 100) };
}

/** What decides a best set; springs are not part of it. */
type Measured = Pick<BestSet, 'weight' | 'reps' | 'seconds'>;

/** A set counts for the "best set" if something was done. */
export const performed = (s: Measured) => (s.reps ?? 0) > 0 || (s.seconds ?? 0) > 0;

/** Weight first, then repetitions, then duration (springs never: fewer is not worse). > 0 if `a` is better than `b`. */
export function compareSets(a: Measured, b: Measured): number {
  return (a.weight ?? 0) - (b.weight ?? 0) || (a.reps ?? 0) - (b.reps ?? 0) || (a.seconds ?? 0) - (b.seconds ?? 0);
}

interface SetRow {
  session_id: number;
  local_date: string;
  exercise_id: number | null;
  exercise_name: string;
  reps: number | null;
  seconds: number | null;
  weight: number | null;
  springs: number | null;
  discipline: Discipline;
}

interface SessionRow {
  id: number;
  workout_id: number | null;
  workout_name: string;
  local_date: string;
  started_at: number;
  finished_at: number;
  xp: number;
}

export const keyOf = (r: { exercise_id: number | null; exercise_name: string }) => (r.exercise_id === null ? `n:${r.exercise_name}` : `i:${r.exercise_id}`);

/** A set as read from the database; `springs` absent or null on any set that has none. */
type StoredSet = Measured & { springs?: number | null };

/** The best set as given out: the springs key only when the set has springs (the AI history must not change for strength). */
export function bestSetOf(s: StoredSet): BestSet {
  const b: BestSet = { weight: s.weight, reps: s.reps, seconds: s.seconds };
  if (typeof s.springs === 'number') b.springs = s.springs;
  return b;
}

export function bestOf(sets: StoredSet[]): BestSet | null {
  let best: BestSet | null = null;
  for (const s of sets) if (performed(s) && (!best || compareSets(s, best) > 0)) best = bestSetOf(s);
  return best;
}

function exerciseWeek(sets: SetRow[]): ExerciseWeek {
  return {
    sets: sets.length,
    reps: sets.reduce((n, s) => n + (s.reps ?? 0), 0),
    seconds: sets.reduce((n, s) => n + (s.seconds ?? 0), 0),
    volumeKg: round(sets.reduce((n, s) => n + (s.weight ?? 0) * (s.reps ?? 0), 0), 2),
    best: bestOf(sets),
  };
}

/** Off strength there is no trend: more reps on Pilates or a longer ride is neither progress nor a step back. */
function tendanceOf(week: ExerciseWeek | null, previous: ExerciseWeek | null, discipline: Discipline): Tendance {
  if (!week) return 'absent';
  if (!previous) return 'nouveau';
  if (discipline !== 'strength') return 'stable';
  if (!week.best || !previous.best) return week.best ? 'progression' : previous.best ? 'recul' : 'stable';
  const c = compareSets(week.best, previous.best);
  return c > 0 ? 'progression' : c < 0 ? 'recul' : 'stable';
}

/** SQL column of a set's discipline (`e` = its exercise, LEFT JOINed): an exercise deleted since reads as strength */
const DISCIPLINE = "COALESCE(e.discipline, 'strength') AS discipline";

const TENDANCE_ORDER: Tendance[] = ['progression', 'nouveau', 'stable', 'recul', 'absent'];

export function weeklySummary(db: DatabaseSync, userId: number, date: string): WeeklySummary {
  if (!isValidDate(date)) throw new RangeError('date invalide (YYYY-MM-DD attendu)');
  const cur = weekBounds(date);
  const prev = { start: addDays(cur.start, -7), end: addDays(cur.start, -1) };

  const sessions = db
    .prepare('SELECT id, workout_id, workout_name, local_date, started_at, finished_at, xp FROM sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? ORDER BY local_date, finished_at')
    .all(userId, prev.start, cur.end) as unknown as SessionRow[];
  const sets = db
    .prepare(
      `SELECT ss.session_id, s.local_date, ss.exercise_id, ss.exercise_name, ss.reps, ss.seconds, ss.weight, ss.springs, ${DISCIPLINE}
       FROM session_sets ss JOIN sessions s ON s.id = ss.session_id LEFT JOIN exercises e ON e.id = ss.exercise_id
       WHERE s.user_id = ? AND s.local_date BETWEEN ? AND ? ORDER BY s.local_date, s.finished_at, ss.id`,
    )
    .all(userId, prev.start, cur.end) as unknown as SetRow[];
  const planned = (db.prepare('SELECT COUNT(*) AS n FROM schedule WHERE user_id = ? AND workout_id IS NOT NULL').get(userId) as { n: number }).n;
  // the current name of the exercise wins over the one frozen in the set (a renamed exercise stays one line)
  const names = new Map((db.prepare('SELECT id, name FROM exercises').all() as { id: number; name: string }[]).map((e) => [e.id, e.name]));

  const block = (b: { start: string; end: string }): WeekBlock => {
    const ss = sessions.filter((s) => s.local_date >= b.start && s.local_date <= b.end);
    const st = sets.filter((s) => s.local_date >= b.start && s.local_date <= b.end);
    const list = ss.map((s) => ({
      id: s.id,
      workoutId: s.workout_id,
      workoutName: s.workout_name,
      date: s.local_date,
      durationSeconds: Math.max(0, Math.round((s.finished_at - s.started_at) / 1000)),
      xp: s.xp,
      setsDone: st.filter((x) => x.session_id === s.id).length,
    }));
    const t = exerciseWeek(st);
    // « Temps tenu »: holds only, a ride on the bike is not one
    const held = st.reduce((n, s) => n + (s.discipline === 'cardio' ? 0 : s.seconds ?? 0), 0);
    return {
      start: b.start,
      end: b.end,
      sessionsDone: list.length,
      sessionsPlanned: planned,
      xp: list.reduce((n, s) => n + s.xp, 0),
      sessions: list,
      totals: { sets: t.sets, reps: t.reps, seconds: held, volumeKg: t.volumeKg, durationSeconds: list.reduce((n, s) => n + s.durationSeconds, 0) },
    };
  };
  const week = block(cur);
  const previous = block(prev);

  // ---- per exercise ----
  const groups = new Map<string, { exerciseId: number | null; name: string; discipline: Discipline; cur: SetRow[]; prev: SetRow[] }>();
  for (const s of sets) {
    const k = keyOf(s);
    let g = groups.get(k);
    if (!g) {
      g = { exerciseId: s.exercise_id, name: (s.exercise_id !== null && names.get(s.exercise_id)) || s.exercise_name, discipline: s.discipline, cur: [], prev: [] };
      groups.set(k, g);
    }
    (s.local_date >= cur.start ? g.cur : g.prev).push(s);
  }
  const exercises: ExerciseSummary[] = [...groups.values()].map((g) => {
    const w = g.cur.length ? exerciseWeek(g.cur) : null;
    const p = g.prev.length ? exerciseWeek(g.prev) : null;
    const all = [...g.cur, ...g.prev];
    const kind: ExerciseKind = all.some((s) => (s.weight ?? 0) > 0) ? 'charge' : all.some((s) => s.reps !== null) ? 'reps' : 'temps';
    return {
      exerciseId: g.exerciseId,
      name: g.name,
      kind,
      discipline: g.discipline,
      tendance: tendanceOf(w, p, g.discipline),
      week: w,
      previous: p,
      delta:
        w && p
          ? {
              sets: delta(w.sets, p.sets),
              reps: delta(w.reps, p.reps),
              seconds: delta(w.seconds, p.seconds),
              volumeKg: delta(w.volumeKg, p.volumeKg),
              bestWeight: delta(w.best?.weight ?? 0, p.best?.weight ?? 0),
              bestReps: delta(w.best?.reps ?? 0, p.best?.reps ?? 0),
              bestSeconds: delta(w.best?.seconds ?? 0, p.best?.seconds ?? 0),
            }
          : null,
    };
  });
  // stable sort: by trend, then in the order the exercises were done
  exercises.sort((a, b) => TENDANCE_ORDER.indexOf(a.tendance) - TENDANCE_ORDER.indexOf(b.tendance));

  // ---- records: best set of the week against everything before the week ----
  const records: WeekRecord[] = [];
  const before = db.prepare(
    `SELECT ss.exercise_id, ss.exercise_name, ss.reps, ss.seconds, ss.weight, ss.springs, ${DISCIPLINE}
     FROM session_sets ss JOIN sessions s ON s.id = ss.session_id LEFT JOIN exercises e ON e.id = ss.exercise_id WHERE s.user_id = ? AND s.local_date < ?`,
  ).all(userId, cur.start) as unknown as SetRow[];
  const history = new Map<string, SetRow[]>();
  for (const s of before) {
    const k = keyOf(s);
    if (!groups.get(k)?.cur.length) continue;
    const list = history.get(k);
    if (list) list.push(s);
    else history.set(k, [s]);
  }
  for (const [k, g] of groups) {
    // more repetitions or a longer ride off strength is not a record
    if (g.discipline !== 'strength') continue;
    const previousBest = bestOf(history.get(k) ?? []);
    if (!previousBest) continue;
    let top: SetRow | null = null;
    for (const s of g.cur) if (performed(s) && (!top || compareSets(s, top) > 0)) top = s;
    if (top && compareSets(top, previousBest) > 0) {
      records.push({ exerciseId: g.exerciseId, name: g.name, date: top.local_date, best: bestSetOf(top), previousBest });
    }
  }

  return {
    date,
    week,
    previous,
    delta: {
      sessionsDone: delta(week.sessionsDone, previous.sessionsDone),
      xp: delta(week.xp, previous.xp),
      sets: delta(week.totals.sets, previous.totals.sets),
      reps: delta(week.totals.reps, previous.totals.reps),
      seconds: delta(week.totals.seconds, previous.totals.seconds),
      volumeKg: delta(week.totals.volumeKg, previous.totals.volumeKg),
      durationSeconds: delta(week.totals.durationSeconds, previous.totals.durationSeconds),
    },
    exercises,
    records,
  };
}
