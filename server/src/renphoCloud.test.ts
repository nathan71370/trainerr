import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRenphoCloud, decrypt, encrypt, HOST, RenphoError, type RawMeasure, type RenphoErrorKind } from './renphoCloud.ts';
import { fakeRenpho, FAKE_TABLE, FAKE_USER_ID } from './renphoFake.ts';
import { probe, ProbeFailure } from '../scripts/renpho-probe.ts';

const EMAIL = 'member@example.com';
const PASSWORD = 'correct-horse-battery';
const NOW = Date.parse('2026-11-06T18:00:00Z');
const LOGIN = 'renpho-aggregation/user/login';
const COUNT = 'renpho-aggregation/device/count';
const BODY = 'RenphoHealth/scale/queryBodyCompositionMeasureData';
const CLASSIC = 'RenphoHealth/scale/queryAllMeasureDataList';

/** An invented 8-electrode measurement; ids are 64-bit integers at the source. */
const bodyRow = (n: number): RawMeasure => ({
  id: `7310000000000000${String(n).padStart(3, '0')}`, bUserId: FAKE_USER_ID, timeStamp: 1_793_000_000 - n * 86_400, timeZone: 'Europe/Paris',
  weight: 70.4, bodyfat: 17.2, water: 58.1, bone: 3.1, visfat: 5, bmr: 1640, bodyage: 31, muscle: 54.9, sinew: 51.8, smmMass: 31.2,
  laMuscleMass: 3.2, raMuscleMass: 3.3, tMuscleMass: 25.1, llMuscleMass: 9.1, rlMuscleMass: 9.2,
  laBodyFatMass: 0.7, raBodyFatMass: 0.7, tBodyFatMass: 6.4, llBodyFatMass: 2.1, rlBodyFatMass: 2.1,
});
/** An invented classic (4-electrode) measurement. */
const classicRow = (n: number): RawMeasure => ({
  id: `7320000000000000${String(n).padStart(3, '0')}`, bUserId: FAKE_USER_ID, timeStamp: 1_760_000_000 + n * 86_400, timeZone: 'Europe/Paris',
  weight: 71.3, bodyfat: 18, water: 57.4, bone: 3.1, visfat: 6, bmr: 1650, bodyage: 32, muscle: 46.2, sinew: 55.3,
});

function scene(o: Partial<Parameters<typeof fakeRenpho>[0]> = {}) {
  const fake = fakeRenpho({ email: EMAIL, password: PASSWORD, ...o });
  const cloud = createRenphoCloud({ fetch: fake.fetch, now: () => NOW });
  return { fake, cloud, paths: () => fake.calls.map((c) => c.path) };
}

/** The RenphoError a promise rejects with (the test fails when it is anything else). */
async function failure(p: Promise<unknown>): Promise<RenphoError> {
  try {
    await p;
  } catch (err) {
    assert.ok(err instanceof RenphoError, `a RenphoError, not ${String(err)}`);
    return err;
  }
  assert.fail('should have been rejected');
}
const kindOf = async (p: Promise<unknown>): Promise<RenphoErrorKind> => (await failure(p)).kind;

// ---- the cipher ----

test('encrypt then decrypt gives the value back', () => {
  const value = { login: { email: EMAIL, n: 1.5, deep: [1, 'é', null, true] } };
  const sealed = encrypt(value);
  assert.match(sealed, /^[A-Za-z0-9+/]+=*$/);
  assert.equal(Buffer.from(sealed, 'base64').length % 16, 0, 'whole AES blocks');
  assert.equal(sealed.includes('member'), false);
  assert.deepEqual(decrypt(sealed), value);
  // ECB with a fixed key: the same value always gives the same text
  assert.equal(encrypt(value), sealed);
});

test('decrypt: what does not decrypt or parse is a RenphoError of kind refused', () => {
  const bads = ['not base64 at all', '', 'AAAA', Buffer.alloc(16, 7).toString('base64'), Buffer.alloc(32).toString('base64')];
  for (const bad of bads) {
    assert.throws(() => decrypt(bad), (err: unknown) => err instanceof RenphoError && err.kind === 'refused', bad);
  }
});

test('decrypt keeps 64-bit ids exact: an integer too long for a JavaScript number comes back as a string', () => {
  const text = '{"id":7310000000000000001,"weight":70.4,"note":"call 12345678901234567890 \\" 99999999999999999","n":-1234567890123456,"small":123456789012345,"big":1.2345678901234567e+30}';
  assert.deepEqual(decrypt(fakeRenpho.seal(text)), {
    id: '7310000000000000001', weight: 70.4, note: 'call 12345678901234567890 " 99999999999999999', n: '-1234567890123456', small: 123456789012345, big: 1.2345678901234567e30,
  });
});

