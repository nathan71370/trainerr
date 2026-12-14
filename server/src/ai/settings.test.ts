import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEL, put, setup, setupMembers, testAi } from '../testHelpers.ts';

const KEY = 'sk-test-0123456789abcdefghij';
const KEY2 = 'sk-other-0123456789abcdefghij';

test('PUT then GET never shows the key nor the cipher; the row does not hold the plain key', async () => {
  const { json, db, cleanup } = setup({ ai: testAi() });
  assert.deepEqual((await json('/api/ai/settings')).body, { settings: null });
  const r = await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { provider: 'anthropic', keyLast4: KEY.slice(-4), baseUrl: null, model: null });
  const got = await json('/api/ai/settings');
  assert.deepEqual(got.body, { settings: r.body });
  assert.ok(!JSON.stringify([r.body, got.body]).includes(KEY));
  const row = db.prepare('SELECT key_cipher FROM ai_settings').get() as { key_cipher: Uint8Array };
  assert.ok(!Buffer.from(row.key_cipher).includes(Buffer.from(KEY)));
  cleanup();
});

test('each member sees and deletes only their own row', async () => {
  const { as, db, cleanup } = setupMembers({ ai: testAi() });
  const a = as('a'), b = as('b');
  await a('/api/ai/settings', put({ provider: 'anthropic', key: KEY }));
  assert.deepEqual((await b('/api/ai/settings')).body, { settings: null });
  await b('/api/ai/settings', put({ provider: 'anthropic', key: KEY2 }));
  assert.equal((await b('/api/ai/settings', DEL)).status, 204);
  assert.equal((await a('/api/ai/settings')).body.settings.keyLast4, KEY.slice(-4));
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM ai_settings').get() as { n: number }).n, 1);
  cleanup();
});

test('a PUT without key keeps the stored one while the provider is unchanged, else 400', async () => {
  const { json, cleanup } = setup({ ai: testAi() });
  assert.equal((await json('/api/ai/settings', put({ provider: 'anthropic' }))).status, 400, 'nothing stored yet');
  await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY }));
  const r = await json('/api/ai/settings', put({ provider: 'anthropic', model: 'some-model' }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { provider: 'anthropic', keyLast4: KEY.slice(-4), baseUrl: null, model: 'some-model' });
  const c = await json('/api/ai/settings', put({ provider: 'openai', baseUrl: 'https://llm.example.com/v1', model: 'm' }));
  assert.equal(c.status, 400);
  assert.match(c.body.error, /clé/);
  assert.equal((await json('/api/ai/settings')).body.settings.provider, 'anthropic', 'unchanged');
  cleanup();
});

test('openai needs a base URL and a model; addresses are checked and normalised', async () => {
  const { json, cleanup } = setup({ ai: testAi() });
  const base = { provider: 'openai', key: KEY };
  assert.equal((await json('/api/ai/settings', put(base))).status, 400);
  assert.equal((await json('/api/ai/settings', put({ ...base, baseUrl: 'https://llm.example.com/v1' }))).status, 400);
  assert.equal((await json('/api/ai/settings', put({ ...base, model: 'm' }))).status, 400);
  for (const baseUrl of ['http://llm.example.com/v1', 'https://user:pw@llm.example.com/v1', 'https://llm.example.com/v1?a=1', 'https://llm.example.com/#x', 'not a url', 'https://x.example.com/' + 'a'.repeat(300)]) {
    const r = await json('/api/ai/settings', put({ ...base, baseUrl, model: 'm' }));
    assert.equal(r.status, 400, baseUrl);
    assert.ok(typeof r.body.error === 'string');
  }
  const ok = await json('/api/ai/settings', put({ ...base, baseUrl: 'https://llm.example.com/v1///', model: 'my-model' }));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.baseUrl, 'https://llm.example.com/v1');
  cleanup();
});

test('key and model shapes', async () => {
  const { json, cleanup } = setup({ ai: testAi() });
  for (const key of ['short', 'has space inside 0123456789abcdef', 'x'.repeat(301), 'clé-0123456789abcdefghijkl', 42])
    assert.equal((await json('/api/ai/settings', put({ provider: 'anthropic', key }))).status, 400, String(key));
  for (const model of ['has space', 'x'.repeat(101), 7])
    assert.equal((await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY, model }))).status, 400, String(model));
  assert.equal((await json('/api/ai/settings', put({ provider: 'gemini', key: KEY }))).status, 400);
  assert.equal((await json('/api/ai/settings', { method: 'PUT', body: 'nope' })).status, 400);
  cleanup();
});

