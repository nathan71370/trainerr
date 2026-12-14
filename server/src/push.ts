/**
 * Web Push: subscriptions, per-member preferences and who is notified of what. The sender itself
 * (`webPush.ts`) is injected, so nothing here touches the network. Endpoints and keys never leave
 * this module except towards the sender: no log, error or response carries them.
 */
import type { DatabaseSync } from 'node:sqlite';
import { getUserSetting, setUserSetting } from './db.ts';

export interface PushMessage { title: string; body: string; url: string; tag: string }
export interface PushTarget { endpoint: string; p256dh: string; auth: string }
export interface PushSender { publicKey: string; send(to: PushTarget, msg: PushMessage): Promise<'ok' | 'gone' | 'failed'> }
/** `sessions`: 'all', or the ids of the members whose finished sessions notify me */
export interface NotificationPrefs { sessions: 'all' | number[]; likes: boolean }

export const DEFAULT_PREFS: NotificationPrefs = { sessions: 'all', likes: true };
const PREFS_KEY = 'notifications';
const MAX_SUBSCRIPTIONS = 10;
const MAX_ENDPOINT = 2000;
/** no push for a session that ended longer ago than this when it is saved (offline for a day, history upload) */
export const FRESH_SESSION_MS = 12 * 3_600_000;
const TITLE = 'Trainerr';

const isId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

/** A full preferences object, or undefined when invalid; member ids are deduplicated. */
export function parsePrefs(v: unknown): NotificationPrefs | undefined {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const { sessions, likes } = v as Record<string, unknown>;
  if (typeof likes !== 'boolean') return undefined;
  if (sessions === 'all') return { sessions, likes };
  if (!Array.isArray(sessions) || sessions.length > 1000 || !sessions.every(isId)) return undefined;
  return { sessions: [...new Set(sessions)], likes };
}

