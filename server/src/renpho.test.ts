import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { keyBoxFromSecret } from './ai/keyBox.ts';
import { RENPHO, countMeasures } from './bodyMeasures.ts';
import type { RenphoConfig } from './renpho.ts';
import type { RawMeasure } from './renphoCloud.ts';
import { fakeRenpho, type FakeCall } from './renphoFake.ts';
import { setup, setupMembers, post, put, DEL, TEST_NOW } from './testHelpers.ts';

const box = keyBoxFromSecret('test-secret-test-secret');
const EMAIL = 'member@example.com';
const PASSWORD = 'correct-horse-battery';
const HOUR = 3_600_000;
const MINUTE = 60_000;
const TICK_TOO_SOON = 'La session Renpho a pris fin (connexion depuis l’application ?). Nouvel essai demain, ou appuie sur Synchroniser.';
const SYNC_TOO_SOON = 'La session Renpho vient d’être refusée. Réessaie dans une heure.';
const UNEXPECTED = 'Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard.';
const LOGIN = 'renpho-aggregation/user/login';
const BODY = 'RenphoHealth/scale/queryBodyCompositionMeasureData';
const CLASSIC = 'RenphoHealth/scale/queryAllMeasureDataList';
const NOW_S = Math.floor(TEST_NOW / 1000);
const DAY = 24 * HOUR;
/** An instant given in Paris local time, in winter (UTC+1): '2026-11-13 04:00'. */
const paris = (local: string) => Date.parse(`${local.replace(' ', 'T')}:00+01:00`);
/** A night (04:00 local) more than a week after TEST_NOW (2026-11-06 19:00 local): any link is due */
const NIGHT = paris('2026-11-14 04:00');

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

function scene(o: { body?: RawMeasure[]; classic?: RawMeasure[]; expAt?: unknown; at?: number } = {}) {
  const account = { email: EMAIL, password: PASSWORD, body: o.body ?? [], classic: o.classic ?? [], expAt: o.expAt };
  const fake = fakeRenpho(account);
  let nowMs = o.at ?? TEST_NOW;
  /** runs after each answer of the fake, before the app reads it; an answer it returns replaces the fake's, an error it throws is a network failure */
  const hook = { after: null as null | ((call: FakeCall) => Promise<Response | void> | Response | void) };
  /** page requests in flight now, and the most there ever were at once */
  const flight = { now: 0, max: 0 };
  const fetchImpl = (async (input: any, init: any) => {
    const isPage = [BODY, CLASSIC].some((path) => String(input).endsWith(`/${path}`));
    if (isPage) flight.max = Math.max(flight.max, ++flight.now);
    try {
      // lets whatever else is running move on meanwhile, as a real network would
      await new Promise((r) => setImmediate(r));
      const res = await fake.fetch(input, init);
      return (await hook.after?.(fake.calls[fake.calls.length - 1])) ?? res;
    } finally {
      if (isPage) flight.now--;
    }
  }) as typeof fetch;
  const config: RenphoConfig = { box, fetch: fetchImpl };
  const t = setup({ renpho: config, now: () => nowMs });
  const connect = (password = PASSWORD, email = EMAIL) => t.json('/api/renpho/connect', post({ email, password }));
  const logins = () => fake.calls.filter((c) => c.path === LOGIN).length;
  const pages = (path: string) => fake.calls.filter((c) => c.path === path).map((c) => c.body.pageNum as number);
  const renphoWeights = async () => ((await t.json('/api/body-weights')).body as { date: string; kg: number; source: string }[]).filter((w) => w.source === RENPHO);
  const setAuto = (auto: unknown) => t.json('/api/renpho/auto', put({ auto }));
  /** the beat at this instant: did it read anything from Renpho? */
  const tickAt = async (ms: number) => {
    nowMs = ms;
    const before = fake.calls.length;
    await t.tick(ms);
    return fake.calls.length > before;
  };
  return { ...t, account, fake, hook, flight, connect, logins, pages, renphoWeights, setAuto, tickAt, advance: (ms: number) => { nowMs += ms; }, setAt: (ms: number) => { nowMs = ms; }, at: () => nowMs };
}

