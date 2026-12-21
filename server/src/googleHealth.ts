/**
 * Body weight read from Google Health (Google Health API): the member connects their Google account once,
 * then their weighings arrive by themselves. Private like the body weight itself: only its member reads any of it.
 *
 * The refresh token is kept sealed with the server's key box (SECRET_KEY), like the AI keys. Requests only ever
 * go to three fixed Google hosts, with a deadline, and no token is ever logged or returned.
 */
import { randomBytes } from 'node:crypto';
import type { Context, Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import type { KeyBox } from './ai/keyBox.ts';
import { cleanBodyKg, recordBodyWeight } from './bodyWeight.ts';

/** `source` of the body weights this module writes. */
export const SOURCE = 'google-health';
export const SCOPE = 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const WEIGHTS_URL = 'https://health.googleapis.com/v4/users/me/dataTypes/weight/dataPoints';
const HOSTS = new Set(['accounts.google.com', 'oauth2.googleapis.com', 'health.googleapis.com']);

const DAY_MS = 86_400_000;
const TIMEOUT_MS = 10_000;
const STATE_MS = 10 * 60_000;
const MAX_STATES = 500;
/** the first import goes back a year */
const FIRST_IMPORT_MS = 365 * DAY_MS;
/** each later import starts two days before the newest sample known: a weighing synced late by the phone is not missed */
const OVERLAP_MS = 2 * DAY_MS;
/** a connected member is imported at most this often by the background beat */
export const SYNC_EVERY_MS = 6 * 3_600_000;
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

const REVOKED = 'Google a retiré l’accès : reconnecte Google Health.';
const UNREADABLE = 'Le lien avec Google Health n’est plus lisible sur ce serveur : reconnecte Google Health.';
const NO_ANSWER = 'Google Health n’a pas répondu. Nouvel essai plus tard.';
const REFUSED = 'Google Health a refusé la lecture de ton poids. Nouvel essai plus tard.';

export interface GoogleHealthConfig {
  clientId: string;
  clientSecret: string;
  /** public origin of the app: the redirect URI is `<appUrl>/api/google-health/callback` */
  appUrl: string;
  /** seals the refresh tokens */
  box: KeyBox;
  /** tests: a fake Google */
  fetch?: typeof fetch;
}

/** What the client reads; never a token. */
export interface GoogleHealthStatus {
  /** the server is set up for it */
  available: boolean;
  connected: boolean;
  /** last import that worked (ms) */
  lastSyncAt: number | null;
  lastError: string | null;
  /** body weights that come from Google Health */
  imported: number;
}

/**
 * The configuration from the environment, or null when the feature is off: it needs GOOGLE_HEALTH_CLIENT_ID,
 * GOOGLE_HEALTH_CLIENT_SECRET, APP_URL (an http(s) origin) and the key box (SECRET_KEY).
 */
export function googleHealthFromEnv(env: Record<string, string | undefined>, box: KeyBox | null): GoogleHealthConfig | null {
  const clientId = env.GOOGLE_HEALTH_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_HEALTH_CLIENT_SECRET?.trim();
  const appUrl = env.APP_URL?.trim();
  if (!clientId || !clientSecret || !appUrl || !box) return null;
  try {
    const url = new URL(appUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return { clientId, clientSecret, appUrl: url.origin, box };
  } catch {
    return null;
  }
}

// ---- reading what Google returns ----

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const pad = (n: number) => String(n).padStart(2, '0');

/** One weighing: when it was taken (ms), the member's local day and the weight in kg, one decimal. */
export type Sample = { at: number; day: string; kg: number };

/**
 * A data point of the `weight` type as a sample, or null when anything needed is missing or odd (the point is skipped).
 * The local day comes from the sample time and its UTC offset ("3600s"), else from the civil date, else it is the UTC day.
 */
export function sampleOf(point: unknown): Sample | null {
  const weight = obj(obj(point)?.weight);
  if (!weight) return null;
  // an int64 may come as a string
  const raw = weight.weightGrams;
  const grams = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
  const kg = Number.isFinite(grams) ? cleanBodyKg(grams / 1000) : undefined;
  if (kg === undefined) return null;
  const time = obj(weight.sampleTime);
  const at = typeof time?.physicalTime === 'string' ? Date.parse(time.physicalTime) : NaN;
  if (!Number.isFinite(at)) return null;
  const offset = typeof time?.utcOffset === 'string' ? /^(-?\d+(?:\.\d+)?)s$/.exec(time.utcOffset) : null;
  const seconds = offset ? Number(offset[1]) : NaN;
  if (Number.isFinite(seconds) && Math.abs(seconds) <= 18 * 3600) return { at, kg, day: new Date(at + seconds * 1000).toISOString().slice(0, 10) };
  const civil = obj(obj(time?.civilTime)?.date);
  const { year, month, day } = civil ?? {};
  if (Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)) {
    const text = `${String(year).padStart(4, '0')}-${pad(month as number)}-${pad(day as number)}`;
    if (!Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && (year as number) >= 1900 && (year as number) <= 9999) return { at, kg, day: text };
  }
  return { at, kg, day: new Date(at).toISOString().slice(0, 10) };
}

/** For each local day, the latest sample of that day; oldest day first. */
export function latestPerDay(samples: Sample[]): Sample[] {
  const byDay = new Map<string, Sample>();
  for (const s of samples) {
    const known = byDay.get(s.day);
    if (!known || s.at > known.at) byDay.set(s.day, s);
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

// ---- the service ----

/** Why an import failed: `revoked` = the access is gone for good, `unreadable` = the stored token no longer opens, `refused` = Google said no, `network` = no usable answer. */
class GoogleError extends Error {
  kind: 'revoked' | 'unreadable' | 'refused' | 'network';
  constructor(kind: GoogleError['kind']) {
    super(kind);
    this.name = 'GoogleError';
    this.kind = kind;
  }
}

type Row = { user_id: number; token_cipher: Uint8Array | null; last_sync_at: number | null; last_try_at: number | null; last_sample_at: number | null; last_error: string | null };

export function createGoogleHealth(o: { db: DatabaseSync; config: GoogleHealthConfig; now: () => number }) {
  const { db, config, now } = o;
  const doFetch = config.fetch ?? fetch;
  const redirectUri = `${config.appUrl}/api/google-health/callback`;

  const rowOf = (userId: number) => db.prepare('SELECT * FROM google_health WHERE user_id = ?').get(userId) as Row | undefined;
  const importedOf = (userId: number) => (db.prepare('SELECT COUNT(*) AS n FROM body_weights WHERE user_id = ? AND source = ?').get(userId, SOURCE) as { n: number }).n;
  const setError = (userId: number, message: string) => db.prepare('UPDATE google_health SET last_error = ? WHERE user_id = ?').run(message, userId);
  /** the token is forgotten, the reason stays for the Settings screen */
  const disconnect = (userId: number, message: string | null) => db.prepare('UPDATE google_health SET token_cipher = NULL, last_error = ? WHERE user_id = ?').run(message, userId);

  /** One request to Google: fixed hosts only, 10 s at most, redirects never followed. The JSON body, or a GoogleError. */
  async function google(url: string, init: RequestInit): Promise<{ status: number; body: Obj }> {
    if (!HOSTS.has(new URL(url).host)) throw new GoogleError('network');
    let res: Response;
    try {
      res = await doFetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new GoogleError('network');
    }
    const body = obj(await res.json().catch(() => null)) ?? {};
    return { status: res.status, body };
  }
  const form = (fields: Record<string, string>): RequestInit => ({
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });

  /** An access token from the token endpoint. `invalid_grant`: the refresh token (or the code) is no longer accepted. */
  async function token(fields: Record<string, string>): Promise<{ access: string; refresh: string | null }> {
    const r = await google(TOKEN_URL, form({ client_id: config.clientId, client_secret: config.clientSecret, ...fields }));
    if (r.status >= 400 && r.status < 500 && r.body.error === 'invalid_grant') throw new GoogleError('revoked');
    if (r.status !== 200 || typeof r.body.access_token !== 'string' || !r.body.access_token) throw new GoogleError(r.status >= 500 ? 'network' : 'refused');
    return { access: r.body.access_token, refresh: typeof r.body.refresh_token === 'string' && r.body.refresh_token ? r.body.refresh_token : null };
  }

  /** Every weighing since `fromMs`, read page after page. */
  async function readSamples(access: string, fromMs: number): Promise<Sample[]> {
    const filter = `weight.sample_time.physical_time >= "${new Date(fromMs).toISOString().replace(/\.\d{3}Z$/, 'Z')}"`;
    const out: Sample[] = [];
    let pageToken: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const query = new URLSearchParams({ filter, pageSize: String(PAGE_SIZE), ...(pageToken ? { pageToken } : {}) });
      const r = await google(`${WEIGHTS_URL}?${query}`, { method: 'GET', headers: { authorization: `Bearer ${access}` } });
      if (r.status !== 200) throw new GoogleError(r.status >= 500 || r.status === 429 ? 'network' : 'refused');
      const points = Array.isArray(r.body.dataPoints) ? r.body.dataPoints : [];
      for (const p of points) {
        const s = sampleOf(p);
        if (s) out.push(s);
      }
      pageToken = typeof r.body.nextPageToken === 'string' && r.body.nextPageToken ? r.body.nextPageToken : null;
      if (!pageToken) break;
    }
    return out;
  }

  /** Writes the weighings as body weights (one a day, a value typed by the member wins) and remembers how far the import went. */
  function store(userId: number, samples: Sample[]): void {
    for (const s of latestPerDay(samples)) {
      try {
        recordBodyWeight(db, userId, s.day, s.kg, SOURCE, now());
      } catch {
        // a day or a weight the app does not take: that point is skipped
      }
    }
    const newest = samples.reduce((max, s) => Math.max(max, s.at), 0);
    db.prepare('UPDATE google_health SET last_sync_at = ?, last_error = NULL, last_sample_at = MAX(COALESCE(last_sample_at, 0), ?) WHERE user_id = ?').run(now(), newest, userId);
  }

  /** The import with an access token already in hand. Never throws: the failure is stored for the Settings screen. */
  async function importWith(userId: number, access: () => Promise<string>): Promise<void> {
    const row = rowOf(userId);
    if (!row?.token_cipher) return;
    db.prepare('UPDATE google_health SET last_try_at = ? WHERE user_id = ?').run(now(), userId);
    try {
      const from = row.last_sample_at ? row.last_sample_at - OVERLAP_MS : now() - FIRST_IMPORT_MS;
      const samples = await readSamples(await access(), from);
      // disconnected while Google was answering: nothing is written
      if (!rowOf(userId)?.token_cipher) return;
      store(userId, samples);
    } catch (err) {
      const kind = err instanceof GoogleError ? err.kind : null;
      if (kind === 'revoked') disconnect(userId, REVOKED);
      else if (kind === 'unreadable') disconnect(userId, UNREADABLE);
      else if (kind) setError(userId, kind === 'refused' ? REFUSED : NO_ANSWER);
      else {
        // never the error itself: it could carry a piece of the request
        console.error(`google health: import failed (${err instanceof Error ? err.name : 'error'})`);
        setError(userId, NO_ANSWER);
      }
    }
  }

  // one import at a time per member
  const running = new Map<number, Promise<void>>();
  function sync(userId: number, access?: string): Promise<void> {
    const known = running.get(userId);
    if (known) return known;
    const job = importWith(userId, async () => {
      if (access) return access;
      const sealed = rowOf(userId)?.token_cipher;
      const refresh = sealed ? config.box.open(sealed, userId) : null;
      if (refresh === null) throw new GoogleError('unreadable');
      return (await token({ grant_type: 'refresh_token', refresh_token: refresh })).access;
    }).finally(() => running.delete(userId));
    running.set(userId, job);
    return job;
  }

  function status(userId: number): GoogleHealthStatus {
    const r = rowOf(userId);
    return { available: true, connected: !!r?.token_cipher, lastSyncAt: r?.last_sync_at ?? null, lastError: r?.last_error ?? null, imported: importedOf(userId) };
  }

  // ---- the consent screen: a random `state` bound to the member, used once, good for 10 minutes ----
  const states = new Map<string, { userId: number; expires: number }>();
  function newState(userId: number): string {
    for (const [k, v] of states) if (v.expires <= now()) states.delete(k);
    // a member who taps many times only keeps the latest ones
    while (states.size >= MAX_STATES) states.delete(states.keys().next().value as string);
    const state = randomBytes(24).toString('base64url');
    states.set(state, { userId, expires: now() + STATE_MS });
    return state;
  }
  function takeState(state: string | undefined, userId: number): boolean {
    const known = state ? states.get(state) : undefined;
    if (!known || known.userId !== userId) return false;
    states.delete(state!);
    return known.expires > now();
  }

  return {
    status,
    connected: (userId: number) => !!rowOf(userId)?.token_cipher,

    /** The address of Google's consent screen for that member. */
    connectUrl(userId: number): string {
      const query = new URLSearchParams({
        client_id: config.clientId, redirect_uri: redirectUri, response_type: 'code', scope: SCOPE,
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state: newState(userId),
      });
      return `${AUTH_URL}?${query}`;
    },

    /**
     * Back from the consent screen: the code becomes a refresh token (kept sealed), then the last 365 days are imported.
     * `connected`, or why not: `state` (not this member's request, used or too old), `denied` (no code), `failed`.
     */
    async finish(userId: number, q: { state?: string; code?: string }): Promise<'connected' | 'state' | 'denied' | 'failed'> {
      if (!takeState(q.state, userId)) return 'state';
      if (!q.code) return 'denied';
      let got: { access: string; refresh: string | null };
      try {
        got = await token({ grant_type: 'authorization_code', code: q.code, redirect_uri: redirectUri });
      } catch (err) {
        if (!(err instanceof GoogleError)) console.error(`google health: connection failed (${err instanceof Error ? err.name : 'error'})`);
        return 'failed';
      }
      // without a refresh token nothing could be imported later
      if (!got.refresh) return 'failed';
      db.prepare(
        `INSERT INTO google_health (user_id, token_cipher, connected_at, last_sync_at, last_try_at, last_sample_at, last_error) VALUES (?, ?, ?, NULL, NULL, NULL, NULL)
         ON CONFLICT(user_id) DO UPDATE SET token_cipher = excluded.token_cipher, connected_at = excluded.connected_at, last_sync_at = NULL, last_try_at = NULL, last_sample_at = NULL, last_error = NULL`,
      ).run(userId, config.box.seal(got.refresh, userId), now());
      await sync(userId, got.access);
      return 'connected';
    },

    /** « Importer maintenant ». Never rejects. */
    syncNow: (userId: number) => sync(userId),

    /** Forgets the token (asking Google to revoke it, without waiting on its answer being a yes); the imported weights stay. */
    async disconnect(userId: number): Promise<void> {
      const sealed = rowOf(userId)?.token_cipher;
      const refresh = sealed ? config.box.open(sealed, userId) : null;
      db.prepare('DELETE FROM google_health WHERE user_id = ?').run(userId);
      if (refresh) await google(REVOKE_URL, form({ token: refresh })).catch(() => {});
    },

    /** The background beat: each connected member whose last try is 6 hours old or more, one after the other. Never rejects. */
    async tick(nowMs: number): Promise<void> {
      try {
        const due = db.prepare('SELECT user_id FROM google_health WHERE token_cipher IS NOT NULL AND COALESCE(last_try_at, 0) <= ? ORDER BY user_id').all(nowMs - SYNC_EVERY_MS) as { user_id: number }[];
        for (const { user_id } of due) await sync(user_id);
      } catch (err) {
        console.error(`google health: tick failed (${err instanceof Error ? err.name : 'error'})`);
      }
    },
  };
}
export type GoogleHealth = ReturnType<typeof createGoogleHealth>;

/** Where the callback sends the member back: the Settings screen, with what happened. */
const backTo = (outcome: string) => `/?settings=google-health&gh=${outcome}`;

/**
 * `GET /api/google-health` (status), `GET …/connect` (to Google), `GET …/callback` (back from Google), `POST …/sync`
 * and `DELETE /api/google-health`. `service` null: the server is not set up for it (status says so, the rest is 404).
 */
export function googleHealthRoutes(app: Hono, o: { service: GoogleHealth | null; me: (c: Context) => number }): void {
  const { service, me } = o;
  const OFF: GoogleHealthStatus = { available: false, connected: false, lastSyncAt: null, lastError: null, imported: 0 };

  app.use('/api/google-health/*', async (c, next) => {
    await next();
    c.res.headers.set('Cache-Control', 'private, no-store');
  });
  app.use('/api/google-health', async (c, next) => {
    await next();
    c.res.headers.set('Cache-Control', 'private, no-store');
  });

  app.get('/api/google-health', (c) => c.json(service ? service.status(me(c)) : OFF));

  app.get('/api/google-health/connect', (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    return c.redirect(service.connectUrl(me(c)), 302);
  });

  app.get('/api/google-health/callback', async (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    const outcome = await service.finish(me(c), { state: c.req.query('state'), code: c.req.query('code') });
    return c.redirect(backTo(outcome), 302);
  });

  app.post('/api/google-health/sync', async (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    const uid = me(c);
    if (!service.connected(uid)) return c.json({ error: 'Google Health n’est pas connecté.' }, 409);
    await service.syncNow(uid);
    return c.json(service.status(uid));
  });

  app.delete('/api/google-health', async (c) => {
    if (!service) return c.json({ error: 'indisponible' }, 404);
    await service.disconnect(me(c));
    return c.json(service.status(me(c)));
  });
}
