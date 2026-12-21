import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyBoxFromSecret } from './ai/keyBox.ts';
import { googleHealthFromEnv, latestPerDay, sampleOf, SCOPE, SYNC_EVERY_MS, type GoogleHealthConfig } from './googleHealth.ts';
import { setup, setupMembers, post, put, DEL, TEST_NOW } from './testHelpers.ts';

const box = keyBoxFromSecret('test-secret-test-secret');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** A weighing as Google Health returns it. */
const point = (physicalTime: string, weightGrams: unknown, utcOffset: unknown = '3600s', more: Record<string, unknown> = {}) => ({
  name: 'users/me/dataTypes/weight/dataPoints/x', dataSource: { platform: 'ANDROID' },
  weight: { weightGrams, sampleTime: { physicalTime, ...(utcOffset === null ? {} : { utcOffset }), ...more } },
});

type Call = { url: URL; method: string; headers: Record<string, string>; form: URLSearchParams | null };
/** A fake Google: records every request, answers the token endpoint and the weight pages as told. */
function fakeGoogle() {
  const calls: Call[] = [];
  const state = {
    token: (_form: URLSearchParams): { status: number; body: unknown } => ({ status: 200, body: { access_token: 'ACCESS-1', expires_in: 3599, refresh_token: 'REFRESH-1', token_type: 'Bearer' } }),
    /** pages of data points, by page token ('' = the first page) */
    pages: { '': { dataPoints: [] } } as Record<string, unknown>,
    weights: null as null | ((url: URL) => { status: number; body: unknown } | Error),
  };
  const fetchImpl = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    calls.push({ url, method: init.method ?? 'GET', headers, form: typeof init.body === 'string' ? new URLSearchParams(init.body) : null });
    assert.equal(init.redirect, 'error', 'redirects are never followed');
    assert.ok(init.signal instanceof AbortSignal, 'every request has a deadline');
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (url.host === 'oauth2.googleapis.com' && url.pathname === '/token') {
      const r = state.token(new URLSearchParams(init.body));
      return json(r.status, r.body);
    }
    if (url.host === 'oauth2.googleapis.com' && url.pathname === '/revoke') return json(200, {});
    if (url.host === 'health.googleapis.com') {
      const r = state.weights ? state.weights(url) : { status: 200, body: state.pages[url.searchParams.get('pageToken') ?? ''] ?? { dataPoints: [] } };
      if (r instanceof Error) throw r;
      return json(r.status, r.body);
    }
    throw new Error(`unexpected host ${url.host}`);
  }) as typeof fetch;
  return { calls, state, fetchImpl, of: (host: string, path?: string) => calls.filter((c) => c.url.host === host && (!path || c.url.pathname === path)) };
}

function scene() {
  const google = fakeGoogle();
  let nowMs = TEST_NOW;
  const config: GoogleHealthConfig = { clientId: 'client-id.apps.example', clientSecret: 'CLIENT-SECRET', appUrl: 'https://trainerr.test', box, fetch: google.fetchImpl };
  const t = setupMembers({ googleHealth: config, now: () => nowMs });
  const ada = t.as('ada', { name: 'Ada' });
  const bob = t.as('bob', { name: 'Bob' });
  /** a navigation of that member: the answer itself (redirects are not followed) */
  const visit = (sub: string, path: string) => t.app.request(path, { headers: { host: 'trainerr.test', 'x-sub': sub, 'x-name': sub } });
  /** Google's consent screen for that member, as the app sends them there */
  const consent = async (sub: string) => {
    const res = await visit(sub, '/api/google-health/connect');
    assert.equal(res.status, 302);
    return new URL(res.headers.get('location')!);
  };
  /** the whole connection: consent, back with a code, first import */
  const connect = async (sub: string) => {
    const state = (await consent(sub)).searchParams.get('state')!;
    const res = await visit(sub, `/api/google-health/callback?state=${encodeURIComponent(state)}&code=CODE-1`);
    assert.equal(res.status, 302);
    return res.headers.get('location');
  };
  const weights = async (who: typeof ada) => (await who('/api/body-weights')).body as { date: string; kg: number; source: string }[];
  return { ...t, google, ada, bob, visit, consent, connect, weights, advance: (ms: number) => { nowMs += ms; }, at: () => nowMs };
}

