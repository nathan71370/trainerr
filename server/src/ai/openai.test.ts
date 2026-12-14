import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSafeFetch } from './safeFetch.ts';
import { openAiProvider, statusCode } from './openai.ts';
import { AiFailure, type Task } from './provider.ts';

const KEY = 'gsk_FAKE_KEY_0123456789abcdefgh';
const BASE = 'https://llm.example.com/v1';
const TASK: Task = {
  system: 'You build programmes.',
  user: 'Equipment: dumbbells.',
  schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false },
};
const ANSWER = { name: 'Push' };
const completion = (content: unknown, extra: Record<string, unknown> = {}) => new Response(JSON.stringify({ choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content }, ...extra }] }), { status: 200, headers: { 'content-type': 'application/json' } });

function service(answer: (url: string, init: any) => Response | Promise<Response>, lookup: (h: string) => string[] = () => ['93.184.216.34']) {
  const sent: { url: string; headers: Headers; body: any }[] = [];
  const fetch = createSafeFetch({ allowedHosts: [], lookup: async (h) => lookup(h), fetch: (async (url: string, init: any) => { sent.push({ url: String(url), headers: new Headers(init.headers), body: init.body ? JSON.parse(init.body) : null }); return answer(String(url), init); }) as any });
  return { call: openAiProvider({ fetch }), sent };
}
const fails = (code: string) => (e: unknown) => e instanceof AiFailure && e.code === code;
const input = { apiKey: KEY, baseUrl: BASE, model: 'some-model', task: TASK };

test('the request: POST {base}/chat/completions, bearer key, user-agent, schema in the system message, json_object', async () => {
  const { call, sent } = service(() => completion(JSON.stringify(ANSWER)));
  assert.deepEqual(await call({ ...input, baseUrl: `${BASE}/` }), ANSWER);
  const s = sent[0];
  assert.equal(s.url, `${BASE}/chat/completions`);
  assert.equal(s.headers.get('authorization'), `Bearer ${KEY}`);
  assert.equal(s.headers.get('user-agent'), 'Trainerr');
  assert.equal(s.body.model, 'some-model');
  assert.deepEqual(s.body.response_format, { type: 'json_object' });
  assert.deepEqual(s.body.messages.map((x: any) => x.role), ['system', 'user']);
  assert.ok(s.body.messages[0].content.startsWith(TASK.system));
  assert.ok(s.body.messages[0].content.includes('Answer with one JSON object matching this JSON schema: ' + JSON.stringify(TASK.schema)));
  assert.equal(s.body.messages[1].content, TASK.user);
});

test('no default address or model: missing ones are bad_model and nothing is sent', async () => {
  const { call, sent } = service(() => completion('{}'));
  await assert.rejects(call({ ...input, baseUrl: null }), fails('bad_model'));
  await assert.rejects(call({ ...input, model: null }), fails('bad_model'));
  assert.equal(sent.length, 0);
});

test('HTTP statuses map to the error codes, without echoing the body; a redirect is never followed with the key', async () => {
  assert.deepEqual([401, 403, 429, 402, 400, 404, 500, 503].map(statusCode), ['bad_key', 'bad_key', 'quota', 'quota', 'bad_model', 'bad_model', 'unreachable', 'unreachable']);
  for (const status of [401, 403, 429, 402, 400, 404, 500]) {
    const { call } = service(() => new Response(`{"error":{"message":"Invalid API Key ${KEY}"}}`, { status }));
    await assert.rejects(call(input), (e: unknown) => e instanceof AiFailure && e.code === statusCode(status) && !String(e.message).includes(KEY), String(status));
  }
  const { call, sent } = service((url) => (url.includes('llm.example') ? new Response(null, { status: 307, headers: { location: 'https://elsewhere.example.com/x' } }) : completion('{}')));
  await assert.rejects(call(input), fails('unreachable'));
  assert.equal(sent.length, 1);
});

test('a private address is blocked before anything is sent; a dead service is unreachable', async () => {
  const { call, sent } = service(() => completion('{}'), (h) => (h === 'llm.home.example' ? ['192.168.1.20'] : ['93.184.216.34']));
  await assert.rejects(call({ ...input, baseUrl: 'https://llm.home.example/v1' }), fails('blocked'));
  assert.equal(sent.length, 0);
  const dead = service(() => { throw new TypeError('fetch failed'); });
  await assert.rejects(dead.call(input), fails('unreachable'));
});

test('answers: refusal, content filter, code fence, not JSON, too large', async () => {
  const cases: [Response, string | 'ok'][] = [
    [completion(null, { message: { role: 'assistant', content: null, refusal: 'I cannot help with that.' } }), 'refused'],
    [completion('', { finish_reason: 'content_filter' }), 'refused'],
    [completion(`Here you go:\n\`\`\`json\n${JSON.stringify(ANSWER)}\n\`\`\``), 'ok'],
    [completion('no idea, sorry'), 'invalid_answer'],
    [completion(42), 'invalid_answer'],
    [new Response('not json', { status: 200 }), 'invalid_answer'],
    [new Response(JSON.stringify({ choices: [] }), { status: 200 }), 'invalid_answer'],
    [new Response('x'.repeat(1024 * 1024 + 10), { status: 200 }), 'invalid_answer'],
  ];
  for (const [res, want] of cases) {
    const { call } = service(() => res);
    const p = call(input);
    if (want === 'ok') assert.deepEqual(await p, ANSWER);
    else await assert.rejects(p, fails(want), want);
  }
});
