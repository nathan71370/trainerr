/** Likes on finished sessions. A member may like any member's session but not their own. */
import type { DatabaseSync } from 'node:sqlite';

export const likeCount = (db: DatabaseSync, sessionId: number): number =>
  (db.prepare('SELECT COUNT(*) AS n FROM session_likes WHERE session_id = ?').get(sessionId) as { n: number }).n;

export const hasLiked = (db: DatabaseSync, sessionId: number, userId: number): boolean =>
  db.prepare('SELECT 1 FROM session_likes WHERE session_id = ? AND user_id = ?').get(sessionId, userId) !== undefined;

/**
 * Idempotent. `first` is true only the first time this member ever likes this session: `like_pushes` outlives an
 * unlike, so unliking then liking again does not count as a first like (one notification per liker per session).
 */
export function likeSession(db: DatabaseSync, sessionId: number, userId: number, now: number): { likes: number; first: boolean } {
  let first: boolean;
  db.exec('BEGIN');
  try {
    db.prepare('INSERT OR IGNORE INTO session_likes (session_id, user_id, created_at) VALUES (?, ?, ?)').run(sessionId, userId, now);
    first = db.prepare('INSERT OR IGNORE INTO like_pushes (session_id, user_id) VALUES (?, ?)').run(sessionId, userId).changes === 1;
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return { likes: likeCount(db, sessionId), first };
}

export function unlikeSession(db: DatabaseSync, sessionId: number, userId: number): { likes: number } {
  db.prepare('DELETE FROM session_likes WHERE session_id = ? AND user_id = ?').run(sessionId, userId);
  return { likes: likeCount(db, sessionId) };
}

/** Who liked the session, oldest like first. */
export function likers(db: DatabaseSync, sessionId: number): { id: number; name: string }[] {
  return db
    .prepare(
      `SELECT u.id, u.name FROM session_likes l JOIN users u ON u.id = l.user_id
       WHERE l.session_id = ? ORDER BY l.created_at, u.id`,
    )
    .all(sessionId) as { id: number; name: string }[];
}