test('connect imports the whole history and writes the day weights', async () => {
  const body = many(250, (n) => bodyRow(n));
  // the same measurement in both stores: the body-composition copy is kept
  const classic = [...many(30, (n) => classicRow(n)), { ...bodyRow(7), bodyfat: 99 }];
  const { connect, pages, logins, renphoWeights, db, json, cleanup } = scene({ body, classic });
  const r = await connect();
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { available: true, connected: true, lastSyncAt: TEST_NOW, lastError: null, measures: 280, auto: 'weekly' });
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
  const { connect, json, logins, fake, hook, advance, cleanup } = scene({ body: [bodyRow(1)], classic: [classicRow(1)] });
  await connect();
  fake.killToken();
  advance(61 * MINUTE);
  const r = await json('/api/renpho/sync', post({}));
  assert.deepEqual([r.body.connected, r.body.lastError], [true, null]);
  assert.equal(logins(), 2);
  await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 2, 'the new token is kept');
  // a token that is dead at once, every time: one login in the import, never more, and none within the hour after it
  advance(61 * MINUTE);
  hook.after = (call) => (call.path === LOGIN ? undefined : new Response(JSON.stringify({ code: 401, msg: 'token invalid' })));
  const dead = await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 3);
  assert.deepEqual([dead.body.connected, dead.body.lastError], [true, UNEXPECTED]);
  const again = await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 3);
  assert.deepEqual([again.body.connected, again.body.lastError], [true, SYNC_TOO_SOON]);
  cleanup();
});

test('a token past its expAt is still used and costs no login', async () => {
  const { connect, json, logins, advance, cleanup } = scene({ body: [bodyRow(1)], expAt: NOW_S + 3600 });
  await connect();
  advance(2 * HOUR);
  const r = await json('/api/renpho/sync', post({}));
  assert.deepEqual([r.body.connected, r.body.lastError], [true, null]);
  assert.equal(logins(), 1);
  cleanup();
});

test('a beat every 30 minutes over two days, nightly reads, a token that dies every time: at most two logins', async () => {
  const { connect, json, setAuto, setAt, tickAt, at, logins, fake, hook, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 07:00') });
  await connect();
  await setAuto('daily');
  // 20:00 local: « Synchroniser » logs in again, then Renpho fails on the data: the last import stays at 07:00
  setAt(paris('2026-11-06 20:00'));
  fake.killToken();
  let loggedIn = false;
  hook.after = (call) => {
    if (call.path === LOGIN) loggedIn = true;
    else if (loggedIn) return new Response('<html>oops</html>', { status: 200, headers: { 'content-type': 'text/html' } });
  };
  await json('/api/renpho/sync', post({}));
  hook.after = null;
  assert.equal(logins(), 2, 'the sync logged in');
  const before = logins();
  let refusedOnce = false;
  for (let i = 0; i < 96; i++) {
    fake.killToken();
    await tickAt(at() + 30 * MINUTE);
    const s = (await json('/api/renpho')).body;
    assert.equal(s.connected, true, 'the link is kept');
    if (s.lastError === TICK_TOO_SOON) refusedOnce = true;
  }
  assert.ok(logins() - before <= 2, `${logins() - before} logins`);
  // the first night (7 h after the login of the sync) is inside the 20 h: it says so, the next night logs in
  assert.ok(refusedOnce, 'a dead token inside the day says so');
  cleanup();
});

test('a manual sync 10 minutes after a login does not log in, one 61 minutes after does', async () => {
  const { connect, json, advance, logins, fake, cleanup } = scene({ body: [bodyRow(1)] });
  await connect();
  fake.killToken();
  advance(10 * MINUTE);
  let r = await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 1);
  assert.deepEqual([r.body.connected, r.body.lastError], [true, SYNC_TOO_SOON]);
  advance(51 * MINUTE);
  r = await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 2);
  assert.deepEqual([r.body.connected, r.body.lastError], [true, null]);
  cleanup();
});

