/** Shared by the server tests (not matched by the `*.test.ts` glob, excluded from the build). */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from './db.ts';
import { createApp } from './app.ts';
import type { AuthLayer } from './auth.ts';
import { keyBoxFromSecret } from './ai/keyBox.ts';
import type { AiOptions, AiProvider, Provider } from './ai/types.ts';
import type { GoogleHealthConfig } from './googleHealth.ts';
import type { RenphoConfig } from './renpho.ts';
import type { PushMessage, PushSender, PushTarget } from './push.ts';

export const TEST_NOW = Date.parse('2026-11-06T18:00:00Z');

export type Body = any;

/** JSON body of an answer; null when empty (204) */
const bodyOf = async (res: Response): Promise<Body> => {
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

type FakeResult = 'ok' | 'gone' | 'failed' | Error;

/** A push sender that records what it is asked to send; `result` decides each answer (an Error is thrown). */
export function fakePush(result: (to: PushTarget) => FakeResult = () => 'ok', extraHosts: string[] = []) {
  const calls: { to: PushTarget; msg: PushMessage }[] = [];
  const sender: PushSender & { calls: typeof calls } = {
    publicKey: 'test-public-key',
    extraHosts,
    calls,
    async send(to, msg) {
      calls.push({ to, msg });
      const r = result(to);
      if (r instanceof Error) throw r;
      return r;
    },
  };
  return sender;
}

/** Collects the notifications started by the app; `settle()` waits for all of them, without sleeping. */
function notifications() {
  const pending: Promise<unknown>[] = [];
  return { onNotify: (p: Promise<unknown>) => { pending.push(p); }, settle: async () => { await Promise.all(pending.splice(0)); } };
}

/** AI options for tests: a real box on a fixed secret and a fetch that fails the test if anything tries to reach the network. */
export function testAi(providers?: Partial<Record<AiProvider, Provider>>): AiOptions {
  return {
    box: keyBoxFromSecret('test-secret-test-secret'),
    fetch: async () => { throw new Error('the network must not be reached in tests'); },
    providers,
  };
}

/** App without sign-in (AUTH_MODE=none): everything is the local member's. */
export function setup({ push, ai, googleHealth, renpho, homeHref, now = () => TEST_NOW }: { homeHref?: string; push?: PushSender; ai?: AiOptions | null; googleHealth?: GoogleHealthConfig | null; renpho?: RenphoConfig | null; now?: () => number } = {}) {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  let tick: (nowMs: number) => Promise<void> = async () => {};
  const app = createApp({ db, mediaDir, now, homeHref, push, ai, googleHealth, renpho, onTick: (t) => { tick = t; } });
  const req = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { 'content-type': 'application/json', host: 'trainerr.test', ...(init.headers ?? {}) } });
  const json = async (path: string, init: RequestInit = {}) => {
    const res = await req(path, init);
    return { status: res.status, body: await bodyOf(res) };
  };
  return { db, app, req, json, mediaDir, tick: (nowMs: number) => tick(nowMs), cleanup: () => rmSync(mediaDir, { recursive: true, force: true }) };
}

/** App signed in through a fake layer: the identity comes from the x-sub / x-name / x-admin headers. */
export function setupMembers({ push, ai, googleHealth, renpho, accountHref, homeHref, now = () => TEST_NOW }: { homeHref?: string; push?: PushSender; ai?: AiOptions | null; googleHealth?: GoogleHealthConfig | null; renpho?: RenphoConfig | null; accountHref?: () => string | null; now?: () => number } = {}) {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  const auth: AuthLayer = {
    mode: 'oidc',
    accountHref,
    identify: (c) => {
      const sub = c.req.header('x-sub');
      return sub ? { sub, name: c.req.header('x-name') ?? sub, isAdmin: c.req.header('x-admin') === '1' } : undefined;
    },
  };
  const { onNotify, settle } = notifications();
  let tick: (nowMs: number) => Promise<void> = async () => {};
  const app = createApp({ db, mediaDir, now, auth, homeHref, push, ai, onNotify, googleHealth, renpho, onTick: (t) => { tick = t; } });
  /** a `json` function for that person; null = signed out */
  const as = (sub: string | null, { name, admin = false }: { name?: string; admin?: boolean } = {}) =>
    async (path: string, init: RequestInit = {}): Promise<{ status: number; body: Body }> => {
      const who: Record<string, string> = sub === null ? {} : { 'x-sub': sub, 'x-name': name ?? sub, 'x-admin': admin ? '1' : '0' };
      const res = await app.request(path, { ...init, headers: { 'content-type': 'application/json', host: 'trainerr.test', ...who, ...(init.headers ?? {}) } });
      return { status: res.status, body: await bodyOf(res) };
    };
  /** `tick`: the background beat (weekly reviews, Google Health and Renpho imports), called by hand (no timer in tests) */
  return { db, app, as, settle, tick: (nowMs: number) => tick(nowMs), mediaDir, cleanup: () => rmSync(mediaDir, { recursive: true, force: true }) };
}

export const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
export const put = (body: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body) });
export const DEL: RequestInit = { method: 'DELETE' };
