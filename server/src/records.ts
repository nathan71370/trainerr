/** Personal records of a finished session, against the member's own earlier sessions. */
import type { DatabaseSync } from 'node:sqlite';
import { bestOf, compareSets, keyOf, type BestSet } from './weekly.ts';

interface SetRow extends BestSet {
  exercise_id: number | null;
  exercise_name: string;
}

/**
 * Number of exercises of the session whose best performed set beats the member's best on that exercise
 * over all their sessions finished earlier (by finished_at, then id for sessions finished at the same time).
 * An exercise with no earlier history is not a record. Read only.
 */
export function sessionRecords(db: DatabaseSync, sessionId: number): number {
  const s = db.prepare('SELECT user_id, finished_at FROM sessions WHERE id = ?').get(sessionId) as { user_id: number; finished_at: number } | undefined;
  if (!s) return 0;
  const sets = db
    .prepare('SELECT exercise_id, exercise_name, reps, seconds, weight FROM session_sets WHERE session_id = ?')
    .all(sessionId) as unknown as SetRow[];
  const groups = new Map<string, SetRow[]>();
  for (const r of sets) {
    const k = keyOf(r);
    const list = groups.get(k);
    if (list) list.push(r);
    else groups.set(k, [r]);
  }
  const earlier = (where: string) =>
    db.prepare(
      `SELECT ss.reps, ss.seconds, ss.weight FROM session_sets ss JOIN sessions s ON s.id = ss.session_id
       WHERE ${where} AND s.user_id = ? AND (s.finished_at < ? OR (s.finished_at = ? AND s.id < ?))`,
    );
  const byId = earlier('ss.exercise_id = ?');
  const byName = earlier('ss.exercise_id IS NULL AND ss.exercise_name = ?');
  let records = 0;
  for (const list of groups.values()) {
    const best = bestOf(list);
    if (!best) continue;
    const { exercise_id, exercise_name } = list[0];
    const history = (exercise_id === null ? byName.all(exercise_name, s.user_id, s.finished_at, s.finished_at, sessionId) : byId.all(exercise_id, s.user_id, s.finished_at, s.finished_at, sessionId)) as unknown as BestSet[];
    const previous = bestOf(history);
    if (previous && compareSets(best, previous) > 0) records++;
  }
  return records;
}
