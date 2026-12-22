import { timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { FEED_MAX_LIMIT, FEED_DEFAULT_LIMIT } from './feed.ts';

/**
 * The activity feed for another app (a dashboard that mixes the feeds of several apps): what every member already
 * sees in the feed, one line per finished session, read only. Nothing else of a session leaves through here.
 *
 * Its own token, FEED_TOKEN: MCP_TOKEN reads one member's private data and must not open this, nor the reverse.
 */
export interface FeedLine {
  id: string;
  /** when the session was finished, in milliseconds */
  at: number;
  who: string;
  action: 'trained';
  title: string;
  /** the duration in whole minutes */
  detail: string;
  path: string;
}

function tokenMatches(header: string | null, expected: string): boolean {
  const m = header?.match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const a = Buffer.from(m[1].trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function feedLines(db: DatabaseSync, limit: number): FeedLine[] {
  const rows = db
    .prepare(
      `SELECT s.id, u.name, s.workout_name, s.started_at, s.finished_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       ORDER BY s.finished_at DESC, s.id DESC LIMIT ?`,
    )
    .all(limit) as { id: number; name: string; workout_name: string; started_at: number; finished_at: number }[];
  return rows.map((r) => ({
    id: `session-${r.id}`,
    at: r.finished_at,
    who: r.name,
    action: 'trained',
    title: r.workout_name,
    detail: String(Math.max(0, Math.round((r.finished_at - r.started_at) / 60_000))),
    path: '/',
  }));
}

/** `social`: the app runs with sign-in. Alone there is no feed in the app either, so there is none here. */
export function handleFeedRequest(req: Request, db: DatabaseSync, social: boolean): Response {
  const expected = process.env.FEED_TOKEN?.trim();
  if (!expected || !social) return Response.json({ error: 'api_disabled' }, { status: 503 });
  if (!tokenMatches(req.headers.get('authorization'), expected)) {
    return Response.json({ error: 'invalid_token' }, { status: 401, headers: { 'www-authenticate': 'Bearer realm="trainerr"' } });
  }
  const asked = Number(new URL(req.url).searchParams.get('limit') ?? FEED_DEFAULT_LIMIT);
  const limit = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, FEED_MAX_LIMIT) : FEED_DEFAULT_LIMIT;
  return Response.json({ items: feedLines(db, limit) });
}
