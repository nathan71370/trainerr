import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { keyBoxFromSecret } from './ai/keyBox.ts';
import { RENPHO, countMeasures } from './bodyMeasures.ts';
import { SYNC_EVERY_MS, type RenphoConfig } from './renpho.ts';
import type { RawMeasure } from './renphoCloud.ts';
import { fakeRenpho, type FakeCall } from './renphoFake.ts';
import { setup, setupMembers, post, put, DEL, TEST_NOW } from './testHelpers.ts';

const box = keyBoxFromSecret('test-secret-test-secret');
const EMAIL = 'member@example.com';
const PASSWORD = 'correct-horse-battery';
const HOUR = 3_600_000;
const LOGIN = 'renpho-aggregation/user/login';
const BODY = 'RenphoHealth/scale/queryBodyCompositionMeasureData';
const CLASSIC = 'RenphoHealth/scale/queryAllMeasureDataList';
const NOW_S = Math.floor(TEST_NOW / 1000);

/** An invented 8-electrode measurement, `n` days before now (the store comes newest first). */
const bodyRow = (n: number, more: RawMeasure = {}): RawMeasure => ({
  id: `73100000000000${String(n).padStart(5, '0')}`, timeStamp: NOW_S - n * 86_400, timeZone: 'Europe/Paris',
  weight: 70 + (n % 10) / 10, bodyfat: 17.2, sinew: 51.8, smmMass: 31.2, birthday: '1990-01-01', height: 180, ...more,
});
/** An invented classic measurement, years ago (that store comes oldest first). */
const classicRow = (n: number, more: RawMeasure = {}): RawMeasure => ({
  id: `73200000000000${String(n).padStart(5, '0')}`, timeStamp: NOW_S - (1000 - n) * 86_400, timeZone: 'Europe/Paris',
  weight: 72 + (n % 10) / 10, bodyfat: 19, ...more,
});
const many = (count: number, row: (n: number) => RawMeasure) => Array.from({ length: count }, (_, i) => row(i + 1));

// the failures these tests cause are logged on purpose (`renpho: <kind>`): kept out of the test output; the test on secrets reads them
mock.method(console, 'error', () => {});

function scene(o: { body?: RawMeasure[]; classic?: RawMeasure[] } = {}) {
  const account = { email: EMAIL, password: PASSWORD, body: o.body ?? [], classic: o.classic ?? [] };
  const fake = fakeRenpho(account);
  let nowMs = TEST_NOW;
  /** runs after each answer of the fake, before the app reads it; an answer it returns replaces the fake's, an error it throws is a network failure */
  const hook = { after: null as null | ((call: FakeCall) => Promise<Response | void> | Response | void) };
  const fetchImpl = (async (input: any, init: any) => {
    const res = await fake.fetch(input, init);
    return (await hook.after?.(fake.calls[fake.calls.length - 1])) ?? res;
  }) as typeof fetch;
  const config: RenphoConfig = { box, fetch: fetchImpl };
  const t = setup({ renpho: config, now: () => nowMs });
  const connect = (password = PASSWORD, email = EMAIL) => t.json('/api/renpho/connect', post({ email, password }));
  const logins = () => fake.calls.filter((c) => c.path === LOGIN).length;
  const pages = (path: string) => fake.calls.filter((c) => c.path === path).map((c) => c.body.pageNum as number);
  const renphoWeights = async () => ((await t.json('/api/body-weights')).body as { date: string; kg: number; source: string }[]).filter((w) => w.source === RENPHO);
  return { ...t, account, fake, hook, connect, logins, pages, renphoWeights, advance: (ms: number) => { nowMs += ms; }, at: () => nowMs };
}

test('connect imports the whole history and writes the day weights', async () => {
  const body = many(250, (n) => bodyRow(n));
  // the same measurement in both stores: the body-composition copy is kept
  const classic = [...many(30, (n) => classicRow(n)), { ...bodyRow(7), bodyfat: 99 }];
  const { connect, pages, logins, renphoWeights, db, json, cleanup } = scene({ body, classic });
  const r = await connect();
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { available: true, connected: true, lastSyncAt: TEST_NOW, lastError: null, measures: 280 });
  assert.deepEqual(pages(BODY), [1, 2, 3, 4], 'every page, up to the empty one');
  assert.deepEqual(pages(CLASSIC), [1, 2]);
  assert.equal(logins(), 1);
  assert.equal((db.prepare("SELECT fat_pct FROM body_measures WHERE source_id = ?").get(bodyRow(7).id as string) as { fat_pct: number }).fat_pct, 17.2);
  const weights = await renphoWeights();
  assert.equal(weights.length, 280);
  const day = new Date((NOW_S - 86_400) * 1000).toISOString().slice(0, 10);
  assert.deepEqual(weights.find((w) => w.date === day), { date: day, kg: 70.1, source: RENPHO });
  assert.deepEqual((await json('/api/bootstrap')).body.renpho, { connected: true });
  cleanup();
});

