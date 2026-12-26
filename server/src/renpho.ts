/**
 * Body composition from a Renpho scale, read from the Renpho cloud (unofficial protocol, see renphoCloud.ts): the member
 * gives their Renpho login once, then their weigh-ins arrive by themselves. Private like the body weight itself: only
 * its member reads any of it.
 *
 * There is no OAuth at Renpho: the login itself (e-mail and password) is kept, sealed with the server's key box
 * (SECRET_KEY) like the AI keys, and so is the session token, reused until the cloud says it is dead (its `expAt` is
 * not trusted). Renpho keeps one session per account: a login signs the member's phone app out, and a sign-in on the
 * phone ends the session kept here. So there are as few logins as possible: the background beat reads by itself only
 * as often as the member chose (each night, each week, or never), only at night, and logs in again at most once in 20 hours (a nightly read logs in every night);
 * « Synchroniser » not within the hour after a login; a token refused right after the login that gave it is an
 * unexpected answer, not a reason for another one. A password or a token is never logged, never returned, never in an
 * error.
 */
import type { Context, Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import type { KeyBox } from './ai/keyBox.ts';
import { recordBodyWeight } from './bodyWeight.ts';
import { localStart } from './garmin.ts';
import { RENPHO, countMeasures, dayMeasures, deleteMeasures, knownIds, measureOf, saveMeasures, type BodyMeasure } from './bodyMeasures.ts';
import { createRenphoCloud, PAGE_SIZE, RenphoError, type RawMeasure, type RenphoErrorKind, type RenphoSession } from './renphoCloud.ts';

/** the background beat does not try a member again within this time, whatever came of it */
const TRY_EVERY_MS = 6 * 3_600_000;
/** How often the beat reads a member by itself: each night, each week, or never (« Synchroniser » only). */
export type RenphoAuto = 'daily' | 'weekly' | 'manual';
const RENPHO_AUTOS: readonly RenphoAuto[] = ['daily', 'weekly', 'manual'];
/** the last import that worked must be this old for the beat to read again: a little less than the period, so that a read late in one night does not push the next one a night further */
const AUTO_EVERY_MS = { daily: 20 * 3_600_000, weekly: (6 * 24 + 12) * 3_600_000 };
/** the beat reads only at night, local time: from 03:00 to 05:00 (excluded) */
const NIGHT_FROM_HOUR = 3;
const NIGHT_TO_HOUR = 5;
/** pages read per store and per import: a long history comes in over several imports */
const MAX_PAGES = 50;
const MAX_FIELD = 200;

const CREDENTIALS = 'Renpho a refusé l’identifiant ou le mot de passe : reconnecte ta balance.';
const WRONG_LOGIN = 'Renpho a refusé l’identifiant ou le mot de passe.';
const NO_ANSWER = 'Renpho n’a pas répondu. Nouvel essai plus tard.';
const UNEXPECTED = 'Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard.';
const RATE = 'Renpho limite les essais pour le moment. Nouvel essai plus tard.';
const UNREADABLE = 'Le lien avec Renpho n’est plus lisible sur ce serveur : reconnecte ta balance.';
const BAD_LOGIN = 'Indique l’e-mail et le mot de passe de ton compte Renpho (200 caractères au plus).';
const BAD_AUTO = 'Choix de lecture automatique inconnu.';
const NOT_CONNECTED = 'Renpho n’est pas connecté.';
/** a failure of this server (the database, a bug): not Renpho's doing */
const SERVER_FAILED = 'L’import a échoué sur le serveur. Nouvel essai plus tard.';
/** how long to stay away after a 429 that did not say */
const RATE_FALLBACK_MS = 15 * 60_000;
/** the background beat logs in again at most this often: less than a day, so that a nightly read can log in every night */
const BEAT_LOGIN_EVERY_MS = 20 * 3_600_000;
/** « Synchroniser » does not log in again within this time after a login */
const SYNC_LOGIN_EVERY_MS = 3_600_000;
const BEAT_TOO_SOON = 'La session Renpho a pris fin (connexion depuis l’application ?). Nouvel essai demain, ou appuie sur Synchroniser.';
const SYNC_TOO_SOON = 'La session Renpho vient d’être refusée. Réessaie dans une heure.';

export interface RenphoConfig {
  /** seals the login and the token */
  box: KeyBox;
  /** tests: a fake cloud */
  fetch?: typeof fetch;
  /** the zone of the night window; default TRAINERR_TZ, else Europe/Paris (as for the Garmin start times) */
  timeZone?: string;
}

/** What the client reads; never a login or a token. */
export interface RenphoStatus {
  /** the server is set up for it */
  available: boolean;
  connected: boolean;
  /** last import that worked in full (ms) */
  lastSyncAt: number | null;
  lastError: string | null;
  /** measurements imported from Renpho */
  measures: number;
  /** how often the beat reads by itself */
  auto: RenphoAuto;
}

/** Why `connect` stored nothing: the HTTP status and the sentence for the member. */
export class RenphoConnectError extends Error {
  status: 400 | 502;
  constructor(status: 400 | 502, message: string) {
    super(message);
    this.name = 'RenphoConnectError';
    this.status = status;
  }
}

/** The sealed login no longer opens (another SECRET_KEY): the link is cut. */
class Unreadable extends Error {}
/** The member left (or connected again) while the cloud was answering: this import writes nothing more. */
class Gone extends Error {}
/** The token is dead and the last login is too recent for another one: the message is the sentence for the member. */
class TooSoon extends Error {}

/** Who asked for an import: the background beat, or the member (« Synchroniser », or `connect` with its own login). */
type Asker = 'beat' | 'member';

const sentenceOf = (kind: RenphoErrorKind): string =>
  kind === 'credentials' ? CREDENTIALS : kind === 'rate' ? RATE : kind === 'no-answer' ? NO_ANSWER : UNEXPECTED;

/** Only what says where it failed: the kind and the step, a code or field names; never a value. */
const logFailure = (err: unknown) =>
  console.error(err instanceof RenphoError ? `renpho: ${err.kind}${err.where ? ` (${err.where})` : ''}` : `renpho: import failed (${err instanceof Error ? err.name : 'error'})`);

type Row = {
  user_id: number; login_cipher: Uint8Array | null; token_cipher: Uint8Array | null; connected_at: number;
  last_sync_at: number | null; last_try_at: number | null; retry_after: number | null; last_error: string | null; classic_rows: string | null;
  last_login_at: number | null; auto_sync: string;
};
type Parsed = { measure: BodyMeasure; raw: RawMeasure };

export function createRenpho(o: { db: DatabaseSync; config: RenphoConfig; now: () => number }) {
  const { db, config, now } = o;
  const timeZone = config.timeZone ?? process.env.TRAINERR_TZ ?? 'Europe/Paris';
  const cloud = createRenphoCloud({ fetch: config.fetch, now });

  const rowOf = (userId: number) => db.prepare('SELECT * FROM renpho WHERE user_id = ?').get(userId) as Row | undefined;
  const setError = (userId: number, message: string) => db.prepare('UPDATE renpho SET last_error = ? WHERE user_id = ?').run(message, userId);
  /** the login and the token are forgotten, the reason stays for the Settings screen; nothing is tried until `connect` */
  const cut = (userId: number, message: string) => db.prepare('UPDATE renpho SET login_cipher = NULL, token_cipher = NULL, last_error = ? WHERE user_id = ?').run(message, userId);

  const loginOf = (userId: number, sealed: Uint8Array): { email: string; password: string } | null => {
    const text = config.box.open(sealed, userId);
    try {
      const v = text === null ? null : JSON.parse(text);
      return typeof v?.email === 'string' && typeof v?.password === 'string' ? v : null;
    } catch {
      return null;
    }
  };
  /** the sealed session, when it opens; its `expAt` is not trusted: it is used until the cloud refuses it */
  const sessionOf = (userId: number, sealed: Uint8Array | null): RenphoSession | null => {
    const text = sealed ? config.box.open(sealed, userId) : null;
    try {
      const v = text === null ? null : JSON.parse(text);
      if (typeof v?.token !== 'string' || typeof v?.renphoUserId !== 'string') return null;
      return { token: v.token, renphoUserId: v.renphoUserId, expAt: typeof v.expAt === 'number' ? v.expAt : null };
    } catch {
      return null;
    }
  };
  const sealSession = (userId: number, s: RenphoSession) => config.box.seal(JSON.stringify(s), userId);

  /**
   * One import: the body-composition store newest first, then each classic table. Never throws: the failure is stored
   * for the Settings screen. `given`: the session of a login just made (`connect`).
   */
  async function importRun(userId: number, asker: Asker, given?: RenphoSession): Promise<void> {
    const row = rowOf(userId);
    if (!row?.login_cipher) return;
    const sealedLogin = row.login_cipher;
    const link = row.connected_at;
    /** the link this import started with is still there */
    const still = () => !!db.prepare('SELECT 1 FROM renpho WHERE user_id = ? AND login_cipher IS NOT NULL AND connected_at = ?').get(userId, link);
    db.prepare('UPDATE renpho SET last_try_at = ? WHERE user_id = ?').run(now(), userId);

    // one session object for the whole import (the client keeps the table list per session object)
    let session = given ?? sessionOf(userId, row.token_cipher);
    let loggedIn = !!given;
    async function login(): Promise<RenphoSession> {
      // one login attempt per import, whatever came of it: a second need for one is an unexpected answer, nothing is sent
      if (loggedIn) throw new RenphoError('refused', undefined, 'a second login in one import');
      const creds = loginOf(userId, sealedLogin);
      if (!creds) throw new Unreadable();
      const every = asker === 'beat' ? BEAT_LOGIN_EVERY_MS : SYNC_LOGIN_EVERY_MS;
      if (row!.last_login_at !== null && now() - row!.last_login_at < every) throw new TooSoon(asker === 'beat' ? BEAT_TOO_SOON : SYNC_TOO_SOON);
      loggedIn = true;
      // counted when tried: a login that went through but whose answer was lost may have signed the phone out all the same
      db.prepare('UPDATE renpho SET last_login_at = ? WHERE user_id = ?').run(now(), userId);
      session = await cloud.login(creds.email, creds.password);
      if (!still()) throw new Gone();
      db.prepare('UPDATE renpho SET token_cipher = ? WHERE user_id = ?').run(sealSession(userId, session), userId);
      return session;
    }
    /**
     * A call with the session in hand; a dead token costs one login and one more try, once per import. A token this
     * import logged in for (or `connect` did) that is refused is an unexpected answer: no login again.
     */
    async function call<T>(f: (s: RenphoSession) => Promise<T>): Promise<T> {
      for (;;) {
        const s = session ?? (await login());
        try {
          return await f(s);
        } catch (err) {
          if (!(err instanceof RenphoError) || err.kind !== 'token') throw err;
          if (loggedIn) throw new RenphoError('refused', undefined, 'token refused right after its login');
          session = null;
        }
      }
    }

    const parse = (raws: RawMeasure[]): Parsed[] => raws.flatMap((raw) => {
      const measure = measureOf(raw);
      return measure ? [{ measure, raw }] : [];
    });
    const unknownOf = (rows: Parsed[]): Parsed[] => {
      const known = knownIds(db, userId, RENPHO, rows.map((r) => r.measure.sourceId));
      return rows.filter((r) => !known.has(r.measure.sourceId));
    };
    /** saves the new measurements, then the weight of each day they touch; nothing once the member has left */
    function write(rows: Parsed[]): void {
      if (!still()) throw new Gone();
      if (rows.length === 0) return;
      saveMeasures(db, userId, RENPHO, rows);
      for (const day of new Set(rows.map((r) => r.measure.date))) {
        const kg = dayMeasures(db, userId, { from: day, to: day })[0]?.weightKg;
        try {
          if (kg != null) recordBodyWeight(db, userId, day, kg, RENPHO, now());
        } catch (err) {
          // a weight the app does not take: that day keeps what it had; anything else is a real failure
          if (!(err instanceof RangeError)) throw err;
        }
      }
    }

    // ids met in the body-composition store during this import: their classic copy is not kept
    const bodyIds = new Set<string>();
    /** newest first: stop at the first page that brings nothing new */
    async function readBodyComposition(): Promise<void> {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const raws = await call((s) => cloud.bodyCompositionPage(s, page));
        if (raws.length === 0) return;
        const rows = parse(raws);
        for (const r of rows) bodyIds.add(r.measure.sourceId);
        const fresh = unknownOf(rows);
        write(fresh);
        if (fresh.length === 0) return;
      }
    }
    /**
     * Oldest first: each table is read from the page of the last rows read, while a page brings something new. That
     * first page, already known as a rule, never stops it. A table never read yet is read up to its end.
     */
    async function readClassic(): Promise<void> {
      const tables = await call((s) => cloud.classicTables(s));
      const counts = readCounts(row!.classic_rows);
      let budget = MAX_PAGES;
      for (const table of tables) {
        const read = counts[table];
        const first = read === undefined ? 1 : Math.floor(read / PAGE_SIZE) + 1;
        for (let page = first; budget > 0; page++) {
          budget--;
          const raws = await call((s) => cloud.classicPage(s, table, page));
          if (raws.length === 0) break;
          const fresh = unknownOf(parse(raws).filter((r) => !bodyIds.has(r.measure.sourceId)));
          write(fresh);
          counts[table] = Math.max(counts[table] ?? 0, (page - 1) * PAGE_SIZE + raws.length);
          db.prepare('UPDATE renpho SET classic_rows = ? WHERE user_id = ?').run(JSON.stringify(counts), userId);
          if (fresh.length === 0 && read !== undefined && page !== first) break;
        }
      }
    }

    try {
      // a store that fails does not keep the other from being read; the first error is the one shown
      let failed: unknown = null;
      for (const store of [readBodyComposition, readClassic]) {
        try {
          await store();
        } catch (err) {
          const stopsAll = err instanceof Gone || err instanceof Unreadable || err instanceof TooSoon || (err instanceof RenphoError && (err.kind === 'credentials' || err.kind === 'rate'));
          if (stopsAll) throw err;
          failed ??= err;
        }
      }
      if (failed !== null) throw failed;
      if (still()) db.prepare('UPDATE renpho SET last_sync_at = ?, last_error = NULL, retry_after = NULL WHERE user_id = ?').run(now(), userId);
    } catch (err) {
      if (err instanceof Gone || !still()) return;
      if (err instanceof Unreadable) return void cut(userId, UNREADABLE);
      if (err instanceof TooSoon) {
        console.error(`renpho: token dead, no login again yet (${asker})`);
        return void setError(userId, err.message);
      }
      logFailure(err);
      if (!(err instanceof RenphoError)) return void setError(userId, SERVER_FAILED);
      if (err.kind === 'credentials') cut(userId, CREDENTIALS);
      else if (err.kind === 'rate') db.prepare('UPDATE renpho SET retry_after = ?, last_error = ? WHERE user_id = ?').run(now() + (err.retryAfterMs ?? RATE_FALLBACK_MS), RATE, userId);
      else setError(userId, sentenceOf(err.kind));
    }
  }

  // one import at a time per member
  const running = new Map<number, Promise<void>>();
  function start(userId: number, asker: Asker, given?: RenphoSession): Promise<void> {
    const job: Promise<void> = importRun(userId, asker, given)
      .catch((err) => logFailure(err))
      // only its own entry: a job that ends late must not free the place of the one after it
      .finally(() => { if (running.get(userId) === job) running.delete(userId); });
    running.set(userId, job);
    return job;
  }

  function status(userId: number): RenphoStatus {
    const r = rowOf(userId);
    const auto = RENPHO_AUTOS.find((a) => a === r?.auto_sync) ?? 'weekly';
    return { available: true, connected: !!r?.login_cipher, lastSyncAt: r?.last_sync_at ?? null, lastError: r?.last_error ?? null, measures: countMeasures(db, userId, RENPHO), auto };
  }

  return {
    status,

    /**
     * Logs in first: nothing is stored when the login fails (RenphoConnectError, 400 for a refused login, 502 otherwise).
     * Then the login and the token are kept sealed and the history is imported before answering.
     */
    async connect(userId: number, email: string, password: string): Promise<RenphoStatus> {
      let session: RenphoSession;
      const loggedInAt = now();
      try {
        session = await cloud.login(email, password);
      } catch (err) {
        if (err instanceof RenphoError && err.kind === 'credentials') throw new RenphoConnectError(400, WRONG_LOGIN);
        // a login tried without a usable answer may have gone through all the same: the link already there counts it
        db.prepare('UPDATE renpho SET last_login_at = ? WHERE user_id = ?').run(loggedInAt, userId);
        logFailure(err);
        throw new RenphoConnectError(502, err instanceof RenphoError ? sentenceOf(err.kind) : SERVER_FAILED);
      }
      // an import of the link before ends first; nothing awaits between this wait and `start`, so no other job slips in
      for (let job = running.get(userId); job; job = running.get(userId)) await job;
      // connected_at tells this link from the one before: an import of the old one writes nothing more.
      // classic_rows stays: the measurements stay too, reading the classic tables resumes where it was. auto_sync stays too.
      const at = Math.max(now(), (rowOf(userId)?.connected_at ?? 0) + 1);
      db.prepare(
        `INSERT INTO renpho (user_id, login_cipher, token_cipher, connected_at, last_sync_at, last_try_at, retry_after, last_error, classic_rows, last_login_at)
         VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?)
         ON CONFLICT(user_id) DO UPDATE SET login_cipher = excluded.login_cipher, token_cipher = excluded.token_cipher, connected_at = excluded.connected_at,
           last_sync_at = NULL, last_try_at = NULL, retry_after = NULL, last_error = NULL, last_login_at = excluded.last_login_at`,
      ).run(userId, config.box.seal(JSON.stringify({ email: email.trim(), password }), userId), sealSession(userId, session), at, loggedInAt);
      await start(userId, 'member', session);
      return status(userId);
    },

    /** « Importer maintenant ». Does nothing while an import runs, or before the time Renpho asked to wait. Never rejects. */
    async sync(userId: number): Promise<RenphoStatus> {
      const row = rowOf(userId);
      if (!running.has(userId) && row?.login_cipher && (row.retry_after ?? 0) <= now()) await start(userId, 'member');
      return status(userId);
    },

    /** How often the beat reads by itself; null when the member has no link. */
    setAuto(userId: number, auto: RenphoAuto): RenphoStatus | null {
      const done = db.prepare('UPDATE renpho SET auto_sync = ? WHERE user_id = ? AND login_cipher IS NOT NULL').run(auto, userId);
      return done.changes === 0 ? null : status(userId);
    },

    /** Forgets the link (login, token, how far each table was read); `withData` also removes the measurements and the weights from Renpho. */
    leave(userId: number, withData: boolean): RenphoStatus {
      db.prepare('DELETE FROM renpho WHERE user_id = ?').run(userId);
      if (withData) deleteMeasures(db, userId, RENPHO);
      return status(userId);
    },

    /**
     * The background beat, at night only (local time): each connected member who did not choose « never », whose last
     * import that worked (else the link) is older than their period, whose last try is 6 hours old or more, and who is
     * past the wait Renpho asked for; one after the other. Each one is checked again just before its turn: a beat that
     * overlaps the one before must not import a member it just did. Never rejects.
     */
    async tick(nowMs: number): Promise<void> {
      try {
        const hour = Number(localStart(nowMs, timeZone).slice(11, 13));
        if (hour < NIGHT_FROM_HOUR || hour >= NIGHT_TO_HOUR) return;
        const DUE = `login_cipher IS NOT NULL AND COALESCE(last_try_at, 0) <= ? AND COALESCE(retry_after, 0) <= ?
          AND COALESCE(last_sync_at, connected_at) <= CASE auto_sync WHEN 'daily' THEN ? WHEN 'weekly' THEN ? ELSE -1 END`;
        const args = [nowMs - TRY_EVERY_MS, nowMs, nowMs - AUTO_EVERY_MS.daily, nowMs - AUTO_EVERY_MS.weekly];
        const due = db.prepare(`SELECT user_id FROM renpho WHERE ${DUE} ORDER BY user_id`).all(...args) as { user_id: number }[];
        const stillDue = db.prepare(`SELECT 1 FROM renpho WHERE user_id = ? AND ${DUE}`);
        for (const { user_id } of due) if (!running.has(user_id) && stillDue.get(user_id, ...args)) await start(user_id, 'beat');
      } catch (err) {
        console.error(`renpho: tick failed (${err instanceof Error ? err.name : 'error'})`);
      }
    },
  };
}
export type Renpho = ReturnType<typeof createRenpho>;

