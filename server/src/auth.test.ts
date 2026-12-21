import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import type { Provider } from 'oidc-app-auth';
import { authFromEnv, noAuth } from './auth.ts';

const OIDC_ENV = {
  AUTH_MODE: 'oidc',
  OIDC_ISSUER: 'https://id.example.com',
  OIDC_CLIENT_ID: 'trainerr',
  OIDC_CLIENT_SECRET: 'a-long-enough-client-secret-for-the-tests',
  APP_URL: 'https://trainerr.example.com',
};

test('without AUTH_MODE the app runs without sign-in', () => {
  const auth = authFromEnv({});
  assert.equal(auth.mode, 'none');
  assert.equal(auth.middleware, undefined);
  assert.equal(noAuth.mode, 'none');
  assert.equal(authFromEnv({ AUTH_MODE: ' none ' }).mode, 'none');
});

test('AUTH_MODE=oidc with a missing variable throws, naming it', () => {
  assert.throws(() => authFromEnv({ AUTH_MODE: 'oidc' }), /OIDC_ISSUER/);
  const { APP_URL: _, ...noAppUrl } = OIDC_ENV;
  assert.throws(() => authFromEnv(noAppUrl), (e: Error) => /APP_URL/.test(e.message) && !/OIDC_ISSUER/.test(e.message));
  assert.throws(() => authFromEnv({ ...OIDC_ENV, OIDC_CLIENT_SECRET: '  ' }), /OIDC_CLIENT_SECRET/);
});

test('an unknown AUTH_MODE throws', () => {
  assert.throws(() => authFromEnv({ AUTH_MODE: 'other' }), /AUTH_MODE/);
});

test('AUTH_MODE=oidc: the API answers 401 without a session, the public paths stay open, pages and media redirect to the sign-in', async () => {
  const auth = authFromEnv(OIDC_ENV);
  assert.equal(auth.mode, 'oidc');
  assert.ok(auth.middleware);
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ ok: true }));
  app.use('*', auth.middleware);
  app.all('*', (c) => c.json({ through: true, who: auth.identify(c) ?? null }));

  const api = await app.request('/api/bootstrap');
  assert.equal(api.status, 401);
  assert.deepEqual(await api.json(), { error: 'signed_out', loginUrl: '/auth/login' });
  assert.equal((await app.request('/api/health')).status, 200);
  for (const path of ['/mcp', '/manifest.webmanifest', '/sw.js', '/offline.html', '/about.html', '/privacy.html', '/terms.html', '/icons/icon-192.png']) {
    const res = await app.request(path);
    assert.equal(res.status, 200, path);
    assert.deepEqual(await res.json(), { through: true, who: null }, path);
  }
  for (const path of ['/', '/assets/index.js', '/media/1-abc.png']) {
    const res = await app.request(path);
    assert.equal(res.status, 302, path);
    assert.match(res.headers.get('location') ?? '', /^\/auth\/login/, path);
  }
});

// ---- the provider's account page ----

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('AUTH_MODE=oidc: /auth/account leads to the account page of the provider, and back to the app', async () => {
  const auth = authFromEnv(OIDC_ENV, { accountUrl: async () => `${OIDC_ENV.OIDC_ISSUER}/account` } as Provider);
  const app = new Hono();
  app.use('*', auth.middleware!);
  const res = await app.request(`${OIDC_ENV.APP_URL}/auth/account`);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), `${OIDC_ENV.OIDC_ISSUER}/account?back=${encodeURIComponent(`${OIDC_ENV.APP_URL}/`)}`);
});

test('the account link exists only when the provider announces an account page', async () => {
  assert.equal(noAuth.accountHref, undefined);

  const withPage = authFromEnv(OIDC_ENV, { accountUrl: async () => `${OIDC_ENV.OIDC_ISSUER}/account` } as Provider);
  await tick();
  assert.equal(withPage.accountHref!(), '/auth/account');

  const without = authFromEnv(OIDC_ENV, { accountUrl: async () => null } as Provider);
  await tick();
  assert.equal(without.accountHref!(), null);
});

test('a provider that could not be asked at start is asked again, without holding a request', async () => {
  let up = false;
  const auth = authFromEnv(OIDC_ENV, { accountUrl: async () => { if (!up) throw new Error('down'); return `${OIDC_ENV.OIDC_ISSUER}/account`; } } as Provider);
  await tick();
  up = true;
  assert.equal(auth.accountHref!(), null, 'answers at once with what is known, and asks again');
  await tick();
  assert.equal(auth.accountHref!(), '/auth/account');
});