// ---- login ----

test('login sends platform web and appVersion below 8, and returns the session', async () => {
  const { fake, cloud } = scene({ expAt: 1_900_000_000 });
  const session = await cloud.login(EMAIL, PASSWORD);
  assert.deepEqual(session, { token: 'FAKE-TOKEN-1', renphoUserId: FAKE_USER_ID, expAt: 1_900_000_000_000 });
  assert.equal(fake.calls.length, 1);
  const [call] = fake.calls;
  assert.equal(call.path, LOGIN);
  assert.equal(call.headers.platform, 'web');
  assert.equal(call.headers.appVersion, '7.0.0');
  assert.ok(Number(call.headers.appVersion.split('.')[0]) < 8);
  assert.equal('token' in call.headers || 'userId' in call.headers, false, 'no session header before the login');
  assert.deepEqual(call.body, {
    questionnaire: {},
    login: { email: EMAIL, password: PASSWORD, areaCode: 'US', appRevision: '7.0.0', cellphoneType: 'web', systemType: '11', platform: 'web' },
    // an empty list makes the real cloud answer HTTP 500 for an account that exists
    bindingList: { deviceTypes: ['01', '02', '03', '04', '05', '06', '07', '08', '09', '0A', '0B', '0C', '0D', '0E', '0F', '10', '11', '12', '13', '14'] },
  });
  // the password only travels inside the encrypted body
  assert.equal(call.rawBody.includes(PASSWORD) || call.rawBody.includes(EMAIL), false);
  assert.deepEqual(Object.keys(JSON.parse(call.rawBody)), ['encryptData']);
});

test('login: expAt is kept in milliseconds whether it comes in seconds or in milliseconds, null when unusable', async () => {
  const expAtOf = async (expAt: unknown) => (await scene({ expAt }).cloud.login(EMAIL, PASSWORD)).expAt;
  assert.equal(await expAtOf(1_900_000_000), 1_900_000_000_000);
  assert.equal(await expAtOf(1_900_000_000_000), 1_900_000_000_000);
  assert.equal(await expAtOf('1900000000'), 1_900_000_000_000, 'a numeric string');
  assert.equal(await expAtOf(null), null);
  assert.equal(await expAtOf('soon'), null);
  assert.equal(await expAtOf(0), null);
  assert.equal(await expAtOf(1_700_000_000), null, 'already in the past: not a usable expiry');
});

test('a wrong password is \'credentials\'', async () => {
  const { fake, cloud } = scene();
  assert.equal(await kindOf(cloud.login(EMAIL, 'wrong-password')), 'credentials');
  assert.equal(await kindOf(cloud.login('other@example.com', PASSWORD)), 'credentials');
  assert.equal(fake.calls.length, 2, 'one request per attempt, never a retry');
});

test('a login refused with a code that says the login is wrong is \'credentials\'; any other code is \'refused\'', async () => {
  const answer = (code: unknown) => (async () => new Response(JSON.stringify({ code, msg: 'x' }))) as typeof fetch;
  for (const code of [106, 140, 1004, 1009, 20001, 20004, 50005, '106']) {
    assert.equal(await kindOf(createRenphoCloud({ fetch: answer(code), now: () => NOW }).login(EMAIL, PASSWORD)), 'credentials', String(code));
  }
  // a protocol change must read as an unexpected answer, never unlink the members
  for (const code of [20002, 500, 401, 0, 102, 99999]) {
    assert.equal(await kindOf(createRenphoCloud({ fetch: answer(code), now: () => NOW }).login(EMAIL, PASSWORD)), 'refused', String(code));
  }
});

test('a login answered 101 without a token or an id is \'refused\'', async () => {
  const answers = [{ login: {} }, { login: { token: 'T' } }, { login: { id: 12 } }, {}, null, 'text', { login: { token: '', id: 12 } }];
  for (const data of answers) {
    const fetchImpl = (async () => new Response(JSON.stringify({ code: 101, msg: 'success', data: data === null ? null : encrypt(data) }))) as typeof fetch;
    assert.equal(await kindOf(createRenphoCloud({ fetch: fetchImpl, now: () => NOW }).login(EMAIL, PASSWORD)), 'refused', JSON.stringify(data));
  }
});

// ---- what can go wrong on any call ----