// ---- reading a data point ----

test('sampleOf: the local day comes from the sample time and its UTC offset, then the civil date, then the UTC day', () => {
  assert.deepEqual(sampleOf(point('2026-12-01T23:30:00Z', 72440)), { at: Date.parse('2026-12-01T23:30:00Z'), day: '2026-12-02', kg: 72.4 });
  assert.equal(sampleOf(point('2026-12-01T02:00:00Z', 72440, '-18000s'))!.day, '2026-11-30');
  assert.equal(sampleOf(point('2026-12-01T23:30:00.123Z', '80051', '0s'))!.kg, 80.1, 'an int64 sent as a string, one decimal kept');
  assert.equal(sampleOf(point('2026-12-01T23:30:00Z', 72000, null, { civilTime: { date: { year: 2026, month: 12, day: 2 }, time: { hours: 0 } } }))!.day, '2026-12-02');
  assert.equal(sampleOf(point('2026-12-01T23:30:00Z', 72000, null))!.day, '2026-12-01');
  assert.equal(sampleOf(point('2026-12-01T23:30:00Z', 72000, 'soon', { civilTime: { date: { year: 2026, month: 13, day: 40 } } }))!.day, '2026-12-01', 'an odd offset and an odd civil date: the UTC day');
});

test('sampleOf: a point with something missing or odd is skipped, never an error', () => {
  const bads: unknown[] = [
    null, 'x', 3, [], {}, { weight: null }, { weight: {} }, { weight: { weightGrams: 72000 } }, { weight: { weightGrams: 72000, sampleTime: {} } },
    point('not a date', 72000), point('2026-12-01T23:30:00Z', null), point('2026-12-01T23:30:00Z', 'heavy'), point('2026-12-01T23:30:00Z', -5),
    point('2026-12-01T23:30:00Z', 5000), // 5 kg: not a body weight
    point('2026-12-01T23:30:00Z', 900_000),
    { weight: { weightGrams: 72000, sampleTime: { physicalTime: 20261201 } } },
  ];
  for (const bad of bads) assert.equal(sampleOf(bad), null, JSON.stringify(bad));
});

test('latestPerDay keeps the latest weighing of each local day, oldest day first', () => {
  const s = [point('2026-12-02T07:00:00Z', 72000), point('2026-12-01T06:00:00Z', 73000), point('2026-12-02T19:00:00Z', 72600), point('2026-12-02T12:00:00Z', 72300)].map((p) => sampleOf(p)!);
  assert.deepEqual(latestPerDay(s).map((x) => [x.day, x.kg]), [['2026-12-01', 73], ['2026-12-02', 72.6]]);
});

test('googleHealthFromEnv: on only with both client values, APP_URL and the key box', () => {
  const env = { GOOGLE_HEALTH_CLIENT_ID: ' id ', GOOGLE_HEALTH_CLIENT_SECRET: 'secret', APP_URL: 'https://trainerr.example.com/' };
  const on = googleHealthFromEnv(env, box)!;
  assert.deepEqual({ clientId: on.clientId, clientSecret: on.clientSecret, appUrl: on.appUrl }, { clientId: 'id', clientSecret: 'secret', appUrl: 'https://trainerr.example.com' });
  assert.equal(googleHealthFromEnv(env, null), null, 'no SECRET_KEY');
  for (const missing of Object.keys(env)) assert.equal(googleHealthFromEnv({ ...env, [missing]: '' }, box), null, missing);
  assert.equal(googleHealthFromEnv({ ...env, APP_URL: 'trainerr.example.com' }, box), null);
  assert.equal(googleHealthFromEnv({ ...env, APP_URL: 'ftp://trainerr.example.com' }, box), null);
});

