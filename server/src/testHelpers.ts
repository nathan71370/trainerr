/** Shared by the server tests (not matched by the `*.test.ts` glob, excluded from the build). */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from './db.ts';
import { createApp } from './app.ts';
import type { AuthLayer } from './auth.ts';

export const TEST_NOW = Date.parse('2026-11-06T18:00:00Z');

export type Body = any;

/** App without sign-in (AUTH_MODE=none): everything is the local member's. */
export function setup() {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  const app = createApp({ db, mediaDir, now: () => TEST_NOW });
  const req = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { 'content-type': 'application/json', host: 'trainerr.test', ...(init.headers ?? {}) } });
  const json = async (path: string, init: RequestInit = {}) => {
    const res = await req(path, init);
    return { status: res.status, body: await res.json() };
  };
  return { db, app, req, json, mediaDir, cleanup: () => rmSync(mediaDir, { recursive: true, force: true }) };
}

/** App signed in through a fake layer: the identity comes from the x-sub / x-name / x-admin headers. */
export function setupMembers() {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  const auth: AuthLayer = {
    mode: 'oidc',
    identify: (c) => {
      const sub = c.req.header('x-sub');
      return sub ? { sub, name: c.req.header('x-name') ?? sub, isAdmin: c.req.header('x-admin') === '1' } : undefined;
    },
  };
  const app = createApp({ db, mediaDir, now: () => TEST_NOW, auth });
  /** a `json` function for that person; null = signed out */
  const as = (sub: string | null, { name, admin = false }: { name?: string; admin?: boolean } = {}) =>
    async (path: string, init: RequestInit = {}): Promise<{ status: number; body: Body }> => {
      const who: Record<string, string> = sub === null ? {} : { 'x-sub': sub, 'x-name': name ?? sub, 'x-admin': admin ? '1' : '0' };
      const res = await app.request(path, { ...init, headers: { 'content-type': 'application/json', host: 'trainerr.test', ...who, ...(init.headers ?? {}) } });
      return { status: res.status, body: await res.json() };
    };
  return { db, app, as, mediaDir, cleanup: () => rmSync(mediaDir, { recursive: true, force: true }) };
}

export const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
export const put = (body: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body) });
export const DEL: RequestInit = { method: 'DELETE' };