test('a token refused right after a login gives one login for that run', async () => {
  const { connect, json, advance, logins, fake, hook, cleanup } = scene({ body: [bodyRow(1)], classic: [classicRow(1)] });
  await connect();
  fake.killToken();
  advance(2 * HOUR);
  hook.after = (call) => (call.path === LOGIN ? undefined : new Response(JSON.stringify({ code: 401, msg: 'token invalid' })));
  const r = await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 2);
  assert.deepEqual([r.body.connected, r.body.lastError], [true, UNEXPECTED]);
  // the same at connect: the token it got is refused at once, no second login
  const other = scene({ body: [bodyRow(1)] });
  other.hook.after = (call) => (call.path === LOGIN ? undefined : new Response(JSON.stringify({ code: 401, msg: 'token invalid' })));
  const c = await other.connect();
  assert.equal(other.logins(), 1);
  assert.deepEqual([c.body.connected, c.body.lastError], [true, UNEXPECTED]);
  other.cleanup();
  cleanup();
});

test('one import run sends one login at most, whatever its outcome', async () => {
  const answers: [string, (call: FakeCall) => Response | void][] = [
    ['the login answer lost', (call) => { if (call.path === LOGIN) throw new Error('socket hang up'); }],
    ['the login answered by an unexpected code', (call) => (call.path === LOGIN ? new Response(JSON.stringify({ code: 500, msg: 'system error' })) : undefined)],
  ];
  for (const [label, after] of answers) {
    const { connect, json, tickAt, logins, fake, hook, cleanup } = scene({ body: [bodyRow(1)], classic: [classicRow(1)] });
    await connect();
    fake.killToken();
    hook.after = after;
    const before = logins();
    await tickAt(NIGHT);
    assert.equal(logins() - before, 1, label);
    const s = (await json('/api/renpho')).body;
    assert.equal(s.connected, true, label);
    assert.equal(typeof s.lastError, 'string', label);
    cleanup();
  }
});

test('a reconnect whose login fails without an answer still counts as a login', async () => {
  const { connect, json, tickAt, setAt, logins, fake, hook, cleanup } = scene({ body: [bodyRow(1)] });
  await connect();
  setAt(NIGHT - 30 * MINUTE);
  fake.killToken();
  hook.after = (call) => { if (call.path === LOGIN) throw new Error('socket hang up'); };
  assert.equal((await connect()).status, 502);
  hook.after = null;
  const before = logins();
  assert.equal(await tickAt(NIGHT), true, 'the link is due: the beat tries it');
  assert.equal(logins(), before, 'the beat does not log in again right after the tried login');
  assert.equal((await json('/api/renpho')).body.lastError, TICK_TOO_SOON);
  cleanup();
});

// seen on a real account: once the phone app signs in, the session opened here answers 403
test('a 403 is a session that ended: it costs one login, never two', async () => {
  const { connect, json, advance, logins, hook, cleanup } = scene({ body: [bodyRow(1)] });
  await connect();
  advance(2 * HOUR);
  hook.after = (call) => (call.path === LOGIN ? undefined : new Response(JSON.stringify({ code: 403, msg: 'forbidden' })));
  const r = await json('/api/renpho/sync', post({}));
  assert.equal(logins(), 2);
  assert.deepEqual([r.body.connected, r.body.lastError], [true, UNEXPECTED]);
  cleanup();
});

test('ticks that overlap never import a member twice in a row', async () => {
  const fake = fakeRenpho({ email: EMAIL, password: PASSWORD, body: [bodyRow(1)] });
  let nowMs = TEST_NOW;
  const g = gate();
  let stall = false;
  const fetchImpl = (async (input: any, init: any) => {
    await new Promise((r) => setImmediate(r));
    const res = await fake.fetch(input, init);
    if (stall && String(input).endsWith(`/${BODY}`)) {
      stall = false;
      await g.wait();
    }
    return res;
  }) as typeof fetch;
  const t = setupMembers({ renpho: { box, fetch: fetchImpl }, now: () => nowMs });
  const ada = t.as('ada');
  const bob = t.as('bob');
  await ada('/api/renpho/connect', post({ email: EMAIL, password: PASSWORD }));
  await bob('/api/renpho/connect', post({ email: EMAIL, password: PASSWORD }));
  // both due (a night more than a week later), and both may log in again (the shared account kills one token with each login)
  nowMs = NIGHT;
  t.db.prepare('UPDATE renpho SET last_login_at = 0').run();
  const reads = () => fake.calls.filter((c) => c.path === BODY && c.body.pageNum === 1).length;
  const before = reads();
  stall = true;
  // the first beat is held on the first member's import
  const first = t.tick(nowMs);
  await g.reached;
  // the next beat comes meanwhile: the first member is busy, the second is imported
  await t.tick(nowMs);
  assert.equal(reads() - before, 2);
  g.open();
  await first;
  assert.equal(reads() - before, 2, 'the second member is not imported again by the first beat');
  t.cleanup();
});

