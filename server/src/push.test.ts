import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, getSetting } from './db.ts';
import { parsePrefs, parsePushHosts, type PushTarget } from './push.ts';
import { webPushSender } from './webPush.ts';
import { DEL, TEST_NOW, fakePush, post, put, setup, setupMembers, type Body } from './testHelpers.ts';

const T = Date.parse('2026-11-06T08:00:00Z'); // 10 h before TEST_NOW
const HOUR = 3_600_000;
const KEYS = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
const endpoint = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;
const sub = (name: string) => post({ endpoint: endpoint(name), keys: KEYS });
const unsub = (name: string): RequestInit => ({ ...DEL, body: JSON.stringify({ endpoint: endpoint(name) }) });

/** Ada, Bob and Cleo; Bob and Cleo each have one device subscribed. */
async function world(result?: Parameters<typeof fakePush>[0]) {
  const push = fakePush(result);
  const ctx = setupMembers({ push });
  const ada = ctx.as('demo-a', { name: 'Ada', admin: true });
  const bob = ctx.as('demo-b', { name: 'Bob' });
  const cleo = ctx.as('demo-c', { name: 'Cleo' });
  const boot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const ids = { ada: boot.me.id as number, bob: (await bob('/api/bootstrap')).body.me.id as number, cleo: (await cleo('/api/bootstrap')).body.me.id as number };
  assert.equal((await bob('/api/push/subscriptions', sub('bob'))).status, 204);
  assert.equal((await cleo('/api/push/subscriptions', sub('cleo'))).status, 204);
  const ex: number = boot.exercises[0].id;
  const workout = boot.workouts[0] as { id: number; name: string };
  const save = (who: typeof ada, { startedAt = T, finishedAt = T + 30 * 60_000, sets = 1 } = {}) =>
    who('/api/sessions', post({
      workoutId: workout.id, date: '2026-11-06', startedAt, finishedAt,
      sets: Array.from({ length: sets }, (_, i) => ({ exerciseId: ex, setIndex: i, reps: 8, weight: 20 })),
    }));
  const sent = () => push.calls.map((c) => c.to.endpoint);
  return { ...ctx, push, ada, bob, cleo, ids, workout, save, sent };
}

const subsOf = (db: ReturnType<typeof openDb>) =>
  (db.prepare('SELECT user_id, endpoint FROM push_subscriptions ORDER BY id').all() as { user_id: number; endpoint: string }[]).map((r) => ({ ...r }));

test('a finished session notifies the other members once each, never its author', async () => {
  const w = await world();
  await w.ada('/api/push/subscriptions', sub('ada'));
  const r = await w.save(w.ada);
  assert.equal(r.status, 201);
  await w.settle();
  assert.deepEqual(w.sent().sort(), [endpoint('bob'), endpoint('cleo')]);
  assert.deepEqual(w.push.calls[0].msg, {
    title: 'Trainerr',
    body: `Ada a terminé ${w.workout.name} · 30 min · 1 série`,
    url: `/?session=${r.body.id}`,
    tag: `session-${r.body.id}`,
  });
  w.cleanup();
});

test('plural sets, duration rounded and at least one minute', async () => {
  const w = await world();
  await w.save(w.ada, { startedAt: T, finishedAt: T + 10_000, sets: 3 });
  await w.settle();
  assert.equal(w.push.calls[0].msg.body, `Ada a terminé ${w.workout.name} · 1 min · 3 séries`);
  w.cleanup();
});

test('a replay of the same session (200) sends nothing more', async () => {
  const w = await world();
  assert.equal((await w.save(w.ada)).status, 201);
  assert.equal((await w.save(w.ada)).status, 200);
  await w.settle();
  assert.equal(w.push.calls.length, 2);
  w.cleanup();
});

test('a session finished more than 12 hours before it is saved sends nothing', async () => {
  const w = await world();
  assert.equal((await w.save(w.ada, { startedAt: TEST_NOW - 14 * HOUR, finishedAt: TEST_NOW - 13 * HOUR })).status, 201);
  await w.settle();
  assert.equal(w.push.calls.length, 0);
  assert.equal((await w.save(w.ada, { startedAt: TEST_NOW - 13 * HOUR, finishedAt: TEST_NOW - 12 * HOUR })).status, 201);
  await w.settle();
  assert.equal(w.push.calls.length, 2);
  w.cleanup();
});