test('a wrong password stores nothing and answers 400 with a French message', async () => {
  const { connect, json, db, cleanup } = scene({ body: [bodyRow(1)] });
  for (const r of [await connect('wrong-password'), await connect(PASSWORD, 'other@example.com')]) {
    assert.equal(r.status, 400);
    assert.match(r.body.error, /Renpho a refusé l’identifiant ou le mot de passe/);
  }
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM renpho').get() as { n: number }).n, 0);
  assert.equal(countMeasures(db, 1, RENPHO), 0);
  assert.equal((await json('/api/renpho')).body.connected, false);
  // what is not a login at all is refused before Renpho is asked
  for (const bad of [{ email: '', password: PASSWORD }, { email: EMAIL, password: '' }, { email: EMAIL, password: 'x'.repeat(201) }, { email: `${'x'.repeat(190)}@example.com`, password: PASSWORD }, { email: EMAIL }, {}]) {
    const r = await json('/api/renpho/connect', post(bad));
    assert.equal(r.status, 400, JSON.stringify(bad).slice(0, 40));
    assert.equal(typeof r.body.error, 'string');
  }
  cleanup();
});

test('the second sync reuses the token: one login in all', async () => {
  const { connect, json, logins, cleanup } = scene({ body: [bodyRow(1)], classic: [classicRow(1)] });
  await connect();
  const r = await json('/api/renpho/sync', post({}));
  assert.equal(r.body.lastError, null);
  await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 1);
  cleanup();
});

test('a dead token costs exactly one more login', async () => {
  const { connect, json, logins, fake, hook, cleanup } = scene({ body: [bodyRow(1)], classic: [classicRow(1)] });
  await connect();
  fake.killToken();
  const r = await json('/api/renpho/sync', post({}));
  assert.deepEqual([r.body.connected, r.body.lastError], [true, null]);
  assert.equal(logins(), 2);
  await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 2, 'the new token is kept');
  // a token that is dead at once, every time: one login in the import, never more
  hook.after = (call) => (call.path === LOGIN ? undefined : new Response(JSON.stringify({ code: 401, msg: 'token invalid' })));
  const dead = await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 3);
  assert.deepEqual([dead.body.connected, dead.body.lastError], [true, 'Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard.']);
  cleanup();
});

test('a sync stops at the first page already known', async () => {
  const body = many(250, (n) => bodyRow(n + 1));
  const classic = many(150, (n) => classicRow(n));
  const { connect, json, pages, fake, account, cleanup } = scene({ body, classic });
  await connect();
  fake.calls.length = 0;
  let r = await json('/api/renpho/sync', post({}));
  assert.deepEqual(pages(BODY), [1], 'the newest page is known: nothing older is asked');
  assert.deepEqual(pages(CLASSIC), [2, 3], 'from the page of the last rows read; that page being known does not stop it');
  assert.equal(r.body.measures, 400);
  // a new weigh-in in each store
  account.body.unshift(bodyRow(1));
  account.classic.push(classicRow(151));
  fake.calls.length = 0;
  r = await json('/api/renpho/sync', post({}));
  assert.deepEqual(pages(BODY), [1, 2]);
  assert.deepEqual(pages(CLASSIC), [2, 3]);
  assert.equal(r.body.measures, 402);
  cleanup();
});

test('a changed password: the link is cut, last_error set, and tick never logs in again', async () => {
  const { connect, json, tick, advance, at, logins, fake, account, db, cleanup } = scene({ body: [bodyRow(1)] });
  await connect();
  account.password = 'a-new-password';
  fake.killToken();
  advance(SYNC_EVERY_MS);
  await tick(at());
  assert.equal(logins(), 2);
  const r = await json('/api/renpho');
  assert.deepEqual([r.body.connected, r.body.lastError, r.body.measures], [false, 'Renpho a refusé l’identifiant ou le mot de passe : reconnecte ta balance.', 1]);
  assert.deepEqual({ ...(db.prepare('SELECT login_cipher, token_cipher FROM renpho').get() as object) }, { login_cipher: null, token_cipher: null });
  for (let i = 0; i < 3; i++) {
    advance(SYNC_EVERY_MS);
    await tick(at());
  }
  assert.equal(logins(), 2);
  assert.equal((await json('/api/renpho/sync', post({}))).status, 409);
  assert.equal(logins(), 2);
  // connecting again with the new password mends it
  const again = await connect('a-new-password');
  assert.deepEqual([again.body.connected, again.body.lastError], [true, null]);
  cleanup();
});

