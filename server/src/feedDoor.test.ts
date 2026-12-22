import { test } from 'node:test';
import assert from 'node:assert/strict';
import { post, setup, setupMembers } from './testHelpers.ts';

const T = Date.parse('2026-11-06T08:00:00Z');
const TOKEN = 'feed-token-for-tests';
const bearer = (token: string) => ({ headers: { authorization: `Bearer ${token}` } });

/** Ada then Bob finish a session; nobody is signed in on the requests to the door. */
async function world() {
  const ctx = setupMembers();
  const ada = ctx.as('demo-a', { name: 'Ada', admin: true });
  const bob = ctx.as('demo-b', { name: 'Bob' });
  const boot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const ex: number = boot.exercises[0].id;
  // A member who is not the first has no programme yet: Bob makes his own workout.
  const bobWorkout: number = (await bob('/api/workouts', post({ name: 'Haut du corps', items: [{ exerciseId: ex, sets: 2 }] }))).body.id;
  const sets = [{ exerciseId: ex, setIndex: 0, reps: 8, weight: 20 }];
  const first = (await ada('/api/sessions', post({ workoutId: boot.workouts[0].id, date: '2026-11-06', startedAt: T, finishedAt: T + 52 * 60_000, sets }))).body.id;
  const second = (await bob('/api/sessions', post({ workoutId: bobWorkout, date: '2026-11-06', startedAt: T + 3_600_000, finishedAt: T + 3_600_000 + 30 * 60_000 + 20_000, sets }))).body.id;
  return { ...ctx, out: ctx.as(null), boot, first, second };
}

test('the feed door: one line per finished session, newest first, and nothing else of it', async () => {
  process.env.FEED_TOKEN = TOKEN;
  const { out, boot, first, second, cleanup } = await world();
  const res = await out('/api/v1/feed', bearer(TOKEN));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    items: [
      { id: `session-${second}`, at: T + 3_600_000 + 30 * 60_000 + 20_000, who: 'Bob', action: 'trained', title: 'Haut du corps', detail: '30', path: '/' },
      { id: `session-${first}`, at: T + 52 * 60_000, who: 'Ada', action: 'trained', title: boot.workouts[0].name, detail: '52', path: '/' },
    ],
  });
  assert.equal((await out('/api/v1/feed?limit=1', bearer(TOKEN))).body.items.length, 1);
  assert.equal((await out('/api/v1/feed?limit=abc', bearer(TOKEN))).body.items.length, 2);
  cleanup();
  delete process.env.FEED_TOKEN;
});

test('the feed door: missing or wrong token 401, and the MCP token does not open it', async () => {
  process.env.FEED_TOKEN = TOKEN;
  process.env.MCP_TOKEN = 'the-mcp-token';
  const { out, cleanup } = await world();
  for (const init of [{}, bearer('nope'), bearer(`${TOKEN}x`), bearer('the-mcp-token')]) {
    const res = await out('/api/v1/feed', init);
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { error: 'invalid_token' });
  }
  // the feed token opens nothing else
  assert.notEqual((await out('/api/feed', bearer(TOKEN))).status, 200);
  cleanup();
  delete process.env.FEED_TOKEN;
  delete process.env.MCP_TOKEN;
});

test('the feed door is off without FEED_TOKEN, and without sign-in (alone there is no feed)', async () => {
  delete process.env.FEED_TOKEN;
  const members = await world();
  assert.equal((await members.out('/api/v1/feed', bearer(TOKEN))).status, 503);
  members.cleanup();

  process.env.FEED_TOKEN = TOKEN;
  const alone = setup();
  const res = await alone.app.request('/api/v1/feed', { headers: { host: 'trainerr.test', authorization: `Bearer ${TOKEN}` } });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'api_disabled' });
  alone.cleanup();
  delete process.env.FEED_TOKEN;
});
