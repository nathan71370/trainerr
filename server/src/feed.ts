/** Activity feed: every member's finished sessions, newest first. Read only. */
import type { DatabaseSync } from 'node:sqlite';
import { levelFor } from './xp.ts';
import { round } from './weekly.ts';

export interface FeedItem {
  id: number;
  member: { id: number; name: string; level: number };
  workoutName: string;
  date: string;
  finishedAt: number;
  durationSeconds: number;
  setsDone: number;
  /** kg: reps × weight of the sets with a weight (springs and the bike never count) */
  volume: number;
  /** distinct exercises of the session */
  exercises: number;
  /** no set of a Pilates or cardio exercise (an exercise deleted since counts as strength) */
  strengthOnly: boolean;
  xp: number;
  records: number;
  likes: number;
  liked: boolean;
  mine: boolean;
}

export const FEED_DEFAULT_LIMIT = 20;
export const FEED_MAX_LIMIT = 50;

/**
 * Position in the feed: sessions are ordered by finished_at then id (both descending), so the cursor carries
 * both and sessions finished at the same time are neither dropped nor repeated between pages.
 * Opaque to the client, which only passes `next` back as `before`.
 */
export interface FeedCursor {
  finishedAt: number;
  id: number;
}

export const encodeCursor = (c: FeedCursor): string => `${c.finishedAt}_${c.id}`;

/** undefined = not a cursor */
export function decodeCursor(s: string): FeedCursor | undefined {
  const at = s.lastIndexOf('_');
  if (at <= 0) return undefined;
  const f = s.slice(0, at);
  const i = s.slice(at + 1);
  const finishedAt = Number(f);
  if (!/^\d+$/.test(i) || !/^-?[\d.e+-]+$/i.test(f) || !Number.isFinite(finishedAt)) return undefined;
  const id = Number(i);
  return Number.isSafeInteger(id) ? { finishedAt, id } : undefined;
}

interface Row {
  id: number;
  user_id: number;
  member_name: string;
  workout_name: string;
  local_date: string;
  started_at: number;
  finished_at: number;
  xp: number;
  records: number;
  sets_done: number;
  volume: number;
  exercises: number;
  off_strength: number;
  likes: number;
  liked: number;
}

/** Throws RangeError on a `before` that is not a cursor given by an earlier page. */
export function feedPage(db: DatabaseSync, viewerId: number, opts: { before?: string; limit?: number; memberId?: number }): { items: FeedItem[]; next: string | null } {
  const limit = Math.min(FEED_MAX_LIMIT, Math.max(1, Number.isFinite(opts.limit) ? Math.floor(opts.limit as number) : FEED_DEFAULT_LIMIT));
  const cursor = opts.before === undefined ? undefined : decodeCursor(opts.before);
  if (opts.before !== undefined && !cursor) throw new RangeError('curseur invalide');
  // one row more than the page tells whether another page follows
  const rows = db
    .prepare(
      `SELECT s.id, s.user_id, u.name AS member_name, s.workout_name, s.local_date, s.started_at, s.finished_at, s.xp, s.records,
              (SELECT COUNT(*) FROM session_sets ss WHERE ss.session_id = s.id) AS sets_done,
              (SELECT COALESCE(SUM(COALESCE(ss.reps, 0) * COALESCE(ss.weight, 0)), 0) FROM session_sets ss WHERE ss.session_id = s.id) AS volume,
              (SELECT COUNT(DISTINCT COALESCE('i' || ss.exercise_id, 'n' || ss.exercise_name)) FROM session_sets ss WHERE ss.session_id = s.id) AS exercises,
              EXISTS (SELECT 1 FROM session_sets ss JOIN exercises e ON e.id = ss.exercise_id WHERE ss.session_id = s.id AND e.discipline <> 'strength') AS off_strength,
              (SELECT COUNT(*) FROM session_likes l WHERE l.session_id = s.id) AS likes,
              EXISTS (SELECT 1 FROM session_likes l WHERE l.session_id = s.id AND l.user_id = ?) AS liked
       FROM sessions s JOIN users u ON u.id = s.user_id
       ${[cursor ? '(s.finished_at, s.id) < (?, ?)' : '', opts.memberId !== undefined ? 's.user_id = ?' : ''].filter(Boolean).reduce((w, c, i) => `${w}${i ? ' AND ' : 'WHERE '}${c}`, '')}
       ORDER BY s.finished_at DESC, s.id DESC
       LIMIT ?`,
    )
    .all(viewerId, ...(cursor ? [cursor.finishedAt, cursor.id] : []), ...(opts.memberId !== undefined ? [opts.memberId] : []), limit + 1) as unknown as Row[];
  const page = rows.slice(0, limit);

  // current level of each member on the page
  const xpOf = db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp FROM sessions WHERE user_id = ?');
  const levels = new Map<number, number>();
  const levelOf = (userId: number) => {
    let level = levels.get(userId);
    if (level === undefined) {
      level = levelFor((xpOf.get(userId) as { xp: number }).xp).level;
      levels.set(userId, level);
    }
    return level;
  };

  const items = page.map((r): FeedItem => ({
    id: r.id,
    member: { id: r.user_id, name: r.member_name, level: levelOf(r.user_id) },
    workoutName: r.workout_name,
    date: r.local_date,
    finishedAt: r.finished_at,
    durationSeconds: Math.max(0, Math.round((r.finished_at - r.started_at) / 1000)),
    setsDone: r.sets_done,
    volume: round(r.volume, 2),
    exercises: r.exercises,
    strengthOnly: r.off_strength === 0,
    xp: r.xp,
    records: r.records,
    likes: r.likes,
    liked: r.liked === 1,
    mine: r.user_id === viewerId,
  }));
  const last = page[page.length - 1];
  return { items, next: rows.length > limit && last ? encodeCursor({ finishedAt: last.finished_at, id: last.id }) : null };
}
