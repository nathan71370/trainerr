/**
 * The protocol of the Renpho Health cloud, as far as reading one's own weigh-ins goes. Unofficial: there is no public
 * API, this follows what open-source clients found, and it may stop working any day. Pure: nothing is stored here,
 * `fetch` is injected, and the caller decides what a failure means.
 *
 * Every request is a POST to one fixed host, with a deadline. Its body is `{"encryptData": …}`, the JSON encrypted with
 * AES-128-ECB under a fixed key that every public client embeds (an obfuscation, not a secret), and the `data` of
 * every answer is encrypted the same way. A password or a token never goes into an error: a RenphoError only says
 * what kind of failure it was.
 */
import { createCipheriv, createDecipheriv } from 'node:crypto';

export const HOST = 'cloud.renpho.com';
const KEY = Buffer.from('ed*wijdi$h6fe3ew', 'utf8');
/** The cloud picks its cipher from this header: it must be sent on every call, the login included, and stay below 8.0.0. */
const APP_VERSION = '7.0.0';
/** Not a phone platform: the cloud is said to keep one session per platform, so the member's phone stays signed in. */
const PLATFORM = 'web';

const LOGIN = 'renpho-aggregation/user/login';
const DEVICE_COUNT = 'renpho-aggregation/device/count';
const BODY_COMPOSITION = 'RenphoHealth/scale/queryBodyCompositionMeasureData';
const CLASSIC = 'RenphoHealth/scale/queryAllMeasureDataList';

const TIMEOUT_MS = 10_000;
/** rows asked per page */
export const PAGE_SIZE = 100;
const OK = 101;
/** 403 is what a real account answers once the phone app has signed in: Renpho keeps one session per account */
const TOKEN_DEAD = new Set([401, 403, 40001]);
/**
 * The login codes that say the login itself is wrong (unknown e-mail: 106, wrong password, account locked…). Any other
 * code is an unexpected answer: a protocol change must not read as a wrong password and unlink the members.
 */
const LOGIN_REFUSED = new Set([106, 140, 1004, 1009, 20001, 20004, 50005]);
/** how long to stay away after a 429 that does not say */
const RATE_DEFAULT_MS = 15 * 60_000;
const RATE_MAX_MS = 24 * 3_600_000;

/**
 * Why a call failed: `credentials` = the login was not accepted, `token` = the session is dead (log in again),
 * `rate` = too many requests (nothing before `retryAfterMs`), `no-answer` = network error or deadline,
 * `refused` = an answer that is not the one expected.
 */
export type RenphoErrorKind = 'credentials' | 'token' | 'rate' | 'no-answer' | 'refused';

/**
 * The message is the kind and nothing else: never a piece of the request or of the answer.
 * `where` says what was unexpected, for a diagnosis: a step, a status, a code, names of fields. Never a value of a field.
 */
export class RenphoError extends Error {
  kind: RenphoErrorKind;
  retryAfterMs?: number;
  where?: string;
  constructor(kind: RenphoErrorKind, retryAfterMs?: number, where?: string) {
    super(kind);
    this.name = 'RenphoError';
    this.kind = kind;
    if (retryAfterMs !== undefined) this.retryAfterMs = retryAfterMs;
    if (where !== undefined) this.where = where;
  }
}

/** The names of the fields of a value, never what they hold. */
const shapeOf = (v: unknown): string => (Array.isArray(v) ? `array of ${v.length}` : typeof v === 'object' && v !== null ? `{${Object.keys(v).sort().join(', ')}}` : v === null ? 'null' : typeof v);

/** The kinds of scales asked for at login ('01' to '14', hexadecimal). Never empty: the cloud answers HTTP 500 to an empty list for an account that exists. */
const SCALE_TYPES = Array.from({ length: 0x14 }, (_, i) => (i + 1).toString(16).toUpperCase().padStart(2, '0'));

/** `expAt` is in milliseconds, null when the cloud gave none that can be used. */
export interface RenphoSession { token: string; renphoUserId: string; expAt: number | null }
/** A measurement as the cloud sends it. */
export type RawMeasure = Record<string, unknown>;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);

// ---- the cipher ----

function seal(plain: Uint8Array): string {
  const cipher = createCipheriv('aes-128-ecb', KEY, null);
  return Buffer.concat([cipher.update(plain), cipher.final()]).toString('base64');
}

