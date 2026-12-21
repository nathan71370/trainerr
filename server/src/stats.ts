/** Stats over any period: totals, comparison with the period before, time buckets, splits and per-exercise progression. Read only. */
import type { DatabaseSync } from 'node:sqlite';
import { addDays, bestOf, delta, isValidDate, keyOf, round, weekBounds, type BestSet, type Delta, type ExerciseKind } from './weekly.ts';
import { bodyWeightAt, listBodyWeights } from './bodyWeight.ts';

/**
 * Catalogue exercises where (nearly) the whole body is lifted: their real load is the body weight plus the added load.
 * Kept short on purpose: push-ups, rows or calf raises move only a part of the body.
 */
export const BODY_LIFTED_SLUGS: ReadonlySet<string> = new Set(['pullup', 'chinup', 'negative-pullup', 'dip']);

export type Granularity = 'week' | 'month';

export interface StatsTotals {
  sessions: number;
  sets: number;
  reps: number;
  /** seconds held on timed exercises */
  seconds: number;
  /** sum of weight × reps; sets without a weight do not count */
  volumeKg: number;
  /** time trained: sum of the sessions' durations */
  durationSeconds: number;
  xp: number;
}

export interface StatsBucket extends StatsTotals {
  /** first and last day of the bucket, clipped to the period */
  start: string;
  end: string;
  /** the bucket is cut by an edge of the period (week or month not complete) */
  partial: boolean;
}

export interface StatsWorkout {
  /** null when the workout has been deleted since */
  workoutId: number | null;
  name: string;
  sessions: number;
  sets: number;
  volumeKg: number;
  durationSeconds: number;
}

/** One session of one exercise. */
export interface StatsPoint {
  date: string;
  sessionId: number;
  sets: number;
  reps: number;
  seconds: number;
  volumeKg: number;
  /** best set of that session (weight first, then reps, then seconds) */
  best: BestSet | null;
  /** own stats, exercise with `bodyLoad` only: the member's body weight (kg) at the date of that session */
  bodyKg?: number;
}

export interface StatsExercise {
  /** null when the exercise has been deleted since */
  exerciseId: number | null;
  name: string;
  kind: ExerciseKind;
  sessions: number;
  sets: number;
  reps: number;
  seconds: number;
  volumeKg: number;
  best: BestSet | null;
  /** best set of the previous period; null when not done then (or no previous period) */
  previousBest: BestSet | null;
  points: StatsPoint[];
  /** own stats only: the body is lifted on this exercise and the member has noted a body weight, so each point has its `bodyKg` */
  bodyLoad?: true;
}

export interface StatsRegularity {
  /** calendar weeks (Monday to Sunday) touched by the period */
  weeks: number;
  /** of which weeks with at least one session */
  activeWeeks: number;
  sessionsPerWeek: number;
  /** days with a workout in the current schedule (the schedule has no history) */
  plannedPerWeek: number;
  /** longest run of consecutive active weeks inside the period */
  longestStreak: number;
  /** consecutive active weeks up to `date`, whatever the period; a week still empty does not break it */
  currentStreak: number;
}

export interface StatsSummary {
  date: string;
  from: string;
  to: string;
  days: number;
  /** true when no `from` was given: the period starts at the first recorded session */
  all: boolean;
  granularity: Granularity;
  totals: StatsTotals;
  /** same number of days right before `from`; null for "everything" */
  previous: { from: string; to: string; totals: StatsTotals } | null;
  delta: Record<keyof StatsTotals, Delta> | null;
  regularity: StatsRegularity;
  buckets: StatsBucket[];
  workouts: StatsWorkout[];
  exercises: StatsExercise[];
}

const DAY_MS = 86_400_000;
/** Above this many days the charts go by month instead of by week. */
const WEEKLY_MAX_DAYS = 100;

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS) + 1;

export function granularityFor(from: string, to: string): Granularity {
  return daysBetween(from, to) <= WEEKLY_MAX_DAYS ? 'week' : 'month';
}