test('preferences: a member who follows only Bob is not notified for Ada', async () => {
  const w = await world();
  const r = await w.cleo('/api/settings', put({ notifications: { sessions: [w.ids.bob, 999], likes: true } }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.notifications, { sessions: [w.ids.bob], likes: true, review: true });
  assert.deepEqual((await w.cleo('/api/bootstrap')).body.settings.notifications, { sessions: [w.ids.bob], likes: true, review: true });
  await w.save(w.ada);
  await w.settle();
  assert.deepEqual(w.sent(), [endpoint('bob')]);
  w.cleanup();
});

test('invalid preferences are refused before anything is written', async () => {
  const w = await world();
  for (const notifications of [null, 'all', { sessions: 'some', likes: true }, { sessions: [1.5], likes: true }, { sessions: 'all', likes: 'yes' }, { sessions: 'all' }]) {
    const r = await w.bob('/api/settings', put({ restSeconds: 120, notifications }));
    assert.equal(r.status, 400, JSON.stringify(notifications));
    assert.equal(r.body.error, 'notifications invalides');
  }
  const boot = (await w.bob('/api/bootstrap')).body;
  assert.notEqual(boot.settings.restSeconds, 120);
  assert.deepEqual(boot.settings.notifications, { sessions: 'all', likes: true, review: true });
  w.cleanup();
});

test('parsePrefs', () => {
  assert.deepEqual(parsePrefs({ sessions: 'all', likes: false }), { sessions: 'all', likes: false, review: true });
  assert.deepEqual(parsePrefs({ sessions: [3, 2, 3], likes: true }), { sessions: [3, 2], likes: true, review: true });
  assert.equal(parsePrefs({ sessions: [-1], likes: true }), undefined);
  assert.equal(parsePrefs([]), undefined);
  assert.equal(parsePrefs(undefined), undefined);
});

test('a gone subscription is deleted and the others still receive theirs', async () => {
  const w = await world((to: PushTarget) => (to.endpoint === endpoint('bob') ? 'gone' : 'ok'));
  assert.equal((await w.save(w.ada)).status, 201);
  await w.settle();
  assert.deepEqual(w.sent().sort(), [endpoint('bob'), endpoint('cleo')]);
  assert.deepEqual(subsOf(w.db).map((s) => s.endpoint), [endpoint('cleo')]);
  w.cleanup();
});

test('a failing or throwing push service keeps the subscriptions and the save still answers 201', async () => {
  const w = await world((to: PushTarget) => (to.endpoint === endpoint('bob') ? new Error('timeout') : 'failed'));
  const errors: unknown[] = [];
  const log = console.error;
  console.error = (...a: unknown[]) => { errors.push(a); };
  try {
    assert.equal((await w.save(w.ada)).status, 201);
    await w.settle();
  } finally {
    console.error = log;
  }
  assert.equal(w.push.calls.length, 2);
  assert.deepEqual(subsOf(w.db).map((s) => s.endpoint), [endpoint('bob'), endpoint('cleo')]);
  assert.ok(!JSON.stringify(errors).includes('fcm.googleapis.com'), 'no endpoint in the logs');
  w.cleanup();
});

test('a sender that rejects never fails the save nor leaves a rejected promise', async () => {
  const w = await world();
  w.push.send = () => { throw new Error('sync boom'); };
  const log = console.error;
  console.error = () => {};
  try {
    assert.equal((await w.save(w.ada)).status, 201);
    await w.settle();
  } finally {
    console.error = log;
  }
  assert.equal(subsOf(w.db).length, 2);
  w.cleanup();
});

test('like: the owner is notified once per liker, never again after unlike and like', async () => {
  const w = await world();
  await w.ada('/api/push/subscriptions', sub('ada'));
  const s = (await w.save(w.ada)).body.id as number;
  await w.settle();
  w.push.calls.length = 0;
  await w.bob(`/api/sessions/${s}/like`, put({}));
  await w.bob(`/api/sessions/${s}/like`, DEL);
  await w.bob(`/api/sessions/${s}/like`, put({}));
  await w.settle();
  assert.deepEqual(w.push.calls.map((c) => [c.to.endpoint, c.msg]), [[
    endpoint('ada'),
    { title: 'Trainerr', body: `Bob a aimé ta séance ${w.workout.name}`, url: `/?session=${s}`, tag: `like-${s}-${w.ids.bob}` },
  ]]);
  w.cleanup();
});

test('like: nothing when the owner turned likes off', async () => {
  const w = await world();
  await w.ada('/api/push/subscriptions', sub('ada'));
  await w.ada('/api/settings', put({ notifications: { sessions: 'all', likes: false } }));
  const s = (await w.save(w.ada)).body.id as number;
  await w.settle();
  w.push.calls.length = 0;
  await w.cleo(`/api/sessions/${s}/like`, put({}));
  await w.settle();
  assert.equal(w.push.calls.length, 0);
  w.cleanup();
});

test('the same browser used by two members: the endpoint moves to the last one', async () => {
  const w = await world();
  assert.equal((await w.cleo('/api/push/subscriptions', sub('bob'))).status, 204);
  assert.deepEqual(subsOf(w.db), [{ user_id: w.ids.cleo, endpoint: endpoint('bob') }, { user_id: w.ids.cleo, endpoint: endpoint('cleo') }]);
  // Bob cannot delete it any more, Cleo's preferences now decide
  assert.equal((await w.bob('/api/push/subscriptions', unsub('bob'))).status, 204);
  assert.equal(subsOf(w.db).length, 2);
  await w.cleo('/api/settings', put({ notifications: { sessions: [], likes: true } }));
  await w.save(w.ada);
  await w.settle();
  assert.equal(w.push.calls.length, 0);
  w.cleanup();
});

test('a member deletes only their own subscription', async () => {
  const w = await world();
  assert.equal((await w.ada('/api/push/subscriptions', unsub('bob'))).status, 204);
  assert.equal(subsOf(w.db).length, 2);
  assert.equal((await w.bob('/api/push/subscriptions', unsub('bob'))).status, 204);
  assert.deepEqual(subsOf(w.db).map((s) => s.endpoint), [endpoint('cleo')]);
  w.cleanup();
});

test('subscription validation and the limit of 10 per member', async () => {
  const w = await world();
  for (const body of [
    { endpoint: 'http://fcm.googleapis.com/x', keys: KEYS },
    { endpoint: 'not a url', keys: KEYS },
    { endpoint: `https://fcm.googleapis.com/${'x'.repeat(2000)}`, keys: KEYS },
    { endpoint: endpoint('x'), keys: { p256dh: 'B'.repeat(87) } },
    { endpoint: endpoint('x'), keys: { p256dh: 'not base64!', auth: 'a'.repeat(22) } },
    { endpoint: endpoint('x') },
  ]) {
    assert.equal((await w.bob('/api/push/subscriptions', post(body))).status, 400, JSON.stringify(body).slice(0, 80));
  }
  for (let i = 0; i < 11; i++) await w.bob('/api/push/subscriptions', sub(`bob-${i}`));
  const bobs = subsOf(w.db).filter((s) => s.user_id === w.ids.bob).map((s) => s.endpoint);
  assert.equal(bobs.length, 10);
  assert.ok(!bobs.includes(endpoint('bob')), 'the oldest is dropped');
  assert.ok(bobs.includes(endpoint('bob-10')));
  w.cleanup();
});

test('test notification: only the caller’s devices', async () => {
  const w = await world();
  await w.bob('/api/push/subscriptions', sub('bob-tablet'));
  const r = await w.bob('/api/push/test', post({}));
  assert.deepEqual(r, { status: 200, body: { sent: 2 } });
  assert.deepEqual(w.sent().sort(), [endpoint('bob'), endpoint('bob-tablet')]);
  assert.equal(w.push.calls[0].msg.body, 'Les notifications marchent.');
  w.cleanup();
});

test('test notification: 5 a minute per member, then 429, per member', async () => {
  const w = await world();
  for (let i = 0; i < 5; i++) assert.equal((await w.bob('/api/push/test', post({}))).status, 200);
  const r = await w.bob('/api/push/test', post({}));
  assert.equal(r.status, 429);
  assert.match((r.body as Body).error, /Trop d’essais/);
  assert.equal((await w.ada('/api/push/test', post({}))).status, 200, 'another member is not limited');
  w.cleanup();
});

test('bootstrap: public key and preferences, never an endpoint or a key', async () => {
  const w = await world();
  const boot = (await w.bob('/api/bootstrap')).body as Body;
  assert.deepEqual(boot.push, { publicKey: 'test-public-key' });
  assert.deepEqual(boot.settings.notifications, { sessions: 'all', likes: true, review: true });
  const text = JSON.stringify(boot);
  assert.ok(!text.includes('fcm.googleapis.com'));
  assert.ok(!text.includes(KEYS.p256dh) && !text.includes(KEYS.auth));
  w.cleanup();
});

test('without a sender: push routes 404, push null', async () => {
  const ctx = setupMembers();
  const bob = ctx.as('demo-b', { name: 'Bob' });
  assert.equal((await bob('/api/bootstrap')).body.push, null);
  assert.equal((await bob('/api/push/subscriptions', sub('bob'))).status, 404);
  assert.equal((await bob('/api/push/test', post({}))).status, 404);
  ctx.cleanup();
});

test('AUTH_MODE=none: push routes 404 with indisponible, push null, no notification', async () => {
  const push = fakePush();
  const ctx = setup({ push });
  assert.equal((await ctx.json('/api/bootstrap')).body.push, null);
  for (const [path, init] of [['/api/push/subscriptions', sub('x')], ['/api/push/subscriptions', unsub('x')], ['/api/push/test', post({})]] as const) {
    const r = await ctx.json(path, init);
    assert.deepEqual(r, { status: 404, body: { error: 'indisponible' } });
  }
  ctx.cleanup();
});

test('webPushSender: the VAPID pair is generated once and kept', () => {
  const db = openDb(':memory:');
  const a = webPushSender(db, 'https://example.test');
  const b = webPushSender(db, 'https://example.test');
  assert.equal(a.publicKey, b.publicKey);
  assert.match(a.publicKey, /^[A-Za-z0-9_-]{87}$/);
  assert.equal(getSetting(db, 'vapid:public'), a.publicKey);
  assert.match(getSetting(db, 'vapid:private') ?? '', /^[A-Za-z0-9_-]{43}$/);
});

test('webPushSender: an invalid subject throws (the server then starts without notifications)', () => {
  const db = openDb(':memory:');
  assert.throws(() => webPushSender(db, 'ftp://example.test'));
});

test('only the known push services are accepted as endpoints', async () => {
  const w = await world();
  const refused = [
    'https://internal.example/x', 'https://localhost/x', 'https://10.0.0.1/x', 'https://[::1]/x', 'https://127.0.0.1/x',
    'https://fcm.googleapis.com.evil.example/x', 'https://evilpush.apple.com/x', 'https://push.apple.com.evil.example/x',
    'https://notify.windows.com/x', 'https://fcm.googleapis.com:8443/x', 'https://user:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com./x', 'https://evil.example/fcm.googleapis.com', 'https://jmt17.google.com.evil.example/x',
    'https://evil.jmt17.google.com/x',
  ];
  for (const e of refused) {
    const r = await w.bob('/api/push/subscriptions', post({ endpoint: e, keys: KEYS }));
    assert.deepEqual(r, { status: 400, body: { error: 'abonnement invalide' } }, e);
  }
  const accepted = [
    'https://fcm.googleapis.com/fcm/send/abc', 'https://fcm.googleapis.com:443/wp/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc', 'https://wns2-par02p.notify.windows.com/w/?token=abc', 'https://jmt17.google.com/fcm/send/abc',
  ];
  for (const e of accepted) assert.equal((await w.bob('/api/push/subscriptions', post({ endpoint: e, keys: KEYS }))).status, 204, e);
  w.cleanup();
});

test('PUSH_HOSTS: extra host suffixes given to the sender are accepted', async () => {
  const push = fakePush(undefined, ['push.example.test']);
  const ctx = setupMembers({ push });
  const bob = ctx.as('demo-b', { name: 'Bob' });
  for (const e of ['https://push.example.test/a', 'https://eu.push.example.test/a']) {
    assert.equal((await bob('/api/push/subscriptions', post({ endpoint: e, keys: KEYS }))).status, 204, e);
  }
  assert.equal((await bob('/api/push/subscriptions', post({ endpoint: 'https://xpush.example.test/a', keys: KEYS }))).status, 400);
  ctx.cleanup();
});

test('a stored subscription whose host is no longer allowed is skipped and deleted at send time', async () => {
  const w = await world();
  w.db.prepare('INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(w.ids.bob, 'https://internal.example/x', KEYS.p256dh, KEYS.auth, TEST_NOW);
  await w.save(w.ada);
  await w.settle();
  assert.deepEqual(w.sent().sort(), [endpoint('bob'), endpoint('cleo')]);
  assert.deepEqual(subsOf(w.db).map((s) => s.endpoint), [endpoint('bob'), endpoint('cleo')]);
  w.cleanup();
});

const DAY = 86_400_000;
const createdAt = (db: ReturnType<typeof openDb>, e: string) =>
  (db.prepare('SELECT created_at FROM push_subscriptions WHERE endpoint = ?').get(e) as { created_at: number }).created_at;

test('a subscription not refreshed for more than 60 days is skipped and deleted at send time', async () => {
  const w = await world();
  await w.bob('/api/push/subscriptions', sub('bob-old'));
  w.db.prepare('UPDATE push_subscriptions SET created_at = ? WHERE endpoint = ?').run(TEST_NOW - 61 * DAY, endpoint('bob-old'));
  w.db.prepare('UPDATE push_subscriptions SET created_at = ? WHERE endpoint = ?').run(TEST_NOW - 59 * DAY, endpoint('cleo'));
  await w.save(w.ada);
  await w.settle();
  assert.deepEqual(w.sent().sort(), [endpoint('bob'), endpoint('cleo')]);
  assert.deepEqual(subsOf(w.db).map((s) => s.endpoint), [endpoint('bob'), endpoint('cleo')]);
  // the same rule for likes and the test notification
  await w.bob('/api/push/subscriptions', sub('bob-old'));
  w.db.prepare('UPDATE push_subscriptions SET created_at = ? WHERE endpoint = ?').run(TEST_NOW - 61 * DAY, endpoint('bob-old'));
  assert.deepEqual((await w.bob('/api/push/test', post({}))).body, { sent: 1 });
  assert.ok(!subsOf(w.db).some((s) => s.endpoint === endpoint('bob-old')));
  w.cleanup();
});

test('a re-POST of the same subscription (app opened) refreshes its age', async () => {
  const w = await world();
  w.db.prepare('UPDATE push_subscriptions SET created_at = ? WHERE endpoint = ?').run(TEST_NOW - 61 * DAY, endpoint('bob'));
  assert.equal((await w.bob('/api/push/subscriptions', sub('bob'))).status, 204);
  assert.equal(createdAt(w.db, endpoint('bob')), TEST_NOW);
  await w.save(w.ada);
  await w.settle();
  assert.deepEqual(w.sent().sort(), [endpoint('bob'), endpoint('cleo')]);
  w.cleanup();
});

test('sign-out: deleting this browser’s subscription removes only the caller’s row for that endpoint', async () => {
  const w = await world();
  await w.bob('/api/push/subscriptions', sub('bob-tablet'));
  assert.equal((await w.bob('/api/push/subscriptions', unsub('bob-tablet'))).status, 204);
  assert.deepEqual(subsOf(w.db), [{ user_id: w.ids.bob, endpoint: endpoint('bob') }, { user_id: w.ids.cleo, endpoint: endpoint('cleo') }]);
  // another member signing out with Bob's endpoint changes nothing
  assert.equal((await w.cleo('/api/push/subscriptions', unsub('bob'))).status, 204);
  assert.equal(subsOf(w.db).length, 2);
  w.cleanup();
});

test('a session that ends more than 5 minutes in the future sends nothing', async () => {
  const w = await world();
  await w.save(w.ada, { startedAt: TEST_NOW, finishedAt: TEST_NOW + 6 * 60_000 });
  await w.settle();
  assert.equal(w.push.calls.length, 0);
  await w.save(w.ada, { startedAt: TEST_NOW + 1, finishedAt: TEST_NOW + 4 * 60_000 });
  await w.settle();
  assert.equal(w.push.calls.length, 2);
  w.cleanup();
});

test('notifications start after the response, not inside the request', async () => {
  const w = await world();
  await w.save(w.ada);
  assert.equal(w.push.calls.length, 0, 'nothing sent before the response');
  await w.settle();
  assert.equal(w.push.calls.length, 2);
  w.cleanup();
});

test('parsePushHosts', () => {
  assert.deepEqual(parsePushHosts(' .Push.Example.test, ,other.test '), ['push.example.test', 'other.test']);
  assert.deepEqual(parsePushHosts(undefined), []);
});