test('DELETE then GET gives null', async () => {
  const { json, cleanup } = setup({ ai: testAi() });
  await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY }));
  assert.equal((await json('/api/ai/settings', DEL)).status, 204);
  assert.deepEqual((await json('/api/ai/settings')).body, { settings: null });
  cleanup();
});

test('without a key box every route is 404 indisponible and bootstrap says ai: null', async () => {
  const { json, cleanup } = setup({ ai: null });
  for (const init of [{}, put({ provider: 'anthropic', key: KEY }), DEL]) {
    const r = await json('/api/ai/settings', init);
    assert.equal(r.status, 404);
    assert.deepEqual(r.body, { error: 'indisponible' });
  }
  assert.equal((await json('/api/bootstrap')).body.ai, null);
  cleanup();
});

test('bootstrap says whether the member has configured the AI', async () => {
  const { json, cleanup } = setup({ ai: testAi() });
  assert.deepEqual((await json('/api/bootstrap')).body.ai, { configured: false });
  await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY }));
  assert.deepEqual((await json('/api/bootstrap')).body.ai, { configured: true });
  cleanup();
});

test('answers are not cached', async () => {
  const { req, cleanup } = setup({ ai: testAi() });
  assert.equal((await req('/api/ai/settings')).headers.get('cache-control'), 'private, no-store');
  cleanup();
});

test('storedKey: none, the key, or unreadable after the secret changed', async () => {
  const { storedKey } = await import('./settings.ts');
  const { keyBoxFromSecret } = await import('./keyBox.ts');
  const ai = testAi();
  const { json, db, cleanup } = setup({ ai });
  assert.equal(storedKey(db, ai.box, 1), 'none');
  await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY }));
  assert.deepEqual(storedKey(db, ai.box, 1), { provider: 'anthropic', apiKey: KEY, baseUrl: null, model: null });
  assert.equal(storedKey(db, keyBoxFromSecret('another-secret-entirely'), 1), 'unreadable');
  cleanup();
});

test('the service address cannot change without the key being pasted again; anthropic takes no address', async () => {
  const { json, cleanup } = setup({ ai: testAi() });
  const url = 'https://llm.example.com/v1';
  assert.equal((await json('/api/ai/settings', put({ provider: 'openai', key: KEY, baseUrl: url, model: 'm' }))).status, 200);
  // same address, no key: fine
  assert.equal((await json('/api/ai/settings', put({ provider: 'openai', baseUrl: url, model: 'm2' }))).status, 200);
  // another address, no key: refused, the stored address is untouched
  for (const baseUrl of ['https://evil.example.com/v1', 'https://llm.example.com/v2']) {
    const r = await json('/api/ai/settings', put({ provider: 'openai', baseUrl, model: 'm' }));
    assert.equal(r.status, 400, baseUrl);
    assert.match(r.body.error, /clé/);
    assert.match(r.body.error, /adresse/);
  }
  assert.equal((await json('/api/ai/settings')).body.settings.baseUrl, url);
  // clearing the address without the key is a change too (and openai needs one anyway)
  assert.equal((await json('/api/ai/settings', put({ provider: 'openai', baseUrl: null, model: 'm' }))).status, 400);
  // with the key it goes through
  const ok = await json('/api/ai/settings', put({ provider: 'openai', key: KEY, baseUrl: 'https://other.example.com/v1', model: 'm' }));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.baseUrl, 'https://other.example.com/v1');
  cleanup();
});

test('provider anthropic refuses a base URL and stores none', async () => {
  const { json, cleanup } = setup({ ai: testAi() });
  const r = await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY, baseUrl: 'https://llm.example.com/v1' }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /adresse/);
  assert.deepEqual((await json('/api/ai/settings')).body, { settings: null });
  const ok = await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY, baseUrl: '' }));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.baseUrl, null);
  assert.equal((await json('/api/ai/settings', put({ provider: 'anthropic', baseUrl: 'https://llm.example.com/v1' }))).status, 400);
  cleanup();
});