// ---- routes ----

test('a server that is not set up: the status says so, every other route is a 404, nothing in bootstrap', async () => {
  const { json, cleanup } = setup();
  assert.deepEqual((await json('/api/google-health')).body, { available: false, connected: false, lastSyncAt: null, lastError: null, imported: 0 });
  assert.equal((await json('/api/google-health/connect')).status, 404);
  assert.equal((await json('/api/google-health/callback?state=x&code=y')).status, 404);
  assert.equal((await json('/api/google-health/sync', post({}))).status, 404);
  assert.equal((await json('/api/google-health', DEL)).status, 404);
  assert.equal((await json('/api/bootstrap')).body.googleHealth, null);
  cleanup();
});

test('connect sends the member to Google with the read-only scope, offline access and a state of their own', async () => {
  const { ada, consent, google, cleanup } = scene();
  assert.deepEqual((await ada('/api/google-health')).body, { available: true, connected: false, lastSyncAt: null, lastError: null, imported: 0 });
  assert.deepEqual((await ada('/api/bootstrap')).body.googleHealth, { connected: false });
  const url = await consent('ada');
  assert.equal(`${url.origin}${url.pathname}`, 'https://accounts.google.com/o/oauth2/v2/auth');
  const q = Object.fromEntries(url.searchParams);
  assert.match(q.state, /^[A-Za-z0-9_-]{32}$/);
  assert.deepEqual({ ...q, state: '' }, {
    client_id: 'client-id.apps.example', redirect_uri: 'https://trainerr.test/api/google-health/callback', response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state: '',
  });
  assert.notEqual((await consent('ada')).searchParams.get('state'), q.state, 'a new state each time');
  assert.equal(google.calls.length, 0, 'nothing is asked of Google before the member comes back');
  cleanup();
});

test('back from Google: the code is exchanged, the refresh token is kept sealed, the last 365 days are imported, the latest weighing of each day', async () => {
  const { ada, bob, db, connect, google, weights, at, cleanup } = scene();
  google.state.pages = {
    '': { dataPoints: [point('2026-11-05T19:00:00Z', 72600), point('2026-11-05T06:30:00Z', 72000), { weight: { weightGrams: 'x' } }, point('2026-11-03T06:30:00Z', '71940')], nextPageToken: 'P2' },
    P2: { dataPoints: [point('2026-10-01T23:30:00Z', 73000)] },
  };
  assert.equal(await connect('ada'), '/?settings=google-health&gh=connected');
  // the exchange
  const [exchange] = google.of('oauth2.googleapis.com', '/token');
  assert.deepEqual(Object.fromEntries(exchange.form!), {
    client_id: 'client-id.apps.example', client_secret: 'CLIENT-SECRET', grant_type: 'authorization_code', code: 'CODE-1', redirect_uri: 'https://trainerr.test/api/google-health/callback',
  });
  // the read: both pages, with the access token just obtained, from a year back
  const reads = google.of('health.googleapis.com');
  assert.equal(reads.length, 2);
  assert.equal(reads[0].url.pathname, '/v4/users/me/dataTypes/weight/dataPoints');
  assert.equal(reads[0].headers.authorization, 'Bearer ACCESS-1');
  assert.equal(reads[0].url.searchParams.get('filter'), `weight.sample_time.physical_time >= "${new Date(at() - 365 * DAY).toISOString().replace('.000Z', 'Z')}"`);
  assert.equal(reads[0].url.searchParams.get('pageSize'), '1000');
  assert.equal(reads[0].url.searchParams.get('pageToken'), null);
  assert.equal(reads[1].url.searchParams.get('pageToken'), 'P2');
  // the weights, one a day, on the member's local day
  assert.deepEqual(await weights(ada), [
    { date: '2026-10-02', kg: 73, source: 'google-health' },
    { date: '2026-11-03', kg: 71.9, source: 'google-health' },
    { date: '2026-11-05', kg: 72.6, source: 'google-health' },
  ]);
  assert.deepEqual((await ada('/api/google-health')).body, { available: true, connected: true, lastSyncAt: at(), lastError: null, imported: 3 });
  assert.deepEqual((await ada('/api/bootstrap')).body.googleHealth, { connected: true });
  assert.deepEqual((await ada('/api/bootstrap')).body.bodyWeight, { date: '2026-11-05', kg: 72.6 });
  // the token is in the database sealed for that member only, never in clear
  const row = db.prepare('SELECT * FROM google_health').get() as { user_id: number; token_cipher: Uint8Array };
  assert.equal(Buffer.from(row.token_cipher).includes('REFRESH-1'), false);
  assert.equal(box.open(row.token_cipher, row.user_id), 'REFRESH-1');
  assert.equal(box.open(row.token_cipher, row.user_id + 1), null);
  // nothing of it for another member
  assert.deepEqual((await bob('/api/google-health')).body, { available: true, connected: false, lastSyncAt: null, lastError: null, imported: 0 });
  assert.deepEqual(await weights(bob), []);
  assert.equal(JSON.stringify((await bob('/api/bootstrap')).body).includes('72.6'), false);
  cleanup();
});

