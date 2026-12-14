import { test } from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import { BlockedAddress, createSafeFetch } from './safeFetch.ts';
import { acceptsEffort, anthropicErrorCode, anthropicProvider, requestFor, type AnthropicClientFactory } from './anthropic.ts';
import { AiFailure, type Task } from './provider.ts';

const KEY = 'sk-ant-api03-FAKE-0123456789-abcd';
const TASK: Task = {
  system: 'You build programmes.',
  user: 'Equipment: dumbbells.',
  schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false },
};
const ANSWER = { name: 'Push' };
const noNetwork = createSafeFetch({ allowedHosts: [], lookup: async () => ['93.184.216.34'], fetch: (async () => { throw new Error('no network in tests'); }) as any });
const fails = (code: string) => (e: unknown) => e instanceof AiFailure && e.code === code;

/** A fake SDK client: records what it is made with and asked, answers `reply` (or throws it). */
function fakeClient(reply: unknown) {
  const made: { apiKey: string; baseURL: string }[] = [];
  const params: any[] = [];
  const signals: (AbortSignal | undefined)[] = [];
  const factory: AnthropicClientFactory = (o) => {
    made.push({ apiKey: o.apiKey, baseURL: o.baseURL });
    return { beta: { messages: { parse: async (p, opts) => { params.push(p); signals.push(opts?.signal); if (reply instanceof Error) throw reply; return reply as any; } } } };
  };
  return { factory, made, params, signals };
}