test('a dead token is \'token\'', async () => {
  const { fake, cloud } = scene({ body: [bodyRow(1)] });
  const session = await cloud.login(EMAIL, PASSWORD);
  fake.killToken();
  assert.equal(await kindOf(cloud.bodyCompositionPage(session, 1)), 'token');
  assert.equal(await kindOf(cloud.classicTables(session)), 'token', 'no second try with {} on a dead token');
  assert.equal(await kindOf(cloud.classicPage(session, FAKE_TABLE, 1)), 'token');
  // a new login gives a session that works again
  const again = await cloud.login(EMAIL, PASSWORD);
  assert.notEqual(again.token, session.token);
  assert.equal((await cloud.bodyCompositionPage(again, 1)).length, 1);
});

test('the two token-dead codes are \'token\', as a number or as a string; any other code, 403 included, is \'refused\'', async () => {
  const session = { token: 'T', renphoUserId: FAKE_USER_ID, expAt: null };
  const kindFor = async (code: unknown) => {
    const fetchImpl = (async () => new Response(JSON.stringify({ code, msg: 'x' }))) as typeof fetch;
    return kindOf(createRenphoCloud({ fetch: fetchImpl, now: () => NOW }).classicPage(session, FAKE_TABLE, 1));
  };
  for (const code of [401, 40001, '401', '40001']) assert.equal(await kindFor(code), 'token', String(code));
  for (const code of [403, '403', 500, -114, 0, 400, null, 'abc', undefined]) assert.equal(await kindFor(code), 'refused', String(code));
});

test('429 with Retry-After: 120 is \'rate\' with retryAfterMs 120000', async () => {
  const { fake, cloud } = scene();
  const session = await cloud.login(EMAIL, PASSWORD);
  fake.rateLimit(120);
  const err = await failure(cloud.bodyCompositionPage(session, 1));
  assert.equal(err.kind, 'rate');
  assert.equal(err.retryAfterMs, 120_000);
  // on the login too
  fake.rateLimit(30);
  const atLogin = await failure(cloud.login(EMAIL, PASSWORD));
  assert.deepEqual([atLogin.kind, atLogin.retryAfterMs], ['rate', 30_000]);
});

test('429 without header gives 900000', async () => {
  const { fake, cloud } = scene();
  const session = await cloud.login(EMAIL, PASSWORD);
  fake.rateLimit();
  const err = await failure(cloud.classicTables(session));
  assert.deepEqual([err.kind, err.retryAfterMs], ['rate', 900_000]);
  assert.equal(fake.calls.filter((c) => c.path === COUNT).length, 1, 'no second try with {} when rate limited');
  // a header that is not a number of seconds: the default too
  for (const header of ['soon', '-5', 'Wed, 21 Oct 2026 07:28:00 GMT', '']) {
    const fetchImpl = (async () => new Response('', { status: 429, headers: { 'retry-after': header } })) as typeof fetch;
    const odd = await failure(createRenphoCloud({ fetch: fetchImpl, now: () => NOW }).login(EMAIL, PASSWORD));
    assert.deepEqual([odd.kind, odd.retryAfterMs], ['rate', 900_000], header);
  }
});

test('an HTML page is \'refused\'', async () => {
  const { fake, cloud } = scene();
  const session = await cloud.login(EMAIL, PASSWORD);
  fake.breakWith('<!doctype html><html><body><h1>502 Bad Gateway</h1></body></html>');
  assert.equal(await kindOf(cloud.bodyCompositionPage(session, 1)), 'refused');
  assert.equal(await kindOf(cloud.classicTables(session)), 'refused');
  assert.equal(await kindOf(cloud.classicPage(session, FAKE_TABLE, 1)), 'refused');
  assert.equal(await kindOf(cloud.login(EMAIL, PASSWORD)), 'refused', 'not \'credentials\': nobody said the password was wrong');
});

test('an empty body, JSON that is not an envelope, or data that does not decrypt is \'refused\'', async () => {
  const session = { token: 'T', renphoUserId: FAKE_USER_ID, expAt: null };
  const answers = ['', 'null', '[]', '"text"', '{}', '{"code":101,"data":"not base64 at all"}', '{"code":101,"data":42}', `{"code":101,"data":"${encrypt('just a string')}"}`];
  for (const text of answers) {
    const fetchImpl = (async () => new Response(text)) as typeof fetch;
    const cloud = createRenphoCloud({ fetch: fetchImpl, now: () => NOW });
    assert.equal(await kindOf(cloud.classicPage(session, FAKE_TABLE, 1)), 'refused', text);
  }
});