test('the state belongs to one member, works once and for 10 minutes; a refusal at Google connects nothing', async () => {
  const s = scene();
  await s.ada('/api/bootstrap');
  await s.bob('/api/bootstrap');
  const back = async (sub: string, query: string) => (await s.visit(sub, `/api/google-health/callback?${query}`)).headers.get('location');
  const state = (await s.consent('ada')).searchParams.get('state')!;
  assert.equal(await back('bob', `state=${state}&code=CODE-1`), '/?settings=google-health&gh=state', 'another member');
  assert.equal(await back('ada', 'state=nope&code=CODE-1'), '/?settings=google-health&gh=state');
  assert.equal(await back('ada', 'code=CODE-1'), '/?settings=google-health&gh=state');
  assert.equal(s.google.calls.length, 0);
  assert.equal(await back('ada', `state=${state}&code=CODE-1`), '/?settings=google-health&gh=connected');
  assert.equal(await back('ada', `state=${state}&code=CODE-1`), '/?settings=google-health&gh=state', 'used once');
  // too old
  const late = (await s.consent('bob')).searchParams.get('state')!;
  s.advance(10 * 60_000);
  assert.equal(await back('bob', `state=${late}&code=CODE-1`), '/?settings=google-health&gh=state');
  // refused on the consent screen: no code
  const refused = (await s.consent('bob')).searchParams.get('state')!;
  assert.equal(await back('bob', `state=${refused}&error=access_denied`), '/?settings=google-health&gh=denied');
  // the code is not taken, or no refresh token comes with it
  s.google.state.token = () => ({ status: 400, body: { error: 'invalid_grant' } });
  assert.equal(await back('bob', `state=${(await s.consent('bob')).searchParams.get('state')}&code=BAD`), '/?settings=google-health&gh=failed');
  s.google.state.token = () => ({ status: 200, body: { access_token: 'ACCESS-2' } });
  assert.equal(await back('bob', `state=${(await s.consent('bob')).searchParams.get('state')}&code=CODE-2`), '/?settings=google-health&gh=failed');
  assert.equal((await s.bob('/api/google-health')).body.connected, false);
  // signed out: no member, nothing happens
  assert.equal((await s.visit('', `/api/google-health/callback?state=${state}&code=CODE-1`)).status, 401);
  s.cleanup();
});

