/**
 * A fake Renpho cloud for the server tests (not matched by the `*.test.ts` glob, excluded from the build).
 * It encrypts and decrypts for real, with its own copy of the algorithm: a mistake in `renphoCloud.ts` is not
 * mirrored here. Every value is invented.
 */
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv } from 'node:crypto';
import type { RawMeasure } from './renphoCloud.ts';

/** The account's own user: a 64-bit id, sent as a bare integer like the real cloud does. */
export const FAKE_USER_ID = '6034172958301746176';
/** The one table of the account, unless `tables` says otherwise. */
export const FAKE_TABLE = 'measurements_info_8';

const KEY = Buffer.from('ed*wijdi$h6fe3ew', 'utf8');
const LOGIN = '/renpho-aggregation/user/login';
const DEVICE_COUNT = '/renpho-aggregation/device/count';
const BODY_COMPOSITION = '/RenphoHealth/scale/queryBodyCompositionMeasureData';
const CLASSIC = '/RenphoHealth/scale/queryAllMeasureDataList';

/** base64(AES-128-ECB, PKCS7) of a text. */
function seal(text: string): string {
  const cipher = createCipheriv('aes-128-ecb', KEY, null);
  return Buffer.concat([cipher.update(Buffer.from(text, 'utf8')), cipher.final()]).toString('base64');
}
function open(b64: string): string {
  const decipher = createDecipheriv('aes-128-ecb', KEY, null);
  return Buffer.concat([decipher.update(Buffer.from(b64, 'base64')), decipher.final()]).toString('utf8');
}
/** JSON as the cloud writes it: a long id is a bare integer, not a string. */
const cloudJson = (value: unknown) => JSON.stringify(value).replace(/"(\d{16,})"/g, '$1');

export type FakeCall = {
  url: string; method: string;
  /** the path without its leading slash */
  path: string;
  /** as sent, names untouched */
  headers: Record<string, string>;
  /** the decrypted body; null for the encrypted empty array */
  body: any;
  /** the request body as it travelled */
  rawBody: string;
};

export function fakeRenpho(o: {
  email: string; password: string;
  /** the 8-electrode store, newest first */
  body?: RawMeasure[];
  /** the classic store of the account's table, oldest first */
  classic?: RawMeasure[];
  /** what the login answers as `expAt` (default: a time in 2030, in seconds) */
  expAt?: unknown;
  /** the `scale` entries of device/count (default: one table for the account's own user) */
  tables?: Record<string, unknown>[];
  /** device/count refuses the encrypted empty array and wants `{}` */
  emptyBodyRefused?: boolean;
}) {
  const calls: FakeCall[] = [];
  const stores = { [BODY_COMPOSITION]: o.body ?? [], [CLASSIC]: o.classic ?? [] } as Record<string, RawMeasure[]>;
  const scales = o.tables ?? [{ tableName: FAKE_TABLE, count: (o.classic ?? []).length, userIds: [FAKE_USER_ID] }];
  const state = { logins: 0, live: null as string | null, rate: undefined as number | null | undefined, broken: null as string | null };

  const envelope = (code: number, msg: string, data?: unknown) =>
    new Response(JSON.stringify({ code, msg, ...(data === undefined ? {} : { data: seal(cloudJson(data)) }) }), { status: 200, headers: { 'content-type': 'application/json' } });

  const fetchImpl = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    assert.equal(init.redirect, 'error', 'redirects are never followed');
    assert.ok(init.signal instanceof AbortSignal, 'every request has a deadline');
    const headers = { ...((init.headers ?? {}) as Record<string, string>) };
    const sent = JSON.parse(String(init.body)) as { encryptData: string };
    const text = open(sent.encryptData);
    const body = text === '' ? null : JSON.parse(text);
    calls.push({ url: url.href, method: init.method ?? 'GET', path: url.pathname.slice(1), headers, body, rawBody: String(init.body) });

    if (state.rate !== undefined) {
      const seconds = state.rate;
      state.rate = undefined;
      return new Response('Too Many Requests', { status: 429, headers: seconds === null ? {} : { 'retry-after': String(seconds) } });
    }
    if (state.broken !== null) return new Response(state.broken, { status: 200, headers: { 'content-type': 'text/html' } });
    if (url.host !== 'cloud.renpho.com') throw new Error(`unexpected host ${url.host}`);

    if (url.pathname === LOGIN) {
      // the real cloud answers 106 to an unknown e-mail
      if (body?.login?.email !== o.email) return envelope(106, 'account does not exist');
      if (body?.login?.password !== o.password) return envelope(50005, 'account or password error');
      state.live = `FAKE-TOKEN-${++state.logins}`;
      return envelope(101, 'success', { login: { id: FAKE_USER_ID, token: state.live, expAt: o.expAt === undefined ? 1_900_000_000 : o.expAt, email: o.email, accountName: 'Member' }, bindingList: [] });
    }
    if (!state.live || headers.token !== state.live || headers.userId !== FAKE_USER_ID) return envelope(401, 'token invalid');
    if (url.pathname === DEVICE_COUNT) {
      if (o.emptyBodyRefused && body === null) return envelope(500, 'system error');
      return envelope(101, 'success', { scale: scales, girth: [] });
    }
    const store = stores[url.pathname];
    if (!store) return envelope(404, 'not found');
    const known = scales.some((s) => s.tableName === body?.tableName) && Array.isArray(body?.userIds) && body.userIds.includes(FAKE_USER_ID);
    const rows = known ? store.slice((body.pageNum - 1) * body.pageSize, body.pageNum * body.pageSize) : [];
    // both shapes seen in the open-source clients: the list itself, or the list under `list`
    return envelope(101, 'success', url.pathname === CLASSIC ? { list: rows, total: store.length } : rows);
  }) as typeof fetch;

  return {
    fetch: fetchImpl,
    calls,
    /** the session in use dies: every call answers code 401 until a new login */
    killToken(): void { state.live = null; },
    /** the next request (one) is answered 429, with `Retry-After` when seconds are given */
    rateLimit(retryAfterSeconds?: number): void { state.rate = retryAfterSeconds ?? null; },
    /** from now on every answer is that text, as an error page would be */
    breakWith(text: string): void { state.broken = text; },
  };
}
/** The fake's own cipher on a raw text, for a test that needs an answer `JSON.stringify` would not write. */
fakeRenpho.seal = seal;