/** The JSON of a value, encrypted: base64 of AES-128-ECB with PKCS7 padding. */
export function encrypt(json: unknown): string {
  return seal(Buffer.from(JSON.stringify(json), 'utf8'));
}

/**
 * Ids at the source are 64-bit integers, more than a JavaScript number holds exactly: an integer of 16 digits or more
 * is read as a string. Digits inside a JSON string are left alone (the pattern takes whole strings first).
 */
const quoteLongIntegers = (text: string) =>
  text.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token) => (/^-?\d{16,}$/.test(token) ? `"${token}"` : token));

/** The value behind an encrypted text. A RenphoError `refused` when it does not decrypt or is not JSON. */
export function decrypt(b64: string): unknown {
  try {
    const decipher = createDecipheriv('aes-128-ecb', KEY, null);
    const text = Buffer.concat([decipher.update(Buffer.from(b64, 'base64')), decipher.final()]).toString('utf8');
    try {
      return JSON.parse(quoteLongIntegers(text));
    } catch {
      throw new RenphoError('refused', undefined, `data decrypts to ${text.length} characters that are not JSON`);
    }
  } catch (err) {
    if (err instanceof RenphoError) throw err;
    throw new RenphoError('refused', undefined, `data does not decrypt (${b64.length} characters of base64)`);
  }
}

// ---- reading what the cloud returns ----

/** A code comes as a number, sometimes as a string. */
const codeOf = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : NaN);

/** An id as text: a number that is still exact, or a string of digits or letters. */
const idOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' && Number.isSafeInteger(v) ? String(v) : null);

/** `Retry-After` in seconds as milliseconds; 15 minutes when it is absent or is not a number of seconds. */
function retryAfterOf(header: string | null): number {
  const text = header?.trim() ?? '';
  if (!/^\d+(\.\d+)?$/.test(text)) return RATE_DEFAULT_MS;
  return Math.min(Math.round(Number(text) * 1000), RATE_MAX_MS);
}

/** Above 1e11 it is milliseconds, otherwise seconds. Null when it is not a time still to come. */
function expAtOf(v: unknown, nowMs: number): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  const ms = Math.round(n > 1e11 ? n : n * 1000);
  return ms > nowMs ? ms : null;
}

/** The rows of a page: the list itself, or the list under one of the names it has been seen under. No data: no row. */
function rowsOf(data: unknown): RawMeasure[] {
  if (data === null) return [];
  const o = obj(data);
  const list = Array.isArray(data) ? data : o ? ['list', 'records', 'data'].map((k) => o[k]).find(Array.isArray) ?? [] : null;
  if (!list) throw new RenphoError('refused');
  return (list as unknown[]).filter((r): r is RawMeasure => obj(r) !== null);
}

// ---- the client ----