export function readPrefs(db: DatabaseSync, userId: number): NotificationPrefs {
  const raw = getUserSetting(db, userId, PREFS_KEY);
  if (raw === undefined) return { ...DEFAULT_PREFS };
  try {
    return parsePrefs(JSON.parse(raw)) ?? { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

/** Members that do not exist are dropped before saving. */
export function savePrefs(db: DatabaseSync, userId: number, prefs: NotificationPrefs): NotificationPrefs {
  const known = db.prepare('SELECT 1 FROM users WHERE id = ?');
  const clean: NotificationPrefs = prefs.sessions === 'all' ? prefs : { ...prefs, sessions: prefs.sessions.filter((id) => known.get(id) !== undefined) };
  setUserSetting(db, userId, PREFS_KEY, JSON.stringify(clean));
  return clean;
}

// ---- subscriptions ----

const KEY = /^[A-Za-z0-9_-]{1,200}={0,2}$/;

/** A subscription sent by a browser (PushSubscription.toJSON()), or undefined when invalid. */
export function parseSubscription(v: unknown): PushTarget | undefined {
  if (v === null || typeof v !== 'object') return undefined;
  const { endpoint, keys } = v as Record<string, unknown>;
  if (typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT) return undefined;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return undefined;
  if (keys === null || typeof keys !== 'object') return undefined;
  const { p256dh, auth } = keys as Record<string, unknown>;
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || !KEY.test(p256dh) || !KEY.test(auth)) return undefined;
  return { endpoint, p256dh, auth };
}

/** Upsert on the endpoint, moving it to this member; keeps the member's newest MAX_SUBSCRIPTIONS. */
export function saveSubscription(db: DatabaseSync, userId: number, t: PushTarget, now: number): void {
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at`,
    ).run(userId, t.endpoint, t.p256dh, t.auth, now);
    db.prepare(
      `DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN
         (SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?)`,
    ).run(userId, userId, MAX_SUBSCRIPTIONS);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Only the member's own subscription is deleted; someone else's endpoint is left alone, silently. */
export function deleteSubscription(db: DatabaseSync, userId: number, endpoint: string): void {
  db.prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?').run(userId, endpoint);
}

type SubRow = PushTarget & { id: number };
const subscriptionsOf = (db: DatabaseSync, userIds: number[]): SubRow[] => {
  const q = db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? ORDER BY id');
  return userIds.flatMap((id) => q.all(id) as unknown as SubRow[]);
};

/** Sends to every device concurrently; 'gone' deletes that subscription. Never rejects. Returns how many were accepted. */
async function deliver(db: DatabaseSync, push: PushSender, subs: SubRow[], msg: PushMessage): Promise<number> {
  const results = await Promise.allSettled(
    subs.map(async (s) => {
      const r = await push.send({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, msg);
      if (r === 'gone') db.prepare('DELETE FROM push_subscriptions WHERE id = ? AND endpoint = ?').run(s.id, s.endpoint);
      return r;
    }),
  );
  const failed = results.filter((r) => r.status === 'rejected' || r.value === 'failed').length;
  if (failed) console.error(`push: ${failed} of ${subs.length} notification(s) not delivered`);
  return results.filter((r) => r.status === 'fulfilled' && r.value === 'ok').length;
}

/** Runs a notification job; any error is logged without detail (it could carry an endpoint), never thrown. */
async function safely<T>(what: string, job: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await job();
  } catch (e) {
    console.error(`push: ${what} failed (${e instanceof Error ? e.name : 'error'})`);
    return fallback;
  }
}

/** keeps the payload small whatever the names */
const clip = (s: string, max = 80) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

// ---- what is sent ----

interface SessionFacts { id: number; user_id: number; workout_name: string; started_at: number; finished_at: number; member_name: string; sets_done: number }
const sessionFacts = (db: DatabaseSync, sessionId: number) =>
  db
    .prepare(
      `SELECT s.id, s.user_id, s.workout_name, s.started_at, s.finished_at, u.name AS member_name,
              (SELECT COUNT(*) FROM session_sets ss WHERE ss.session_id = s.id) AS sets_done
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .get(sessionId) as SessionFacts | undefined;

/**
 * A member finished a session: every other member who follows them is notified, on each of their devices.
 * Nothing when the session ended more than 12 hours before `now`. Never rejects.
 */
export function notifySessionFinished(db: DatabaseSync, push: PushSender, sessionId: number, now: number): Promise<void> {
  return safely('session notification', async () => {
    const s = sessionFacts(db, sessionId);
    if (!s || now - s.finished_at > FRESH_SESSION_MS) return;
    const others = (db.prepare('SELECT id FROM users WHERE id <> ? ORDER BY id').all(s.user_id) as { id: number }[]).map((u) => u.id);
    const recipients = others.filter((id) => {
      const p = readPrefs(db, id).sessions;
      return p === 'all' || p.includes(s.user_id);
    });
    const minutes = Math.max(1, Math.round((s.finished_at - s.started_at) / 60_000));
    const sets = `${s.sets_done} ${s.sets_done === 1 ? 'série' : 'séries'}`;
    await deliver(db, push, subscriptionsOf(db, recipients), {
      title: TITLE,
      body: `${clip(s.member_name)} a terminé ${clip(s.workout_name)} · ${minutes} min · ${sets}`,
      url: `/?session=${s.id}`,
      tag: `session-${s.id}`,
    });
  }, undefined);
}

/** A member liked a session for the first time: its owner is notified, unless they turned likes off. Never rejects. */
export function notifySessionLiked(db: DatabaseSync, push: PushSender, sessionId: number, likerId: number): Promise<void> {
  return safely('like notification', async () => {
    const s = sessionFacts(db, sessionId);
    const liker = db.prepare('SELECT name FROM users WHERE id = ?').get(likerId) as { name: string } | undefined;
    if (!s || !liker || s.user_id === likerId || !readPrefs(db, s.user_id).likes) return;
    await deliver(db, push, subscriptionsOf(db, [s.user_id]), {
      title: TITLE,
      body: `${clip(liker.name)} a aimé ta séance ${clip(s.workout_name)}`,
      url: `/?session=${s.id}`,
      tag: `like-${s.id}-${likerId}`,
    });
  }, undefined);
}

/** A test notification to the member's own devices; resolves to how many were accepted. Never rejects. */
export function notifyTest(db: DatabaseSync, push: PushSender, userId: number): Promise<number> {
  return safely('test notification', () =>
    deliver(db, push, subscriptionsOf(db, [userId]), { title: TITLE, body: 'Les notifications marchent.', url: '/', tag: 'test' }), 0);
}