test('the request: default model, structured output, medium effort, the server-side fallback, no sampling settings', async () => {
  const { factory, made, params, signals } = fakeClient({ stop_reason: 'end_turn', parsed_output: ANSWER });
  const call = anthropicProvider({ fetch: noNetwork, client: factory });
  assert.deepEqual(await call({ apiKey: KEY, baseUrl: null, model: null, task: TASK }), ANSWER);
  assert.deepEqual(made, [{ apiKey: KEY, baseURL: 'https://api.anthropic.com' }]);
  assert.ok(signals[0] instanceof AbortSignal, 'the whole call has a deadline');
  const p = params[0];
  assert.equal(p.model, 'claude-opus-5-5');
  assert.equal(p.max_tokens, 16000);
  assert.deepEqual(p.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(p.fallbacks, 'default');
  assert.equal(p.output_config.effort, 'medium');
  assert.equal(p.output_config.format.type, 'json_schema');
  assert.deepEqual(Object.keys(p.output_config.format.schema.properties), ['name']);
  assert.equal(p.system, TASK.system);
  assert.deepEqual(p.messages, [{ role: 'user', content: TASK.user }]);
  for (const k of ['temperature', 'top_p', 'top_k', 'tool_choice', 'tools', 'thinking']) assert.ok(!(k in p), k);
});

test('a new client for every request, with that member’s key, model and address', async () => {
  const { factory, made, params } = fakeClient({ stop_reason: 'end_turn', parsed_output: ANSWER });
  const call = anthropicProvider({ fetch: noNetwork, client: factory });
  await call({ apiKey: KEY, baseUrl: null, model: 'claude-sonnet-5-5', task: TASK });
  await call({ apiKey: 'sk-ant-api03-OTHER-0123456789', baseUrl: null, model: null, task: TASK });
  assert.deepEqual(made.map((x) => x.apiKey), [KEY, 'sk-ant-api03-OTHER-0123456789']);
  assert.equal(made[0].baseURL, 'https://api.anthropic.com');
  assert.equal(params[0].model, 'claude-sonnet-5-5');
});

test('stop reasons: refusal is refused, a cut answer or no parsed output is invalid', async () => {
  for (const [reply, code] of [
    [{ stop_reason: 'refusal', parsed_output: null }, 'refused'],
    [{ stop_reason: 'max_tokens', parsed_output: ANSWER }, 'invalid_answer'],
    [{ stop_reason: 'end_turn', parsed_output: null }, 'invalid_answer'],
  ] as const) {
    const call = anthropicProvider({ fetch: noNetwork, client: fakeClient(reply).factory });
    await assert.rejects(call({ apiKey: KEY, baseUrl: null, model: null, task: TASK }), fails(code), code);
  }
});

test('each SDK error class maps to its code', () => {
  const api = (status: number, type: string) => Anthropic.APIError.generate(status, { type: 'error', error: { type, message: 'x' } }, 'x', new Headers());
  assert.equal(anthropicErrorCode(api(401, 'authentication_error')), 'bad_key');
  assert.equal(anthropicErrorCode(api(403, 'permission_error')), 'bad_key');
  assert.equal(anthropicErrorCode(api(429, 'rate_limit_error')), 'quota');
  assert.equal(anthropicErrorCode(api(500, 'api_error')), 'unreachable');
  assert.equal(anthropicErrorCode(api(529, 'overloaded_error')), 'unreachable');
  assert.equal(anthropicErrorCode(api(404, 'not_found_error')), 'bad_model');
  assert.equal(anthropicErrorCode(api(400, 'invalid_request_error')), 'bad_model');
  assert.equal(anthropicErrorCode(new Anthropic.APIUserAbortError()), 'unreachable');
  assert.equal(anthropicErrorCode(new Anthropic.APIConnectionError({ message: 'down' })), 'unreachable');
  assert.equal(anthropicErrorCode(new Anthropic.APIConnectionTimeoutError()), 'unreachable');
  assert.equal(anthropicErrorCode(new Anthropic.APIConnectionError({ message: 'x', cause: new BlockedAddress() })), 'blocked');
  assert.equal(anthropicErrorCode(new BlockedAddress()), 'blocked');
  assert.equal(anthropicErrorCode(new Anthropic.AnthropicError('Failed to parse structured output')), 'invalid_answer');
  assert.equal(anthropicErrorCode(new Error('anything')), 'unreachable');
});

test('a stored address is ignored: Anthropic always goes to its own address', async () => {
  const { factory, made } = fakeClient({ stop_reason: 'end_turn', parsed_output: ANSWER });
  await anthropicProvider({ fetch: noNetwork, client: factory })({ apiKey: KEY, baseUrl: 'https://proxy.example.com', model: null, task: TASK });
  assert.equal(made[0].baseURL, 'https://api.anthropic.com');
});

test('the real SDK client goes through the guarded fetch: a name resolving to a private address is blocked, a fake service answers', async () => {
  const sent: { url: string; key: string | null; body: any }[] = [];
  const fakeService = (async (url: string, init: any) => {
    const body = JSON.parse(init.body);
    sent.push({ url: String(url), key: new Headers(init.headers).get('authorization'), body });
    return new Response(JSON.stringify({
      id: 'msg_fake', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null,
      content: [{ type: 'text', text: JSON.stringify(ANSWER) }], usage: { input_tokens: 10, output_tokens: 10 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as any;
  const safe = createSafeFetch({ allowedHosts: [], lookup: async () => ['93.184.216.34'], fetch: fakeService });
  const call = anthropicProvider({ fetch: safe });
  assert.deepEqual(await call({ apiKey: KEY, baseUrl: null, model: null, task: TASK }), ANSWER);
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /^https:\/\/api\.anthropic\.com\/v1\/messages/);
  assert.equal(sent[0].key, `Bearer ${KEY}`);
  assert.equal(sent[0].body.output_config.effort, 'medium');
  const inside = createSafeFetch({ allowedHosts: [], lookup: async () => ['10.0.0.8'], fetch: fakeService });
  await assert.rejects(anthropicProvider({ fetch: inside })({ apiKey: KEY, baseUrl: null, model: null, task: TASK }), fails('blocked'));
  assert.equal(sent.length, 1, 'nothing sent to the private address');
});

test('a 401 through the real SDK is bad_key, a 404 is bad_model, a 429 with a long retry-after is quota at once', async () => {
  const answering = (status: number, type: string, headers: Record<string, string> = {}) => {
    let calls = 0;
    const safe = createSafeFetch({ allowedHosts: [], lookup: async () => ['93.184.216.34'], fetch: (async () => {
      calls++;
      return new Response(JSON.stringify({ type: 'error', error: { type, message: 'x' } }), { status, headers: { 'content-type': 'application/json', ...headers } });
    }) as any });
    return { call: anthropicProvider({ fetch: safe }), calls: () => calls };
  };
  const a = answering(401, 'authentication_error');
  await assert.rejects(a.call({ apiKey: KEY, baseUrl: null, model: null, task: TASK }), fails('bad_key'));
  const b = answering(404, 'not_found_error');
  await assert.rejects(b.call({ apiKey: KEY, baseUrl: null, model: 'claude-nope', task: TASK }), fails('bad_model'));
  const c = answering(429, 'rate_limit_error', { 'retry-after': '3600' });
  const started = Date.now();
  await assert.rejects(c.call({ apiKey: KEY, baseUrl: null, model: null, task: TASK }), fails('quota'));
  assert.equal(c.calls(), 1);
  assert.ok(Date.now() - started < 2000);
});

test('the parameters follow the model: fallback only where it exists, effort only where it is accepted', () => {
  const p = (model: string) => requestFor(model, TASK) as any;
  for (const m of ['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-2', 'claude-mythos-5', 'claude-sonnet-5-5']) {
    assert.deepEqual(p(m).betas, ['server-side-fallback-2026-07-01'], m);
    assert.equal(p(m).fallbacks, 'default', m);
    assert.equal(p(m).output_config.effort, 'medium', m);
  }
  for (const m of ['claude-sonnet-5', 'claude-haiku-4-5', 'claude-sonnet-4-5-20250929', 'claude-opus-4-1', 'claude-3-5-haiku-latest', 'my-proxy-model']) {
    assert.ok(!('betas' in p(m)) && !('fallbacks' in p(m)), m);
  }
  for (const m of ['claude-haiku-4-5', 'claude-haiku-4-5-20251001', 'claude-sonnet-4-5', 'claude-sonnet-4-20250514', 'claude-opus-4-1', 'claude-opus-4-20250514', 'claude-3-7-sonnet-latest', 'my-proxy-model']) {
    assert.equal(acceptsEffort(m), false, m);
    assert.ok(!('effort' in p(m).output_config), m);
    assert.equal(p(m).output_config.format.type, 'json_schema', m);
  }
  for (const m of ['claude-opus-4-5', 'claude-opus-4-6', 'claude-sonnet-4-6', 'claude-sonnet-5', 'claude-opus-5-5', 'claude-fable-5-2']) assert.equal(acceptsEffort(m), true, m);
});

test('the whole call has a deadline: a service that never answers is unreachable', async () => {
  const safe = createSafeFetch({ allowedHosts: [], lookup: async () => ['93.184.216.34'], fetch: ((_url: string, init: any) => new Promise((_, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal.reason ?? new DOMException('aborted', 'AbortError')));
  })) as any });
  const started = Date.now();
  await assert.rejects(anthropicProvider({ fetch: safe, deadlineMs: 80 })({ apiKey: KEY, baseUrl: null, model: null, task: TASK }), fails('unreachable'));
  assert.ok(Date.now() - started < 3000);
});
