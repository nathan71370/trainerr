/** What is sent to the model about a member: their training history, in a compact form. Never a name, e-mail or id. */
import type { DatabaseSync } from 'node:sqlite';
import { addDays, isValidDate, weekBounds, weeklySummary, type BestSet } from '../weekly.ts';
import { bodySummary, type Zone } from '../body.ts';

export const HISTORY_WEEKS = 8;

/** The reference the model and the answers use for an exercise: the catalogue slug, or `own-<id>` for a personal one. */
export const exerciseRef = (e: { id: number; slug: string | null }): string => e.slug ?? `own-${e.id}`;

export type HistoryExercise = { ref: string; name: string; bestSet: BestSet; sessions: number };
export type HistoryWeek = { start: string; sessions: number; sets: number; volumeKg: number; exercises: HistoryExercise[] };

/**
 * The last 8 weeks up to the one that contains `today` (the current one included, oldest first), or null when the
 * member has no session in them. Exercises that were deleted since are left out: nothing can refer to them.
 */
export function historySummary(db: DatabaseSync, userId: number, today: string): HistoryWeek[] | null {
  if (!isValidDate(today)) throw new RangeError('date invalide (YYYY-MM-DD attendu)');
  const firstStart = addDays(weekBounds(today).start, -7 * (HISTORY_WEEKS - 1));
  const lastEnd = weekBounds(today).end;
  // in how many sessions of each week an exercise appears
  const rows = db.prepare(
    `SELECT DISTINCT s.id AS session_id, s.local_date, ss.exercise_id
     FROM session_sets ss JOIN sessions s ON s.id = ss.session_id
     WHERE s.user_id = ? AND s.local_date BETWEEN ? AND ? AND ss.exercise_id IS NOT NULL`,
  ).all(userId, firstStart, lastEnd) as { session_id: number; local_date: string; exercise_id: number }[];
  const sessionCount = new Map<string, number>();
  for (const r of rows) {
    const k = `${weekBounds(r.local_date).start}|${r.exercise_id}`;
    sessionCount.set(k, (sessionCount.get(k) ?? 0) + 1);
  }
  const slugs = new Map((db.prepare('SELECT id, slug FROM exercises').all() as { id: number; slug: string | null }[]).map((e) => [e.id, e.slug]));

  const weeks: HistoryWeek[] = [];
  for (let i = 0; i < HISTORY_WEEKS; i++) {
    const start = addDays(firstStart, 7 * i);
    const s = weeklySummary(db, userId, start);
    weeks.push({
      start,
      sessions: s.week.sessionsDone,
      sets: s.week.totals.sets,
      volumeKg: s.week.totals.volumeKg,
      exercises: s.exercises.flatMap((e) =>
        e.exerciseId === null || !e.week?.best
          ? []
          : [{ ref: exerciseRef({ id: e.exerciseId, slug: slugs.get(e.exerciseId) ?? null }), name: e.name, bestSet: e.week.best, sessions: sessionCount.get(`${start}|${e.exerciseId}`) ?? 0 }],
      ),
    });
  }
  return weeks.some((w) => w.sessions > 0) ? weeks : null;
}

/** A strength set; a Pilates one reads its springs, never a weight; a ride on the bike its minutes. */
export type HistorySet =
  | { reps: number | null; seconds: number | null; weight: number | null }
  | { reps: number | null; seconds: number | null; springs: number | null }
  | { minutes: number };
/** `discipline` only off strength: a strength exercise keeps exactly the keys it always had. */
export type HistoryDetail = { ref: string; name: string; discipline?: 'pilates' | 'cardio'; sessions: { date: string; sets: HistorySet[] }[] };

/**
 * Per exercise, every session of the same 8 weeks with its sets (reps or seconds, weight), oldest first.
 * Exercises deleted since are left out; sets with neither reps nor seconds are skipped.
 */
export function exerciseDetail(db: DatabaseSync, userId: number, today: string): HistoryDetail[] {
  if (!isValidDate(today)) throw new RangeError('date invalide (YYYY-MM-DD attendu)');
  const firstStart = addDays(weekBounds(today).start, -7 * (HISTORY_WEEKS - 1));
  const rows = db.prepare(
    `SELECT s.id AS session_id, s.local_date, ss.exercise_id, e.slug, e.discipline, ss.exercise_name, ss.reps, ss.seconds, ss.weight, ss.springs
     FROM session_sets ss JOIN sessions s ON s.id = ss.session_id JOIN exercises e ON e.id = ss.exercise_id
     WHERE s.user_id = ? AND s.local_date BETWEEN ? AND ? AND (ss.reps IS NOT NULL OR ss.seconds IS NOT NULL)
     ORDER BY s.local_date, s.id, ss.set_index`,
  ).all(userId, firstStart, weekBounds(today).end) as {
    session_id: number; local_date: string; exercise_id: number; slug: string | null; discipline: string; exercise_name: string;
    reps: number | null; seconds: number | null; weight: number | null; springs: number | null;
  }[];
  const out = new Map<number, HistoryDetail & { last: number }>();
  for (const r of rows) {
    const off = r.discipline === 'pilates' || r.discipline === 'cardio' ? r.discipline : null;
    let d = out.get(r.exercise_id);
    if (!d) out.set(r.exercise_id, (d = { ref: exerciseRef({ id: r.exercise_id, slug: r.slug }), name: r.exercise_name, ...(off ? { discipline: off } : {}), sessions: [], last: -1 }));
    if (d.last !== r.session_id) {
      d.sessions.push({ date: r.local_date, sets: [] });
      d.last = r.session_id;
    }
    d.sessions[d.sessions.length - 1].sets.push(
      off === 'cardio' ? { minutes: Math.round((r.seconds ?? 0) / 60) }
      : off === 'pilates' ? { reps: r.reps, seconds: r.seconds, springs: r.springs }
      : { reps: r.reps, seconds: r.seconds, weight: r.weight },
    );
  }
  return [...out.values()].map(({ last: _last, ...d }) => d);
}

export type BodyTrend = { metric: string; latest: number; change: number | null };

const ZONE_LABEL: Record<Zone, string> = { arms: 'arms muscle (kg)', trunk: 'trunk muscle (kg)', legs: 'legs muscle (kg)' };

/**
 * The 7-day trends of the member's body figures over the history window (the first day of the 8 weeks up to `today`):
 * weight, fat, muscle and the three zones, those that have a value only. undefined when the member has no scale measure
 * (a fat, a muscle or a zone value): weights alone add nothing, the prompt keeps its own body weight line.
 */
export function bodyTrends(db: DatabaseSync, userId: number, today: string): BodyTrend[] | undefined {
  if (!isValidDate(today)) throw new RangeError('date invalide (YYYY-MM-DD attendu)');
  const firstStart = addDays(weekBounds(today).start, -7 * (HISTORY_WEEKS - 1));
  const b = bodySummary(db, userId, { from: firstStart, to: today });
  const candidates: { metric: string; latest: number | null; change: number | null }[] = [
    { metric: 'weight (kg)', ...b.metrics.weight },
    { metric: 'body fat (%)', ...b.metrics.fat },
    { metric: 'muscle mass (kg)', ...b.metrics.muscle },
    ...b.zones.map((z) => ({ metric: ZONE_LABEL[z.zone], latest: z.latestKg, change: z.change })),
  ];
  const trends = candidates.flatMap((c) => (c.latest === null ? [] : [{ metric: c.metric, latest: c.latest, change: c.change }]));
  return trends.some((t) => t.metric !== 'weight (kg)') ? trends : undefined;
}