test('429: nothing is tried before Retry-After', async () => {
  const { connect, json, tick, advance, at, fake, cleanup } = scene({ body: [bodyRow(2)] });
  await connect();
  advance(SYNC_EVERY_MS);
  fake.rateLimit(8 * 3600);
  await tick(at());
  assert.match((await json('/api/renpho')).body.lastError, /Renpho/);
  const tried = fake.calls.length;
  advance(SYNC_EVERY_MS);
  await tick(at());
  const r = await json('/api/renpho/sync', post({}));
  assert.equal(r.status, 200);
  assert.equal(fake.calls.length, tried, 'still before Retry-After');
  advance(2 * HOUR);
  await tick(at());
  assert.ok(fake.calls.length > tried);
  assert.equal((await json('/api/renpho')).body.lastError, null);
  cleanup();
});

test('an HTML answer sets last_error and the app still answers GET /api/bootstrap', async () => {
  const { connect, json, fake, cleanup } = scene({ body: [bodyRow(1)] });
  await connect();
  fake.breakWith('<html><body>Bad Gateway</body></html>');
  const r = await json('/api/renpho/sync', post({}));
  assert.deepEqual([r.status, r.body.connected, r.body.lastError], [200, true, 'Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard.']);
  const boot = await json('/api/bootstrap');
  assert.equal(boot.status, 200);
  assert.deepEqual(boot.body.renpho, { connected: true });
  cleanup();
  // the same at connect: nothing is stored, 502
  const other = scene();
  other.fake.breakWith('<html>Bad Gateway</html>');
  const c = await other.connect();
  assert.deepEqual(c, { status: 502, body: { error: 'Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard.' } });
  assert.equal((other.db.prepare('SELECT COUNT(*) AS n FROM renpho').get() as { n: number }).n, 0);
  other.cleanup();
});

test('a store that fails does not keep the other from being read; the first error is the one shown', async () => {
  const { connect, json, hook, account, cleanup } = scene({ body: [bodyRow(2)], classic: [classicRow(1)] });
  await connect();
  account.body.unshift(bodyRow(1));
  account.classic.push(classicRow(2));
  const html = () => new Response('<html>oops</html>', { status: 200, headers: { 'content-type': 'text/html' } });
  hook.after = (call) => (call.path === BODY ? html() : undefined);
  let r = await json('/api/renpho/sync', post({}));
  assert.equal(r.body.lastError, 'Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard.');
  assert.equal(r.body.lastSyncAt, TEST_NOW, 'the last import that worked in full');
  assert.equal(r.body.measures, 3, 'the classic row came in all the same');
  // both fail: the body-composition store is read first, its error is the one shown
  hook.after = (call) => {
    if (call.path === BODY) return html();
    if (call.path === CLASSIC) throw new Error('socket hang up');
  };
  r = await json('/api/renpho/sync', post({}));
  assert.equal(r.body.lastError, 'Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard.');
  hook.after = (call) => { if (call.path === CLASSIC) throw new Error('socket hang up'); };
  r = await json('/api/renpho/sync', post({}));
  assert.deepEqual([r.body.lastError, r.body.measures], ['Renpho n’a pas répondu. Nouvel essai plus tard.', 4]);
  hook.after = null;
  r = await json('/api/renpho/sync', post({}));
  assert.deepEqual([r.body.lastError, r.body.connected], [null, true]);
  cleanup();
});

test('leave during an import: nothing is written after it', async () => {
  for (const withData of [false, true]) {
    const { connect, json, req, hook, db, renphoWeights, cleanup } = scene({ body: many(250, (n) => bodyRow(n)) });
    hook.after = async (call) => {
      if (call.path === BODY && call.body.pageNum === 2) await req(`/api/renpho${withData ? '?data=1' : ''}`, DEL);
    };
    const r = await connect();
    assert.equal(r.body.connected, false);
    assert.equal(countMeasures(db, 1, RENPHO), withData ? 0 : 100, 'the first page only, or nothing at all');
    assert.equal((await renphoWeights()).length, withData ? 0 : 100);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM renpho').get() as { n: number }).n, 0);
    assert.equal((await json('/api/renpho')).body.lastError, null);
    cleanup();
  }
});