/** The rows read per classic table; an empty object when there is none or it does not parse. */
function readCounts(text: string | null): Record<string, number> {
  try {
    const v = text ? JSON.parse(text) : null;
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => Number.isSafeInteger(e[1]) && (e[1] as number) >= 0));
  } catch {
    return {};
  }
}

/**
 * `GET /api/renpho` (status), `POST …/connect` {email, password}, `POST …/sync`, `PUT …/auto` {auto} and
 * `DELETE /api/renpho` (`?data=1` also removes what was imported). `service` null: the server is not set up for it (status says so, the rest is 404).
 */
export function renphoRoutes(app: Hono, o: { service: Renpho | null; me: (c: Context) => number }): void {
  const { service, me } = o;
  const OFF: RenphoStatus = { available: false, connected: false, lastSyncAt: null, lastError: null, measures: 0, auto: 'weekly' };

  for (const path of ['/api/renpho', '/api/renpho/*']) {
    app.use(path, async (c, next) => {
      await next();
      c.res.headers.set('Cache-Control', 'private, no-store');
    });
  }

  app.get('/api/renpho', (c) => c.json(service ? service.status(me(c)) : OFF));

  app.post('/api/renpho/connect', async (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    const body = (await c.req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email || !password || email.length > MAX_FIELD || password.length > MAX_FIELD) return c.json({ error: BAD_LOGIN }, 400);
    try {
      return c.json(await service.connect(me(c), email, password));
    } catch (err) {
      if (err instanceof RenphoConnectError) return c.json({ error: err.message }, err.status);
      throw err;
    }
  });

  app.post('/api/renpho/sync', async (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    const uid = me(c);
    if (!service.status(uid).connected) return c.json({ error: NOT_CONNECTED }, 409);
    return c.json(await service.sync(uid));
  });

  app.put('/api/renpho/auto', async (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    const body = (await c.req.json().catch(() => null)) as { auto?: unknown } | null;
    const auto = RENPHO_AUTOS.find((a) => a === body?.auto);
    if (!auto) return c.json({ error: BAD_AUTO }, 400);
    const next = service.setAuto(me(c), auto);
    return next ? c.json(next) : c.json({ error: NOT_CONNECTED }, 404);
  });

  app.delete('/api/renpho', (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    return c.json(service.leave(me(c), c.req.query('data') === '1'));
  });
}