test('the setting is weekly by default, and a first connect uses it', async () => {
  const { connect, json, cleanup } = scene({ body: [bodyRow(1)] });
  assert.equal((await json('/api/renpho')).body.auto, 'weekly', 'before any link');
  assert.equal((await connect()).body.auto, 'weekly');
  cleanup();
});

test('weekly: a tick at 04:00 local 3 days after the last import does nothing', async () => {
  const { connect, tickAt, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 04:00') });
  await connect();
  assert.equal(await tickAt(paris('2026-11-09 04:00')), false);
  cleanup();
});

test('weekly: a tick at 14:00 local 7 days after the last import does nothing', async () => {
  const { connect, tickAt, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 04:00') });
  await connect();
  assert.equal(await tickAt(paris('2026-11-13 14:00')), false);
  cleanup();
});

test('weekly: a tick at 04:00 local 7 days after the last import imports', async () => {
  const { connect, json, tickAt, account, cleanup } = scene({ body: [bodyRow(2)], at: paris('2026-11-06 04:00') });
  await connect();
  account.body.unshift(bodyRow(1));
  assert.equal(await tickAt(paris('2026-11-13 04:00')), true);
  const s = (await json('/api/renpho')).body;
  assert.deepEqual([s.lastSyncAt, s.lastError, s.measures], [paris('2026-11-13 04:00'), null, 2]);
  cleanup();
});

test('daily: a tick at 04:00 local 21 h after the last import imports', async () => {
  const { connect, setAuto, tickAt, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 07:00') });
  await connect();
  await setAuto('daily');
  assert.equal(await tickAt(paris('2026-11-07 04:00')), true);
  cleanup();
});

test('daily: the night is 03:00 to 05:00 local, 05:00 excluded (ticks at 02:59, 03:00, 04:59, 05:00 local)', async () => {
  // the last import 22 h before 02:59: only the hour decides
  for (const [local, reads] of [['2026-11-07 02:59', false], ['2026-11-07 03:00', true], ['2026-11-07 04:59', true], ['2026-11-07 05:00', false]] as const) {
    const { connect, setAuto, tickAt, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 04:59') });
    await connect();
    await setAuto('daily');
    assert.equal(await tickAt(paris(local)), reads, local);
    cleanup();
  }
});

test('daily: seven nights in a row at 04:00 local, the session dying every day: seven imports, one login a night at most', async () => {
  // linked during the day (07:00 local): the first night comes 21 h after the login of connect
  const { connect, json, setAuto, tickAt, logins, fake, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 07:00') });
  await connect();
  await setAuto('daily');
  for (let night = 1; night <= 7; night++) {
    // the phone app signed in during the day: the session kept here is dead
    fake.killToken();
    const at = paris(`2026-11-${String(6 + night).padStart(2, '0')} 04:00`);
    const before = logins();
    assert.equal(await tickAt(at), true, `night ${night}`);
    assert.ok(logins() - before <= 1, `night ${night}: ${logins() - before} logins`);
    const s = (await json('/api/renpho')).body;
    assert.deepEqual([s.lastSyncAt, s.lastError], [at, null], `night ${night} imported`);
  }
  cleanup();
});

test('daily: not again within 20 hours of the last import (04:00 local, 19 h after)', async () => {
  const { connect, setAuto, tickAt, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 09:00') });
  await connect();
  await setAuto('daily');
  assert.equal(await tickAt(paris('2026-11-07 04:00')), false);
  assert.equal(await tickAt(paris('2026-11-08 04:00')), true, 'the night after');
  cleanup();
});

test('manual: never, even at 04:00 local 30 days later', async () => {
  const { connect, setAuto, tickAt, cleanup } = scene({ body: [bodyRow(1)], at: paris('2026-11-06 04:00') });
  await connect();
  await setAuto('manual');
  for (let d = 1; d <= 30; d++) assert.equal(await tickAt(paris('2026-11-06 04:00') + d * DAY), false, `day ${d}`);
  cleanup();
});

test('the setting survives a reconnect', async () => {
  const { connect, json, setAuto, cleanup } = scene({ body: [bodyRow(1)] });
  await connect();
  assert.equal((await setAuto('daily')).body.auto, 'daily');
  assert.equal((await connect()).body.auto, 'daily');
  await setAuto('manual');
  await json('/api/renpho', DEL);
  assert.equal((await connect()).body.auto, 'weekly', 'a link left and made again starts from the default');
  cleanup();
});

test('PUT /api/renpho/auto takes one of the three values and only for the member own link', async () => {
  const fake = fakeRenpho({ email: EMAIL, password: PASSWORD, body: [bodyRow(1)] });
  const t = setupMembers({ renpho: { box, fetch: fake.fetch } });
  const ada = t.as('ada');
  const bob = t.as('bob');
  assert.equal((await ada('/api/renpho/auto', put({ auto: 'daily' }))).status, 404, 'no link yet');
  await ada('/api/renpho/connect', post({ email: EMAIL, password: PASSWORD }));
  for (const bad of [{ auto: 'hourly' }, { auto: '' }, { auto: null }, { auto: 1 }, {}]) assert.equal((await ada('/api/renpho/auto', put(bad))).status, 400, JSON.stringify(bad));
  const r = await ada('/api/renpho/auto', put({ auto: 'manual' }));
  assert.deepEqual([r.status, r.body.auto, r.body.connected], [200, 'manual', true]);
  // another member cannot touch it: they have no link of their own
  assert.equal((await bob('/api/renpho/auto', put({ auto: 'daily' }))).status, 404);
  assert.equal((await ada('/api/renpho')).body.auto, 'manual');
  assert.equal((await bob('/api/renpho')).body.auto, 'weekly');
  t.cleanup();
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
  const { connect, json, tickAt, logins, fake, account, db, cleanup } = scene({ body: [bodyRow(1)] });
  await connect();
  account.password = 'a-new-password';
  fake.killToken();
  await tickAt(NIGHT);
  assert.equal(logins(), 2);
  const r = await json('/api/renpho');
  assert.deepEqual([r.body.connected, r.body.lastError, r.body.measures], [false, 'Renpho a refusé l’identifiant ou le mot de passe : reconnecte ta balance.', 1]);
  assert.deepEqual({ ...(db.prepare('SELECT login_cipher, token_cipher FROM renpho').get() as object) }, { login_cipher: null, token_cipher: null });
  for (let i = 1; i <= 3; i++) assert.equal(await tickAt(NIGHT + i * 7 * DAY), false, 'a cut link is never read');
  assert.equal(logins(), 2);
  assert.equal((await json('/api/renpho/sync', post({}))).status, 409);
  assert.equal(logins(), 2);
  // connecting again with the new password mends it
  const again = await connect('a-new-password');
  assert.deepEqual([again.body.connected, again.body.lastError], [true, null]);
  cleanup();
});

test('429: nothing is tried before Retry-After', async () => {
  const { connect, json, tickAt, fake, cleanup } = scene({ body: [bodyRow(2)] });
  await connect();
  // a day (the most that is heeded): 03:00 local the next night is still before it, 04:00 is not
  fake.rateLimit(86_400);
  await tickAt(NIGHT);
  assert.equal((await json('/api/renpho')).body.lastError, 'Renpho limite les essais pour le moment. Nouvel essai plus tard.');
  const tried = fake.calls.length;
  await tickAt(NIGHT + DAY - HOUR);
  const r = await json('/api/renpho/sync', post({}));
  assert.equal(r.status, 200);
  assert.equal(fake.calls.length, tried, 'still before Retry-After');
  await tickAt(NIGHT + DAY);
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

/** A gate the fake's answers can wait on: `reached` resolves when one waits, `open()` lets them all through. */
function gate() {
  let open!: () => void;
  let reach!: () => void;
  const opened = new Promise<void>((r) => { open = r; });
  const reached = new Promise<void>((r) => { reach = r; });
  return { opened, reached, open, wait: () => { reach(); return opened; } };
}

test('a sync during an import returns the current status at once, without asking the cloud anything', async () => {
  const { connect, json, hook, fake, account, cleanup } = scene({ body: [bodyRow(2)] });
  await connect();
  account.body.unshift(bodyRow(1));
  const g = gate();
  hook.after = (call) => (call.path === BODY ? g.wait().then(() => undefined) : undefined);
  const first = json('/api/renpho/sync', post({}));
  await g.reached;
  const asked = fake.calls.length;
  const second = await json('/api/renpho/sync', post({}));
  assert.deepEqual([second.status, second.body.connected, second.body.measures], [200, true, 1], 'the status as it is, the import still running');
  assert.equal(fake.calls.length, asked);
  hook.after = null;
  g.open();
  assert.equal((await first).body.measures, 2);
  cleanup();
});

test('two connects that overlap never have two imports in flight', async () => {
  const { connect, json, hook, flight, fake, db, cleanup } = scene({ body: many(250, (n) => bodyRow(n)), classic: many(30, (n) => classicRow(n)) });
  // both logins end together, as with a double tap
  const g = gate();
  let logins = 0;
  let during: Promise<unknown> | null = null;
  hook.after = (call) => {
    // an import is well on its way: « Importer maintenant » is tapped
    if (call.path === BODY && call.body.pageNum === 2 && !during) during = json('/api/renpho/sync', post({}));
    if (call.path !== LOGIN) return;
    if (++logins === 2) g.open();
    return g.wait().then(() => undefined);
  };
  const [a, b] = await Promise.all([connect(), connect()]);
  await during;
  assert.deepEqual([a.status, b.status], [200, 200]);
  assert.equal(flight.max, 1, 'one page request at a time');
  // the second login killed the first session (one session per account at the fake): the first import stops at its
  // first call, the second one reads everything, and the sync tapped meanwhile starts nothing
  const reads = () => fake.calls.filter((c) => c.path === BODY && c.body.pageNum === 1).length;
  assert.equal(reads(), 1, 'one import read the store, no other started beside it');
  assert.equal(countMeasures(db, 1, RENPHO), 280);
  // and after them, an import still starts
  assert.equal((await json('/api/renpho/sync', post({}))).body.lastError, null);
  assert.equal(reads(), 2);
  cleanup();
});

test('a failure on the server is not blamed on Renpho', async () => {
  const { connect, json, hook, db, cleanup } = scene({ body: [bodyRow(2)] });
  await connect();
  hook.after = (call) => { if (call.path === BODY) db.exec('ALTER TABLE body_measures RENAME TO body_measures_away'); };
  await json('/api/renpho/sync', post({})).catch(() => null);
  db.exec('ALTER TABLE body_measures_away RENAME TO body_measures');
  hook.after = null;
  const r = await json('/api/renpho');
  assert.deepEqual([r.body.connected, r.body.lastError], [true, 'L’import a échoué sur le serveur. Nouvel essai plus tard.']);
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
  assert.deepEqual(r, { status: 200, body: { available: true, connected: false, lastSyncAt: null, lastError: null, measures: 2, auto: 'weekly' } });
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
  assert.deepEqual((await bob('/api/renpho')).body, { available: true, connected: false, lastSyncAt: null, lastError: null, measures: 0, auto: 'weekly' });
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
  assert.deepEqual((await json('/api/renpho')).body, { available: false, connected: false, lastSyncAt: null, lastError: null, measures: 0, auto: 'weekly' });
  assert.equal((await json('/api/renpho/auto', put({ auto: 'daily' }))).status, 404);
  assert.equal((await json('/api/renpho/connect', post({ email: EMAIL, password: PASSWORD }))).status, 404);
  assert.equal((await json('/api/renpho/sync', post({}))).status, 404);
  assert.equal((await json('/api/renpho', DEL)).status, 404);
  assert.equal((await json('/api/bootstrap')).body.renpho, null);
  cleanup();
});