test('DELETE ?data=1 removes measures and renpho weights; without it they stay', async () => {
  const { connect, json, renphoWeights, cleanup } = scene({ body: [bodyRow(1), bodyRow(2)] });
  await json('/api/body-weights/2026-01-01', put({ kg: 70 }));
  await connect();
  let r = await json('/api/renpho', DEL);
  assert.deepEqual(r, { status: 200, body: { available: true, connected: false, lastSyncAt: null, lastError: null, measures: 2 } });
  assert.equal((await renphoWeights()).length, 2);
  await connect();
  r = await json('/api/renpho?data=1', DEL);
  assert.equal(r.body.measures, 0);
  assert.equal((await renphoWeights()).length, 0);
  assert.deepEqual((await json('/api/body-weights')).body, [{ date: '2026-01-01', kg: 70, source: 'manual' }], 'a typed weight stays');
  assert.equal((await json('/api/renpho/sync', post({}))).status, 409);
  cleanup();
});

test('no route answer and no captured log line contains the password or the token', async () => {
  const lines: string[] = [];
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  const log = mock.method(console, 'log', capture);
  const error = mock.method(console, 'error', capture);
  try {
    const { connect, json, fake, db, advance, cleanup } = scene({ body: [bodyRow(1)], classic: [classicRow(1)] });
    const answers: unknown[] = [];
    answers.push(await connect(`${PASSWORD}-typo`), await connect());
    // the sealed values do not hold them in clear
    const row = db.prepare('SELECT login_cipher, token_cipher FROM renpho').get() as { login_cipher: Uint8Array; token_cipher: Uint8Array };
    for (const sealed of [row.login_cipher, row.token_cipher]) {
      const bytes = Buffer.from(sealed).toString('latin1');
      for (const secret of [PASSWORD, 'FAKE-TOKEN', EMAIL]) assert.equal(bytes.includes(secret), false);
    }
    answers.push(await json('/api/renpho/sync', post({})), await json('/api/renpho'), await json('/api/bootstrap'));
    fake.killToken();
    answers.push(await json('/api/renpho/sync', post({})));
    fake.rateLimit(60);
    answers.push(await json('/api/renpho/sync', post({})));
    advance(60_000);
    fake.breakWith(`<html>token=FAKE-TOKEN-2 password=${PASSWORD}</html>`);
    answers.push(await json('/api/renpho/sync', post({})), await connect());
    answers.push(await json('/api/renpho', DEL));
    const text = JSON.stringify(answers);
    for (const secret of [PASSWORD, 'FAKE-TOKEN', EMAIL, '1990-01-01']) {
      assert.equal(text.includes(secret), false, `answer: ${secret}`);
      for (const line of lines) assert.equal(line.includes(secret), false, `log: ${secret}`);
    }
    for (const line of lines) assert.ok(line.startsWith('renpho:'), line);
    assert.ok(lines.length > 0, 'the failures were logged');
    cleanup();
  } finally {
    log.mock.restore();
    error.mock.restore();
  }
});

test('another member reads none of it', async () => {
  const fake = fakeRenpho({ email: EMAIL, password: PASSWORD, body: [bodyRow(1)] });
  const t = setupMembers({ renpho: { box, fetch: fake.fetch } });
  const ada = t.as('ada');
  const bob = t.as('bob');
  assert.equal((await ada('/api/renpho/connect', post({ email: EMAIL, password: PASSWORD }))).body.measures, 1);
  assert.deepEqual((await bob('/api/renpho')).body, { available: true, connected: false, lastSyncAt: null, lastError: null, measures: 0 });
  assert.deepEqual((await bob('/api/body-weights')).body, []);
  assert.deepEqual((await bob('/api/bootstrap')).body.renpho, { connected: false });
  assert.equal((await bob('/api/renpho/sync', post({}))).status, 409);
  await bob('/api/renpho?data=1', DEL);
  assert.deepEqual([(await ada('/api/renpho')).body.connected, (await ada('/api/renpho')).body.measures], [true, 1]);
  assert.equal((await ada('/api/body-weights')).body.length, 1);
  t.cleanup();
});

test('without a key box GET says available false', async () => {
  const { json, cleanup } = setup();
  assert.deepEqual((await json('/api/renpho')).body, { available: false, connected: false, lastSyncAt: null, lastError: null, measures: 0 });
  assert.equal((await json('/api/renpho/connect', post({ email: EMAIL, password: PASSWORD }))).status, 404);
  assert.equal((await json('/api/renpho/sync', post({}))).status, 404);
  assert.equal((await json('/api/renpho', DEL)).status, 404);
  assert.equal((await json('/api/bootstrap')).body.renpho, null);
  cleanup();
});