function monthBounds(date: string): { start: string; end: string } {
  const [y, m] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${date.slice(0, 8)}01`, end: `${date.slice(0, 8)}${String(last).padStart(2, '0')}` };
}

/** Calendar weeks (Monday to Sunday) or months covering [from, to], the first and the last clipped to it. */
export function bucketRanges(from: string, to: string, granularity: Granularity): { start: string; end: string; partial: boolean }[] {
  const out: { start: string; end: string; partial: boolean }[] = [];
  let cursor = from;
  while (cursor <= to) {
    const b = granularity === 'week' ? weekBounds(cursor) : monthBounds(cursor);
    const start = b.start < from ? from : b.start;
    const end = b.end > to ? to : b.end;
    out.push({ start, end, partial: start !== b.start || end !== b.end });
    cursor = addDays(b.end, 1);
  }
  return out;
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

interface SetRow {
  session_id: number;
  local_date: string;
  exercise_id: number | null;
  exercise_name: string;
  reps: number | null;
  seconds: number | null;
  weight: number | null;
}

const durationOf = (s: SessionRow) => Math.max(0, Math.round((s.finished_at - s.started_at) / 1000));

function totalsOf(sessions: SessionRow[], sets: SetRow[]): StatsTotals {
  return {
    sessions: sessions.length,
    sets: sets.length,
    reps: sets.reduce((n, s) => n + (s.reps ?? 0), 0),
    seconds: sets.reduce((n, s) => n + (s.seconds ?? 0), 0),
    volumeKg: round(sets.reduce((n, s) => n + (s.weight ?? 0) * (s.reps ?? 0), 0), 2),
    durationSeconds: sessions.reduce((n, s) => n + durationOf(s), 0),
    xp: sessions.reduce((n, s) => n + s.xp, 0),
  };
}

const TOTAL_KEYS: (keyof StatsTotals)[] = ['sessions', 'sets', 'reps', 'seconds', 'volumeKg', 'durationSeconds', 'xp'];

/**
 * Stats of the period [from, to] (local dates, both included). Without `from` the period starts at the first
 * recorded session ("everything") and there is no previous period. `date` is today on the user's device:
 * the server runs in UTC and only uses it for the current streak.
 * `own`: the member reads their own stats, so the private body weight may be used (real load of the exercises
 * where the body is lifted). Never set it for another member's page. Totals, volume and bests are the same either way.
 */
export function statsSummary(db: DatabaseSync, userId: number, opts: { from?: string | null; to: string; date?: string; own?: boolean }): StatsSummary {
  const { to } = opts;
  const date = opts.date ?? to;
  if (!isValidDate(to) || !isValidDate(date)) throw new RangeError('invalid date (YYYY-MM-DD expected)');
  const all = opts.from == null;
  let from: string;
  if (opts.from == null) {
    const first = (db.prepare('SELECT MIN(local_date) AS d FROM sessions WHERE user_id = ? AND local_date <= ?').get(userId, to) as { d: string | null }).d;
    from = first ?? to;
  } else {
    from = opts.from;
    if (!isValidDate(from)) throw new RangeError('invalid date (YYYY-MM-DD expected)');
    if (from > to) throw new RangeError('from is after to');
  }
  const days = daysBetween(from, to);
  const prev = all ? null : { from: addDays(from, -days), to: addDays(from, -1) };
  const lower = prev?.from ?? from;

  const sessions = db
    .prepare('SELECT id, workout_id, workout_name, local_date, started_at, finished_at, xp FROM sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? ORDER BY local_date, finished_at')
    .all(userId, lower, to) as unknown as SessionRow[];
  const sets = db
    .prepare(
      `SELECT ss.session_id, s.local_date, ss.exercise_id, ss.exercise_name, ss.reps, ss.seconds, ss.weight
       FROM session_sets ss JOIN sessions s ON s.id = ss.session_id
       WHERE s.user_id = ? AND s.local_date BETWEEN ? AND ? ORDER BY s.local_date, s.finished_at, ss.id`,
    )
    .all(userId, lower, to) as unknown as SetRow[];
  const curSessions = sessions.filter((s) => s.local_date >= from);
  const curSets = sets.filter((s) => s.local_date >= from);
  const prevSets = sets.filter((s) => s.local_date < from);

  const totals = totalsOf(curSessions, curSets);
  const previousTotals = prev ? totalsOf(sessions.filter((s) => s.local_date < from), prevSets) : null;

  // ---- over time ----
  const granularity = granularityFor(from, to);
  const buckets: StatsBucket[] = bucketRanges(from, to, granularity).map((b) => ({
    ...b,
    ...totalsOf(
      curSessions.filter((s) => s.local_date >= b.start && s.local_date <= b.end),
      curSets.filter((s) => s.local_date >= b.start && s.local_date <= b.end),
    ),
  }));

  // ---- regularity ----
  const weeks = bucketRanges(from, to, 'week');
  const active = weeks.map((w) => curSessions.some((s) => s.local_date >= w.start && s.local_date <= w.end));
  let longestStreak = 0;
  let streak = 0;
  for (const a of active) {
    streak = a ? streak + 1 : 0;
    if (streak > longestStreak) longestStreak = streak;
  }
  const activeWeekStarts = new Set(
    (db.prepare('SELECT DISTINCT local_date AS d FROM sessions WHERE user_id = ? AND local_date <= ?').all(userId, date) as { d: string }[]).map((r) => weekBounds(r.d).start),
  );
  let week = weekBounds(date).start;
  if (!activeWeekStarts.has(week)) week = addDays(week, -7);
  let currentStreak = 0;
  while (activeWeekStarts.has(week)) {
    currentStreak++;
    week = addDays(week, -7);
  }
  const plannedPerWeek = (db.prepare('SELECT COUNT(*) AS n FROM schedule WHERE user_id = ? AND workout_id IS NOT NULL').get(userId) as { n: number }).n;

  // ---- split by workout ----
  const workoutRows = db.prepare('SELECT id, name, position FROM workouts WHERE user_id = ?').all(userId) as { id: number; name: string; position: number }[];
  const workoutInfo = new Map(workoutRows.map((w) => [w.id, w]));
  const setsBySession = new Map<number, SetRow[]>();
  for (const s of curSets) {
    const list = setsBySession.get(s.session_id);
    if (list) list.push(s);
    else setsBySession.set(s.session_id, [s]);
  }
  const byWorkout = new Map<string, StatsWorkout & { order: number }>();
  for (const s of curSessions) {
    const info = s.workout_id === null ? undefined : workoutInfo.get(s.workout_id);
    const k = s.workout_id === null ? `n:${s.workout_name}` : `i:${s.workout_id}`;
    let w = byWorkout.get(k);
    if (!w) {
      // the current name wins over the one frozen in the session (a renamed workout stays one line)
      w = { workoutId: s.workout_id, name: info?.name ?? s.workout_name, sessions: 0, sets: 0, volumeKg: 0, durationSeconds: 0, order: info?.position ?? Number.MAX_SAFE_INTEGER };
      byWorkout.set(k, w);
    }
    const st = setsBySession.get(s.id) ?? [];
    w.sessions++;
    w.sets += st.length;
    w.volumeKg = round(w.volumeKg + st.reduce((n, x) => n + (x.weight ?? 0) * (x.reps ?? 0), 0), 2);
    w.durationSeconds += durationOf(s);
  }
  const workouts = [...byWorkout.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)).map(({ order: _order, ...w }) => w);

  // ---- per exercise ----
  const exerciseRows = db.prepare('SELECT id, name, slug, mode, weighted FROM exercises').all() as { id: number; name: string; slug: string | null; mode: string; weighted: number }[];
  const names = new Map(exerciseRows.map((e) => [e.id, e.name]));
  const bodyWeights = opts.own ? listBodyWeights(db, userId) : [];
  const bodyLifted = new Set(bodyWeights.length === 0 ? [] : exerciseRows.filter((e) => e.slug !== null && BODY_LIFTED_SLUGS.has(e.slug) && e.mode === 'reps' && e.weighted === 0).map((e) => e.id));
  const prevByExercise = new Map<string, SetRow[]>();
  for (const s of prevSets) {
    const list = prevByExercise.get(keyOf(s));
    if (list) list.push(s);
    else prevByExercise.set(keyOf(s), [s]);
  }
  const groups = new Map<string, { exerciseId: number | null; name: string; sets: SetRow[] }>();
  for (const s of curSets) {
    const k = keyOf(s);
    let g = groups.get(k);
    if (!g) {
      g = { exerciseId: s.exercise_id, name: (s.exercise_id !== null && names.get(s.exercise_id)) || s.exercise_name, sets: [] };
      groups.set(k, g);
    }
    g.sets.push(s);
  }
  const sum = (list: SetRow[]) => ({
    sets: list.length,
    reps: list.reduce((n, s) => n + (s.reps ?? 0), 0),
    seconds: list.reduce((n, s) => n + (s.seconds ?? 0), 0),
    volumeKg: round(list.reduce((n, s) => n + (s.weight ?? 0) * (s.reps ?? 0), 0), 2),
    best: bestOf(list),
  });
  const exercises: StatsExercise[] = [...groups.entries()].map(([k, g]) => {
    const points: StatsPoint[] = [];
    const bySession = new Map<number, SetRow[]>();
    for (const s of g.sets) {
      const list = bySession.get(s.session_id);
      if (list) list.push(s);
      else bySession.set(s.session_id, [s]);
    }
    // the sets come ordered by date, so do the sessions
    for (const [sessionId, list] of bySession) points.push({ date: list[0].local_date, sessionId, ...sum(list) });
    const kind: ExerciseKind = g.sets.some((s) => (s.weight ?? 0) > 0) ? 'charge' : g.sets.some((s) => s.reps !== null) ? 'reps' : 'temps';
    const exercise: StatsExercise = { exerciseId: g.exerciseId, name: g.name, kind, sessions: points.length, ...sum(g.sets), previousBest: bestOf(prevByExercise.get(k) ?? []), points };
    if (g.exerciseId !== null && bodyLifted.has(g.exerciseId)) {
      exercise.bodyLoad = true;
      for (const p of points) p.bodyKg = bodyWeightAt(bodyWeights, p.date) ?? undefined;
    }
    return exercise;
  });
  // most worked first; the sort is stable, so ties stay in the order the exercises were done
  exercises.sort((a, b) => b.sets - a.sets);

  return {
    date,
    from,
    to,
    days,
    all,
    granularity,
    totals,
    previous: prev && previousTotals ? { ...prev, totals: previousTotals } : null,
    delta: previousTotals ? (Object.fromEntries(TOTAL_KEYS.map((k) => [k, delta(totals[k], previousTotals[k])])) as Record<keyof StatsTotals, Delta>) : null,
    regularity: {
      weeks: weeks.length,
      activeWeeks: active.filter(Boolean).length,
      sessionsPerWeek: round(totals.sessions / (days / 7), 1),
      plannedPerWeek,
      longestStreak,
      currentStreak,
    },
    buckets,
    workouts,
    exercises,
  };
}