test('a fetch that throws is \'no-answer\'', async () => {
  const session = { token: 'T', renphoUserId: FAKE_USER_ID, expAt: null };
  const throwing = (async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
  const cloud = createRenphoCloud({ fetch: throwing, now: () => NOW });
  assert.equal(await kindOf(cloud.login(EMAIL, PASSWORD)), 'no-answer');
  assert.equal(await kindOf(cloud.bodyCompositionPage(session, 1)), 'no-answer');
  // the deadline, or a body that stops half-way
  const timeout = (async () => { throw new DOMException('The operation timed out', 'TimeoutError'); }) as typeof fetch;
  assert.equal(await kindOf(createRenphoCloud({ fetch: timeout, now: () => NOW }).classicPage(session, FAKE_TABLE, 1)), 'no-answer');
  const cut = (async () => ({ status: 200, headers: new Headers(), text: async () => { throw new TypeError('terminated'); } })) as unknown as typeof fetch;
  assert.equal(await kindOf(createRenphoCloud({ fetch: cut, now: () => NOW }).classicPage(session, FAKE_TABLE, 1)), 'no-answer');
});

test('every request goes to cloud.renpho.com over https', async () => {
  const { fake, cloud } = scene({ body: [bodyRow(1)], classic: [classicRow(1)] });
  const session = await cloud.login(EMAIL, PASSWORD);
  await cloud.bodyCompositionPage(session, 1);
  const tables = await cloud.classicTables(session);
  await cloud.classicPage(session, tables[0], 1);
  assert.equal(HOST, 'cloud.renpho.com');
  assert.deepEqual([...new Set(fake.calls.map((c) => c.path))].sort(), [BODY, CLASSIC, COUNT, LOGIN].sort());
  for (const c of fake.calls) {
    const url = new URL(c.url);
    assert.equal(url.protocol, 'https:', c.url);
    assert.equal(url.host, HOST, c.url);
    assert.equal(c.url, `https://cloud.renpho.com/${c.path}`);
    assert.equal(c.method, 'POST');
  }
});

// ---- reading ----

test('bodyCompositionPage returns the decrypted rows', async () => {
  const rows = Array.from({ length: 130 }, (_, i) => bodyRow(i + 1));
  const { fake, cloud } = scene({ body: rows });
  const session = await cloud.login(EMAIL, PASSWORD);
  const first = await cloud.bodyCompositionPage(session, 1);
  assert.equal(first.length, 100);
  assert.deepEqual(first[0], rows[0], 'every field as received, the 64-bit id exact');
  assert.equal(first[0].id, '7310000000000000001');
  const second = await cloud.bodyCompositionPage(session, 2);
  assert.deepEqual(second.map((r) => r.id), rows.slice(100).map((r) => r.id));
  assert.deepEqual(await cloud.bodyCompositionPage(session, 3), []);
  // what was asked: the session headers, then the page of the account's own user in its table
  const pages = fake.calls.filter((c) => c.path === BODY);
  assert.deepEqual(pages.map((c) => c.body), [1, 2, 3].map((pageNum) => ({ pageNum, pageSize: 100, userIds: [FAKE_USER_ID], tableName: FAKE_TABLE })));
  for (const c of pages) {
    assert.deepEqual({ token: c.headers.token, userId: c.headers.userId, platform: c.headers.platform, appVersion: c.headers.appVersion }, { token: session.token, userId: FAKE_USER_ID, platform: 'web', appVersion: '7.0.0' });
  }
  assert.equal(fake.calls.filter((c) => c.path === COUNT).length, 1, 'the tables are asked once per session');
});

test('bodyCompositionPage: an account with no table has no row, and nothing is asked of the store', async () => {
  const { cloud, paths } = scene({ tables: [] });
  const session = await cloud.login(EMAIL, PASSWORD);
  assert.deepEqual(await cloud.bodyCompositionPage(session, 1), []);
  assert.deepEqual(paths(), [LOGIN, COUNT]);
});

test('classicTables lists the tables of device/count for the user', async () => {
  const { fake, cloud } = scene({
    tables: [
      { tableName: 'measurements_info_7', count: 12, userIds: [FAKE_USER_ID] },
      { tableName: 'measurements_info_9', count: 3, userIds: ['6034172958301746999'] },
      { tableName: 'measurements_info_11', count: 1, userIds: ['6034172958301746999', FAKE_USER_ID] },
      { tableName: 'measurements_info_7', count: 12, userIds: [FAKE_USER_ID] },
      { tableName: '', count: 1, userIds: [FAKE_USER_ID] },
      { count: 1, userIds: [FAKE_USER_ID] },
    ],
  });
  const session = await cloud.login(EMAIL, PASSWORD);
  assert.deepEqual(await cloud.classicTables(session), ['measurements_info_7', 'measurements_info_11'], 'another person\'s table is left out');
  const [count] = fake.calls.filter((c) => c.path === COUNT);
  assert.equal(count.body, null, 'an encrypted empty array: nothing at all in the body');
  assert.equal(count.headers.token, session.token);
});

test('classicTables retries once with {} when the empty body is refused', async () => {
  const { fake, cloud } = scene({ emptyBodyRefused: true });
  const session = await cloud.login(EMAIL, PASSWORD);
  assert.deepEqual(await cloud.classicTables(session), [FAKE_TABLE]);
  assert.deepEqual(fake.calls.filter((c) => c.path === COUNT).map((c) => c.body), [null, {}]);
  // refused both times: the error, after exactly two tries
  fake.calls.length = 0;
  fake.breakWith('<html>down</html>');
  const fresh = { ...session };
  assert.equal(await kindOf(cloud.classicTables(fresh)), 'refused');
  assert.equal(fake.calls.length, 2);
});

test('classicTables: an answer with no scale is an empty list', async () => {
  for (const data of [{}, { scale: null }, { scale: 'x' }, { girth: [{ tableName: 'g' }] }, null]) {
    const fetchImpl = (async () => new Response(JSON.stringify({ code: 101, data: data === null ? null : encrypt(data) }))) as typeof fetch;
    const cloud = createRenphoCloud({ fetch: fetchImpl, now: () => NOW });
    assert.deepEqual(await cloud.classicTables({ token: 'T', renphoUserId: FAKE_USER_ID, expAt: null }), [], JSON.stringify(data));
  }
});

test('classicPage returns the rows of one page of a table, whether they come as a list or under `list`', async () => {
  const rows = Array.from({ length: 101 }, (_, i) => classicRow(i + 1));
  const { fake, cloud } = scene({ classic: rows });
  const session = await cloud.login(EMAIL, PASSWORD);
  assert.deepEqual(await cloud.classicPage(session, FAKE_TABLE, 1), rows.slice(0, 100));
  assert.deepEqual(await cloud.classicPage(session, FAKE_TABLE, 2), rows.slice(100));
  assert.deepEqual(await cloud.classicPage(session, 'measurements_info_0', 1), [], 'a table with nothing');
  assert.deepEqual(fake.calls.filter((c) => c.path === CLASSIC)[1].body, { pageNum: 2, pageSize: 100, userIds: [FAKE_USER_ID], tableName: FAKE_TABLE });
  // rows that are not objects are dropped; no data at all is an empty page
  for (const [data, expected] of [[[{ id: 1, weight: 70 }, null, 'x', 3, [1]], [{ id: 1, weight: 70 }]], [{ list: [{ id: 2 }] }, [{ id: 2 }]], [{ total: 0 }, []], [null, []]] as const) {
    const fetchImpl = (async () => new Response(JSON.stringify({ code: 101, data: data === null ? null : encrypt(data) }))) as typeof fetch;
    assert.deepEqual(await createRenphoCloud({ fetch: fetchImpl, now: () => NOW }).classicPage(session, FAKE_TABLE, 1), expected);
  }
});

// ---- secrets ----

test('no error message contains the password or the token', async () => {
  const { fake, cloud } = scene({ body: [bodyRow(1)] });
  const session = await cloud.login(EMAIL, PASSWORD);
  const errors: RenphoError[] = [];
  errors.push(await failure(cloud.login(EMAIL, `${PASSWORD}-typo`)));
  fake.rateLimit(60);
  errors.push(await failure(cloud.login(EMAIL, PASSWORD)));
  fake.killToken();
  errors.push(await failure(cloud.bodyCompositionPage(session, 1)));
  const live = await cloud.login(EMAIL, PASSWORD);
  // a cloud that echoes what it was sent in its error page
  fake.breakWith(`<html>bad request: token=${live.token} password=${PASSWORD} email=${EMAIL}</html>`);
  errors.push(await failure(cloud.classicPage(live, FAKE_TABLE, 1)));
  errors.push(await failure(cloud.login(EMAIL, PASSWORD)));
  const echo = (async (_url: unknown, init: any) => { throw new Error(`could not send ${JSON.stringify(init.headers)} ${init.body}`); }) as typeof fetch;
  const offline = createRenphoCloud({ fetch: echo, now: () => NOW });
  errors.push(await failure(offline.classicPage(live, FAKE_TABLE, 1)));
  errors.push(await failure(offline.login(EMAIL, PASSWORD)));
  assert.deepEqual(errors.map((e) => e.kind), ['credentials', 'rate', 'token', 'refused', 'refused', 'no-answer', 'no-answer']);
  for (const err of errors) {
    const text = `${err.name} ${err.message} ${err.stack} ${JSON.stringify(err)} ${String(err.cause ?? '')}`;
    for (const secret of [PASSWORD, session.token, live.token, EMAIL, encrypt({ password: PASSWORD })]) assert.equal(text.includes(secret), false, `${err.kind}: ${secret}`);
    assert.equal(err.cause, undefined, 'the original error is not carried along');
  }
});

// ---- the probe script (scripts/renpho-probe.ts) ----

test('the probe prints the field names of the newest measurement of each store, and neither the password nor the token', async () => {
  const classic = [classicRow(1), { ...classicRow(2), mac: 'AA:BB:CC:DD:EE:FF', userName: 'Member' }];
  const { fake, cloud } = scene({ body: [bodyRow(1), bodyRow(2)], classic });
  const output = await probe(cloud, EMAIL, PASSWORD);
  const lines = output.split('\n');
  assert.ok(lines.includes('login: ok'), output);
  assert.ok(lines.includes('body composition store: 2 measurements on page 1'), output);
  assert.ok(lines.includes('classic tables: 1'), output);
  assert.ok(lines.includes('classic table 1: 2 measurements on page 1'), output);
  assert.ok(lines.includes('  laMuscleMass = 3.2'), output);
  assert.ok(lines.includes('  sinew = 55.3'), 'the classic store too');
  // every field of the newest row of each store, sorted by name
  const from = lines.indexOf('newest body composition measurement:');
  const names = lines.slice(from + 1, from + 1 + Object.keys(bodyRow(1)).length).map((l) => l.trim().split(' = ')[0]);
  assert.deepEqual(names, Object.keys(bodyRow(1)).sort());
  assert.ok(lines.includes(`  timeStamp = ${bodyRow(1).timeStamp}`), 'the newest one');
  assert.ok(lines.includes(`  timeStamp = ${classicRow(2).timeStamp}`), 'the classic store comes oldest first: the newest of the page');
  // what could name the account is not printed: ids, device addresses, names
  assert.ok(lines.includes('  id = (id, 19 digits)'), output);
  assert.ok(lines.includes('  mac = (hidden, 17 characters)'), output);
  assert.ok(lines.includes('  userName = (hidden, 6 characters)'), output);
  for (const secret of [PASSWORD, EMAIL, 'FAKE-TOKEN', FAKE_USER_ID, FAKE_TABLE, 'AA:BB']) assert.equal(output.includes(secret), false, secret);
  // one login, one page of each store, nothing else
  assert.deepEqual(fake.calls.map((c) => c.path), [LOGIN, COUNT, BODY, CLASSIC]);
});

test('the probe fails with the error kind: at the login, or later with what it could read before', async () => {
  const wrong = scene();
  await assert.rejects(probe(wrong.cloud, EMAIL, 'wrong-password'), (err: unknown) => {
    assert.ok(err instanceof ProbeFailure);
    assert.equal(err.kind, 'credentials');
    assert.equal(err.output, 'login: failed (credentials) - login: code 50005');
    assert.equal(`${err.message} ${err.output}`.includes('wrong-password'), false);
    return true;
  });
  // the session dies after the login: both stores say so, the login line stays
  const later = scene({ body: [bodyRow(1)] });
  const login = later.cloud.login.bind(later.cloud);
  later.cloud.login = async (email, password) => { const s = await login(email, password); later.fake.killToken(); return s; };
  await assert.rejects(probe(later.cloud, EMAIL, PASSWORD), (err: unknown) => {
    assert.ok(err instanceof ProbeFailure);
    assert.equal(err.kind, 'token');
    assert.deepEqual(err.output.split('\n'), ['login: ok', 'body composition store: failed (token)', 'classic tables: failed (token)']);
    return true;
  });
  // an account with nothing in it is not a failure
  const empty = await probe(scene({ tables: [] }).cloud, EMAIL, PASSWORD);
  assert.ok(empty.includes('body composition store: 0 measurements on page 1') && empty.includes('classic tables: 0'), empty);
});