test('« Importer maintenant » refreshes the access token and reads from two days before the newest weighing; a typed weight wins', async () => {
  const { ada, bob, connect, google, weights, advance, at, cleanup } = scene();
  google.state.pages = { '': { dataPoints: [point('2026-11-05T06:30:00Z', 72000), point('2026-11-04T06:30:00Z', 72200)] } };
  await connect('ada');
  // the member corrects one day by hand, then Google has a new value for it and for the next day
  assert.equal((await ada('/api/body-weights/2026-11-04', put({ kg: 71 }))).status, 200);
  google.calls.length = 0;
  google.state.token = () => ({ status: 200, body: { access_token: 'ACCESS-2', expires_in: 3599 } });
  google.state.pages = { '': { dataPoints: [point('2026-11-06T06:30:00Z', 71800), point('2026-11-05T20:00:00Z', 72500), point('2026-11-04T20:00:00Z', 75000)] } };
  advance(HOUR);
  const r = await ada('/api/google-health/sync', post({}));
  assert.deepEqual(r, { status: 200, body: { available: true, connected: true, lastSyncAt: at(), lastError: null, imported: 2 } });
  assert.deepEqual(Object.fromEntries(google.of('oauth2.googleapis.com', '/token')[0].form!), { client_id: 'client-id.apps.example', client_secret: 'CLIENT-SECRET', grant_type: 'refresh_token', refresh_token: 'REFRESH-1' });
  const [read] = google.of('health.googleapis.com');
  assert.equal(read.headers.authorization, 'Bearer ACCESS-2');
  assert.equal(read.url.searchParams.get('filter'), 'weight.sample_time.physical_time >= "2026-11-03T06:30:00Z"');
  assert.deepEqual(await weights(ada), [
    { date: '2026-11-04', kg: 71, source: 'manual' },
    { date: '2026-11-05', kg: 72.5, source: 'google-health' },
    { date: '2026-11-06', kg: 71.8, source: 'google-health' },
  ]);
  // not connected: nothing to import
  assert.equal((await bob('/api/google-health/sync', post({}))).status, 409);
  cleanup();
});

