/**
 * Upload of the sessions to Garmin Connect, with no possible duplicate:
 *  - each session keeps the id of its Garmin activity as soon as it is created;
 *  - only sessions without a link (or whose sets are not confirmed) are sent;
 *  - a single upload runs at a time, and it stops at the first refusal from Garmin;
 *  - before creating, the bridge looks for an activity already there at the same time.
 */
import type { DatabaseSync } from 'node:sqlite';
import { getUserSetting, setUserSetting } from './db.ts';
import { buildActivity, buildExerciseSets, localStart, type ActivityKind, type SyncSession, type SyncSet } from './garmin.ts';

export type BridgeReply = { ok: true; [k: string]: unknown } | { ok: false; error: string; kind?: 'auth' | 'rate' | 'other' };

export interface BridgeSession {
  send(cmd: Record<string, unknown>): Promise<BridgeReply>;
  close(): Promise<void>;
}

/** Access to Garmin Connect; the real implementation starts the Python bridge. */
export interface GarminBridge {
  available: boolean;
  open(): Promise<BridgeSession>;
}

export interface GarminStatus {
  /** the Python bridge is installed on this server */
  available: boolean;
  connected: boolean;
  name: string | null;
  /** a login is waiting for the two-factor code */
  needsMfa: boolean;
  total: number;
  sent: number;
  pending: number;
  running: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
}

export class GarminError extends Error {}

export type GarminSync = ReturnType<typeof createGarminSync>;

const NAME_KEY = 'garmin:name';
const MFA_TTL_MS = 10 * 60 * 1000;

interface PendingRow {
  id: number;
  workout_name: string;
  subtitle: string;
  local_date: string;
  started_at: number;
  finished_at: number;
  garmin_activity_id: string | null;
  kind: ActivityKind;
}

/** One sync per member, created on first use and kept. */
export type GarminFor = (userId: number) => GarminSync;

/**
 * Kind of a session for Garmin (`ss`, `e` = its exercise, LEFT JOINed): strength as soon as one set is strength, or was
 * deleted since, or the session has no set at all (stored before sets were required); otherwise Pilates if it has any,
 * otherwise the bike. Only a strength activity carries sets, and only its strength sets.
 */
const STRENGTH_SET = "COALESCE(e.discipline, 'strength') = 'strength'";
const setOf = (where: string) => `EXISTS (SELECT 1 FROM session_sets ss LEFT JOIN exercises e ON e.id = ss.exercise_id WHERE ss.session_id = s.id AND ${where})`;
const KIND = `CASE WHEN ${setOf(STRENGTH_SET)} OR NOT ${setOf('1')} THEN 'strength_training' WHEN ${setOf("e.discipline = 'pilates'")} THEN 'pilates' ELSE 'indoor_cycling' END`;