export function createRenphoCloud(o: { fetch?: typeof fetch; now: () => number }) {
  const doFetch = o.fetch ?? fetch;

  /**
   * One request: the fixed host only, over https, 10 s at most, redirects never followed.
   * The envelope's code and its `data` still encrypted, or a RenphoError.
   */
  async function post(path: string, encryptData: string, session: RenphoSession | null): Promise<{ code: number; data: unknown }> {
    const url = new URL(`https://${HOST}/${path}`);
    if (url.host !== HOST || url.protocol !== 'https:') throw new RenphoError('refused');
    const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json', appVersion: APP_VERSION, platform: PLATFORM };
    if (session) Object.assign(headers, { token: session.token, userId: session.renphoUserId });
    let status: number;
    let retryAfter: string | null;
    let text: string;
    try {
      const res = await doFetch(url.href, { method: 'POST', headers, body: JSON.stringify({ encryptData }), redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
      status = res.status;
      retryAfter = res.headers.get('retry-after');
      text = status === 429 ? '' : await res.text();
    } catch {
      // never the error itself: it could carry a piece of the request
      throw new RenphoError('no-answer');
    }
    if (status === 429) throw new RenphoError('rate', retryAfterOf(retryAfter));
    let envelope: Obj | null = null;
    try {
      envelope = obj(JSON.parse(text));
    } catch {
      // an error page, an empty body: handled below
    }
    const code = codeOf(envelope?.code);
    if (!envelope || Number.isNaN(code)) throw new RenphoError('refused', undefined, `HTTP ${status}, ${envelope ? `envelope ${shapeOf(envelope)}` : `${text.length} characters that are not a JSON object`}`);
    return { code, data: envelope.data };
  }

  /** The decrypted `data` of an envelope that says yes; null when it carries none. */
  function open(data: unknown): unknown {
    if (data === undefined || data === null || data === '') return null;
    if (typeof data !== 'string') throw new RenphoError('refused', undefined, `data is not text: ${shapeOf(data)}`);
    return decrypt(data);
  }

  /** A call inside a session. */
  async function call(path: string, encryptData: string, session: RenphoSession): Promise<unknown> {
    const { code, data } = await post(path, encryptData, session);
    if (TOKEN_DEAD.has(code)) throw new RenphoError('token');
    if (code !== OK) throw new RenphoError('refused', undefined, `${path}: code ${code}`);
    return open(data);
  }

  /**
   * The tables of `device/count` where the account's own user has measurements. The app sends an encrypted empty byte
   * array there; some accounts are said to want `{}` instead, so a refusal is tried once more that way.
   * Asked once per session object: a run that keeps its session in hand does not ask again at every page.
   */
  const tablesKnown = new WeakMap<RenphoSession, string[]>();
  async function tables(session: RenphoSession): Promise<string[]> {
    const known = tablesKnown.get(session);
    if (known) return known;
    let data: unknown;
    try {
      data = await call(DEVICE_COUNT, seal(new Uint8Array(0)), session);
    } catch (err) {
      if (!(err instanceof RenphoError) || err.kind !== 'refused') throw err;
      data = await call(DEVICE_COUNT, encrypt({}), session);
    }
    const scales = obj(data)?.scale;
    const out: string[] = [];
    for (const entry of Array.isArray(scales) ? scales : []) {
      const scale = obj(entry);
      const name = typeof scale?.tableName === 'string' ? scale.tableName.trim() : '';
      if (!name || out.includes(name)) continue;
      // other people of the account (family members) are not read; a table that names nobody is the account's own
      const users = Array.isArray(scale?.userIds) ? scale.userIds.map(idOf) : [];
      if (users.length === 0 || users.includes(session.renphoUserId)) out.push(name);
    }
    tablesKnown.set(session, out);
    return out;
  }

  const page = async (path: string, session: RenphoSession, table: string, pageNum: number): Promise<RawMeasure[]> =>
    rowsOf(await call(path, encrypt({ pageNum, pageSize: PAGE_SIZE, userIds: [session.renphoUserId], tableName: table }), session));

  return {
    /** A new session. Costs a login at the cloud: the caller keeps the session and only comes back here when its token is dead. */
    async login(email: string, password: string): Promise<RenphoSession> {
      const body = {
        questionnaire: {},
        login: { email: email.trim(), password, areaCode: 'US', appRevision: APP_VERSION, cellphoneType: PLATFORM, systemType: '11', platform: PLATFORM },
        bindingList: { deviceTypes: SCALE_TYPES },
      };
      const { code, data } = await post(LOGIN, encrypt(body), null);
      if (code !== OK) throw new RenphoError(LOGIN_REFUSED.has(code) ? 'credentials' : 'refused', undefined, `login: code ${code}`);
      const payload = open(data);
      const login = obj(obj(payload)?.login);
      const token = typeof login?.token === 'string' ? login.token : '';
      const renphoUserId = idOf(login?.id);
      if (!token || !renphoUserId) throw new RenphoError('refused', undefined, `login accepted, answer ${shapeOf(payload)}, login ${shapeOf(login)}, token ${typeof login?.token}, id ${typeof login?.id}`);
      return { token, renphoUserId, expAt: expAtOf(login?.expAt, o.now()) };
    },

    /**
     * One page of the 8-electrode store, newest first. That store is read table by table like the classic one, but
     * `device/count` does not count its rows: the page is asked of each table of the account's own user (one, as a
     * rule) and the rows are put together. An account with no table has no row.
     */
    async bodyCompositionPage(s: RenphoSession, pageNum: number): Promise<RawMeasure[]> {
      const out: RawMeasure[] = [];
      for (const table of await tables(s)) out.push(...(await page(BODY_COMPOSITION, s, table, pageNum)));
      return out;
    },

    /** The classic tables of the account's own user. */
    classicTables: async (s: RenphoSession): Promise<string[]> => [...(await tables(s))],

    /** One page of a classic table (the cloud is said to send these oldest first). */
    classicPage: (s: RenphoSession, table: string, pageNum: number): Promise<RawMeasure[]> => page(CLASSIC, s, table, pageNum),
  };
}
export type RenphoCloud = ReturnType<typeof createRenphoCloud>;
