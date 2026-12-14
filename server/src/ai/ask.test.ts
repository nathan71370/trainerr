import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../db.ts';
import { testAi } from '../testHelpers.ts';
import { AiFailure, type AiError, type Provider, type Task } from './provider.ts';
import { AiLimit, aiError, createAsk } from './ask.ts';
import type { AiOptions } from './types.ts';

const TASK: Task = { system: 's', user: 'u', schema: { type: 'object', properties: {}, required: [], additionalProperties: false } };
const KEY = 'sk-ant-api03-FAKE-0123456789-abcd';

function setup(provider: Provider, clock = { t: 0 }) {
  const db = openDb(new DatabaseSync(':memory:'));
  db.prepare("INSERT OR IGNORE INTO users (id, name, created_at) VALUES (1, 'A', 0)").run();
  const ai: AiOptions = testAi({ anthropic: provider, openai: provider });
  const ask = createAsk({ ai, db, now: () => clock.t });
  const save = (uid: number, provider: 'anthropic' | 'openai' = 'anthropic', baseUrl: string | null = null, model: string | null = null) =>
    db.prepare('INSERT OR REPLACE INTO ai_settings (user_id, provider, key_cipher, key_last4, base_url, model, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0)')
      .run(uid, provider, ai.box.seal(KEY, uid), KEY.slice(-4), baseUrl, model);
  return { db, ai, ask, save, clock };
}

test('no key: AiFailure no_key, the provider is not called and nothing counts', async () => {
  let calls = 0;
  const { ask, save } = setup(async () => { calls++; return {}; });
  for (let i = 0; i < 40; i++) await assert.rejects(ask(1, TASK), (e: unknown) => e instanceof AiFailure && e.code === 'no_key');
  assert.equal(calls, 0);
  save(1);
  assert.deepEqual(await ask(1, TASK), {}, 'the limit was not used up');
});

test('unreadable key (another secret): unreadable_key, provider not called, nothing counts', async () => {
  let calls = 0;
  const { ask, db, ai } = setup(async () => { calls++; return {}; });
  db.prepare('INSERT INTO ai_settings (user_id, provider, key_cipher, key_last4, base_url, model, updated_at) VALUES (1, ?, ?, ?, NULL, NULL, 0)')
    .run('anthropic', ai.box.seal(KEY, 99), '1234'); // sealed for another account: does not open for 1
  for (let i = 0; i < 40; i++) await assert.rejects(ask(1, TASK), (e: unknown) => e instanceof AiFailure && e.code === 'unreadable_key');
  assert.equal(calls, 0);
});

test('the provider is chosen from the stored column, with that member’s key, address and model', async () => {
  const seen: any[] = [];
  const { ask, save } = setup(async (c) => { seen.push(c); return { ok: 1 }; });
  save(1, 'openai', 'https://llm.example.com/v1', 'm1');
  assert.deepEqual(await ask(1, TASK), { ok: 1 });
  assert.deepEqual(seen[0], { apiKey: KEY, baseUrl: 'https://llm.example.com/v1', model: 'm1', task: TASK });
});

test('the 31st request in an hour throws AiLimit; the window slides', async () => {
  const { ask, save, clock } = setup(async () => ({}));
  save(1);
  for (let i = 0; i < 30; i++) { clock.t = i; await ask(1, TASK); }
  clock.t = 100;
  await assert.rejects(ask(1, TASK), (e: unknown) => e instanceof AiLimit);
  clock.t = 3_600_000;
  await ask(1, TASK);
});

test('a blocked failure is refunded, others count; the limit is per app instance', async () => {
  let code: AiError = 'blocked';
  const { ask, save } = setup(async () => { throw new AiFailure(code); });
  save(1);
  for (let i = 0; i < 40; i++) await assert.rejects(ask(1, TASK), (e: unknown) => e instanceof AiFailure && e.code === 'blocked');
  code = 'unreachable';
  for (let i = 0; i < 30; i++) await assert.rejects(ask(1, TASK), (e: unknown) => e instanceof AiFailure && e.code === 'unreachable');
  await assert.rejects(ask(1, TASK), (e: unknown) => e instanceof AiLimit);
  const other = setup(async () => ({}));
  other.save(1);
  await other.ask(1, TASK);
});

test('aiError: status and French message per code, never anything else', async () => {
  const app = new Hono();
  app.get('/:code', (c) => {
    const code = c.req.param('code');
    return aiError(c, code === 'limit' ? new AiLimit() : new AiFailure(code as AiError));
  });
  const want: Record<string, number> = { no_key: 409, unreadable_key: 409, bad_key: 502, bad_model: 502, quota: 502, refused: 502, unreachable: 502, blocked: 502, invalid_answer: 502, limit: 429 };
  for (const [code, status] of Object.entries(want)) {
    const res = await app.request(`/${code}`);
    assert.equal(res.status, status, code);
    const body = await res.json() as { error: string; message: string };
    assert.equal(body.error, code);
    assert.ok(body.message.length > 20 && !/[']/.test(body.message), `${code}: curly apostrophes only`);
    assert.deepEqual(Object.keys(body).sort(), ['error', 'message']);
  }
  const blocked = await (await app.request('/blocked')).json() as { message: string };
  assert.match(blocked.message, /AI_ALLOWED_HOSTS/);
  const limit = await (await app.request('/limit')).json() as { message: string };
  assert.equal(limit.message, 'Tu as atteint la limite de 30 demandes par heure : réessaie plus tard.');
});

test('aiError rethrows what it does not know', () => {
  assert.throws(() => aiError({ json: () => { throw new Error('x'); } } as any, new Error('boom')), /boom/);
});