export function createGarminSync({ db, bridge, userId, timeZone = process.env.TRAINERR_TZ ?? 'Europe/Paris', now = () => Date.now() }: { db: DatabaseSync; bridge: GarminBridge; userId: number; timeZone?: string; now?: () => number }) {
  const q = {
    counts: db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(s.garmin_activity_id IS NOT NULL AND s.garmin_sets_ok = 1), 0) AS sent FROM sessions s WHERE s.user_id = ?`),
    pending: db.prepare(`
      SELECT s.id, s.workout_name, COALESCE(w.subtitle, '') AS subtitle, s.local_date, s.started_at, s.finished_at, s.garmin_activity_id, ${KIND} AS kind
      FROM sessions s LEFT JOIN workouts w ON w.id = s.workout_id
      WHERE s.user_id = ? AND (s.garmin_activity_id IS NULL OR s.garmin_sets_ok = 0)
      ORDER BY s.started_at, s.id`),
    sets: db.prepare(`
      SELECT ss.exercise_name, e.anim, e.garmin_category, e.garmin_name, e.slug, ss.reps, ss.seconds, ss.weight, ss.done_at
      FROM session_sets ss LEFT JOIN exercises e ON e.id = ss.exercise_id
      WHERE ss.session_id = ? AND ${STRENGTH_SET} ORDER BY ss.id`),
    link: db.prepare('UPDATE sessions SET garmin_activity_id = ?, garmin_error = NULL WHERE id = ? AND user_id = ?'),
    confirm: db.prepare('UPDATE sessions SET garmin_sets_ok = 1, garmin_error = NULL WHERE id = ? AND user_id = ?'),
    fail: db.prepare('UPDATE sessions SET garmin_error = ? WHERE id = ? AND user_id = ?'),
    forget: db.prepare('DELETE FROM user_settings WHERE user_id = ? AND key = ?'),
  };

  let running: Promise<void> | null = null;
  let wantAll = false;
  const wantIds = new Set<number>();
  let progress: { done: number; total: number } | null = null;
  let error: string | null = null;
  let mfa: { state: unknown; at: number } | null = null;

  const name = () => getUserSetting(db, userId, NAME_KEY) || null;
  const mfaPending = () => mfa !== null && now() - mfa.at < MFA_TTL_MS;

  function status(): GarminStatus {
    const c = q.counts.get(userId) as { total: number; sent: number };
    const n = name();
    return { available: bridge.available, connected: n !== null, name: n, needsMfa: mfaPending(), total: c.total, sent: c.sent, pending: c.total - c.sent, running: running !== null, progress, error };
  }

  /** A single command (login, logout) in its own bridge session. */
  async function once(cmd: Record<string, unknown>): Promise<BridgeReply & { ok: true }> {
    if (!bridge.available) throw new GarminError('Garmin n’est pas installé sur ce serveur');
    let reply: BridgeReply;
    try {
      const session = await bridge.open();
      try {
        reply = await session.send(cmd);
      } finally {
        await session.close().catch(() => {});
      }
    } catch (e) {
      throw new GarminError(e instanceof Error ? e.message : 'pont Garmin injoignable');
    }
    if (!reply.ok) throw new GarminError(reply.error);
    return reply;
  }

  function connected(reply: BridgeReply & { ok: true }): GarminStatus {
    setUserSetting(db, userId, NAME_KEY, typeof reply.name === 'string' && reply.name.trim() ? reply.name.trim() : 'compte Garmin');
    mfa = null;
    error = null;
    return status();
  }

  async function login(email: string, password: string): Promise<GarminStatus> {
    const reply = await once({ cmd: 'login', email, password });
    if (reply.needsMfa) {
      mfa = { state: reply.state, at: now() };
      return status();
    }
    return connected(reply);
  }

  async function finishMfa(code: string): Promise<GarminStatus> {
    if (!mfaPending()) throw new GarminError('aucune connexion en attente de code');
    const state = mfa!.state;
    mfa = null; // the state holds session cookies: it is only used once
    return connected(await once({ cmd: 'mfa', state, code }));
  }

  async function logout(): Promise<GarminStatus> {
    await once({ cmd: 'logout' }).catch(() => {});
    q.forget.run(userId, NAME_KEY);
    mfa = null;
    error = null;
    return status();
  }

  /** Sends a batch; false at the first refusal, so as not to insist with Garmin. */
  async function sendBatch(rows: PendingRow[]): Promise<boolean> {
    let session: BridgeSession;
    try {
      session = await bridge.open();
    } catch (e) {
      error = e instanceof Error ? e.message : 'pont Garmin injoignable';
      return false;
    }
    progress = { done: progress?.done ?? 0, total: (progress?.done ?? 0) + rows.length };
    try {
      for (const row of rows) {
        const refuse = (reply: { error: string; kind?: string }) => {
          q.fail.run(reply.error, row.id, userId);
          if (reply.kind === 'auth') {
            q.forget.run(userId, NAME_KEY);
            error = 'Garmin a refusé la connexion enregistrée : reconnecte-toi.';
          } else {
            error = `${row.workout_name} du ${row.local_date} : ${reply.error}`;
          }
          return false;
        };
        const s: SyncSession = { id: row.id, workoutName: row.workout_name, subtitle: row.subtitle, startedAt: row.started_at, finishedAt: row.finished_at };
        let activityId = row.garmin_activity_id;
        if (!activityId) {
          const local = localStart(s.startedAt, timeZone);
          const made = await session.send({ cmd: 'activity', payload: buildActivity(s, timeZone, row.kind), match: { date: local.slice(0, 10), startLocal: local.slice(0, 19), typeKey: row.kind } });
          if (!made.ok) return refuse(made);
          if (made.activityId === undefined || made.activityId === null) return refuse({ error: 'Garmin n’a pas renvoyé d’identifiant d’activité' });
          activityId = String(made.activityId);
          // the link is written right away: whatever happens next, this session will not be recreated
          q.link.run(activityId, row.id, userId);
        }
        if (row.kind !== 'strength_training') {
          // Pilates and the bike have no sets for Garmin: the activity is the whole upload
          q.confirm.run(row.id, userId);
          progress.done += 1;
          continue;
        }
        const sets = (q.sets.all(row.id) as unknown as { exercise_name: string; anim: string | null; garmin_category: string | null; garmin_name: string | null; slug: string | null; reps: number | null; seconds: number | null; weight: number | null; done_at: number | null }[]).map(
          (r): SyncSet => ({ exerciseName: r.exercise_name, anim: r.anim, garminCategory: r.garmin_category, garminName: r.garmin_name, catalogue: r.slug !== null, reps: r.reps, seconds: r.seconds, weight: r.weight, doneAt: r.done_at }),
        );
        // the strength sets only; the activity above is still the whole session, and Garmin's count is checked against these
        const payload = buildExerciseSets(s, sets);
        const sent = await session.send({ cmd: 'sets', activityId, payload });
        if (!sent.ok) return refuse(sent);
        if (sent.active !== sets.length) {
          const kept = Number(sent.active) || 0;
          return refuse({ error: `Garmin n’a gardé que ${kept} série${kept > 1 ? 's' : ''} sur ${sets.length}` });
        }
        q.confirm.run(row.id, userId);
        progress.done += 1;
      }
      error = null;
      return true;
    } catch (e) {
      error = e instanceof Error ? e.message : 'envoi interrompu';
      return false;
    } finally {
      await session.close().catch(() => {});
    }
  }

  async function drain(): Promise<void> {
    while (wantAll || wantIds.size > 0) {
      const all = wantAll;
      const ids = new Set(wantIds);
      wantAll = false;
      wantIds.clear();
      const rows = (q.pending.all(userId) as unknown as PendingRow[]).filter((r) => all || ids.has(r.id));
      if (rows.length === 0) continue;
      if (!(await sendBatch(rows))) {
        wantAll = false;
        wantIds.clear();
        return;
      }
    }
  }

  /**
   * Requests an upload: everything missing, or only the given sessions.
   * If an upload is already running, the request joins it instead of starting a second one.
   */
  function start(ids?: number[]): boolean {
    if (!bridge.available || name() === null) return false;
    if (ids) for (const id of ids) wantIds.add(id);
    else wantAll = true;
    if (!running) {
      running = drain()
        .catch((e) => {
          error = e instanceof Error ? e.message : 'envoi interrompu';
        })
        .finally(() => {
          running = null;
          progress = null;
        });
    }
    return true;
  }

  return { status, login, mfa: finishMfa, logout, start, idle: () => running ?? Promise.resolve() };
}