test('Google took the access back (invalid_grant): disconnected, with the sentence that says to reconnect; the weights stay', async () => {
  const { ada, connect, google, weights, db, cleanup } = scene();
  google.state.pages = { '': { dataPoints: [point('2026-11-05T06:30:00Z', 72000)] } };
  await connect('ada');
  google.state.token = () => ({ status: 400, body: { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' } });
  const r = await ada('/api/google-health/sync', post({}));
  assert.equal(r.status, 200);
  assert.equal(r.body.connected, false);
  assert.equal(r.body.lastError, 'Google a retiré l’accès : reconnecte Google Health.');
  assert.equal(r.body.imported, 1);
  assert.equal((db.prepare('SELECT token_cipher FROM google_health').get() as { token_cipher: unknown }).token_cipher, null);
  assert.equal((await weights(ada)).length, 1);
  assert.equal((await ada('/api/google-health/sync', post({}))).status, 409);
  // connecting again clears the sentence
  google.state.token = () => ({ status: 200, body: { access_token: 'ACCESS-3', refresh_token: 'REFRESH-3' } });
  await connect('ada');
  assert.deepEqual([(await ada('/api/google-health')).body.connected, (await ada('/api/google-health')).body.lastError], [true, null]);
  cleanup();
});

test('a network failure or a refusal keeps the link, stores a sentence and the next import clears it', async () => {
  const { ada, connect, google, weights, cleanup } = scene();
  await connect('ada');
  const failures: [() => void, RegExp][] = [
    [() => { google.state.weights = () => new Error('socket hang up'); }, /n’a pas répondu/],
    [() => { google.state.weights = () => ({ status: 503, body: {} }); }, /n’a pas répondu/],
    [() => { google.state.weights = () => ({ status: 403, body: { error: { status: 'PERMISSION_DENIED' } } }); }, /a refusé/],
    [() => { google.state.weights = null; google.state.token = () => ({ status: 500, body: {} }); }, /n’a pas répondu/],
    [() => { google.state.token = () => { throw new Error('ECONNRESET'); }; }, /n’a pas répondu/],
  ];
  for (const [arrange, sentence] of failures) {
    arrange();
    const r = await ada('/api/google-health/sync', post({}));
    assert.equal(r.body.connected, true);
    assert.match(r.body.lastError, sentence);
    assert.equal(r.body.lastError.includes('ECONNRESET') || r.body.lastError.includes('socket'), false, 'never the raw error');
  }
  google.state.token = () => ({ status: 200, body: { access_token: 'ACCESS-2' } });
  google.state.pages = { '': { dataPoints: [point('2026-11-06T06:30:00Z', 71800)] } };
  const ok = await ada('/api/google-health/sync', post({}));
  assert.equal(ok.body.lastError, null);
  assert.equal((await weights(ada)).length, 1);
  cleanup();
});

test('the background beat imports each connected member at most every 6 hours, and tries again at the next slot after a failure', async () => {
  const { ada, connect, google, tick, advance, at, weights, cleanup } = scene();
  await ada('/api/bootstrap');
  await tick(at());
  assert.equal(google.calls.length, 0, 'nobody is connected');
  await connect('ada');
  google.calls.length = 0;
  advance(SYNC_EVERY_MS - 1);
  await tick(at());
  assert.equal(google.calls.length, 0, 'imported less than 6 hours ago');
  advance(1);
  google.state.weights = () => new Error('down');
  await tick(at());
  assert.equal(google.of('health.googleapis.com').length, 1);
  assert.match((await ada('/api/google-health')).body.lastError, /n’a pas répondu/);
  advance(5 * 60_000);
  await tick(at());
  assert.equal(google.of('health.googleapis.com').length, 1, 'not before the next slot');
  advance(SYNC_EVERY_MS);
  google.state.weights = null;
  google.state.pages = { '': { dataPoints: [point('2026-11-07T06:30:00Z', 71500)] } };
  await tick(at());
  assert.deepEqual(await weights(ada), [{ date: '2026-11-07', kg: 71.5, source: 'google-health' }]);
  assert.deepEqual((await ada('/api/google-health')).body, { available: true, connected: true, lastSyncAt: at(), lastError: null, imported: 1 });
  cleanup();
});

test('« Déconnecter » asks Google to revoke the token and forgets it; the imported weights stay; a failing revoke changes nothing', async () => {
  const { ada, connect, google, weights, db, cleanup } = scene();
  google.state.pages = { '': { dataPoints: [point('2026-11-05T06:30:00Z', 72000)] } };
  await connect('ada');
  google.calls.length = 0;
  const r = await ada('/api/google-health', DEL);
  assert.deepEqual(r, { status: 200, body: { available: true, connected: false, lastSyncAt: null, lastError: null, imported: 1 } });
  const [revoke] = google.of('oauth2.googleapis.com', '/revoke');
  assert.equal(revoke.method, 'POST');
  assert.equal(revoke.form!.get('token'), 'REFRESH-1');
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM google_health').get() as { n: number }).n, 0);
  assert.deepEqual(await weights(ada), [{ date: '2026-11-05', kg: 72, source: 'google-health' }]);
  assert.equal((await ada('/api/google-health', DEL)).status, 200, 'already disconnected');
  cleanup();
});

test('every request goes to one of the three Google hosts, and no token is ever in an answer', async () => {
  const { ada, connect, google, cleanup } = scene();
  await connect('ada');
  await ada('/api/google-health/sync', post({}));
  const status = await ada('/api/google-health');
  await ada('/api/google-health', DEL);
  assert.ok(google.calls.length >= 5);
  for (const c of google.calls) assert.ok(['oauth2.googleapis.com', 'health.googleapis.com'].includes(c.url.host) && c.url.protocol === 'https:', c.url.href);
  for (const secret of ['REFRESH-1', 'ACCESS-1', 'CLIENT-SECRET']) assert.equal(JSON.stringify(status.body).includes(secret), false);
  cleanup();
});
