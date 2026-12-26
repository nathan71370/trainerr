import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from './db.ts';
import { saveMeasures, type BodyMeasure } from './bodyMeasures.ts';
import { recordBodyWeight } from './bodyWeight.ts';
import { addDays } from './weekly.ts';
import { createApp } from './app.ts';
import { CATALOG } from './catalog/index.ts';
import { createMcpServer, parisDate } from './mcp.ts';
import { createMcpToken, deleteMcpToken } from './mcpTokens.ts';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const TOKEN = 'jeton-de-test';

function setup() {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  // Monday 7 December 2026, 23:30 UTC: already Tuesday 8 in Paris
  const app = createApp({ db, mediaDir, now: () => Date.parse('2026-12-07T23:30:00Z') });
  let n = 0;
  const post = (body: unknown, token: string | null = TOKEN) =>
    app.request('/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', host: 'trainerr.test', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  const rpc = async (method: string, params: unknown = {}) => {
    const res = await post({ jsonrpc: '2.0', id: ++n, method, params });
    assert.equal(res.status, 200, method);
    return (await res.json()) as { result: Record<string, any>; error?: unknown };
  };
  /** Calls a tool and returns its JSON (or its error message). */
  const call = async (name: string, args: unknown = {}) => {
    const { result } = await rpc('tools/call', { name, arguments: args });
    const text = result.content[0].text as string;
    return { isError: result.isError === true, text, data: result.isError ? null : JSON.parse(text) };
  };
  const json = async (path: string, init: RequestInit = {}) => {
    const res = await app.request(path, { ...init, headers: { 'content-type': 'application/json', host: 'trainerr.test' } });
    return { status: res.status, body: await res.json() };
  };
  return { db, post, rpc, call, json, cleanup: () => rmSync(mediaDir, { recursive: true, force: true }) };
}

const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } };

test('without MCP_TOKEN in the environment, /mcp answers 503', async () => {
  delete process.env.MCP_TOKEN;
  const { post, cleanup } = setup();
  const res = await post(initialize);
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /MCP_TOKEN/);
  cleanup();
});

test('missing or wrong token: 401', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { post, cleanup } = setup();
  for (const token of [null, 'mauvais', `${TOKEN}x`]) {
    const res = await post(initialize, token);
    assert.equal(res.status, 401, String(token));
    assert.match(res.headers.get('www-authenticate') ?? '', /Bearer/);
  }
  cleanup();
});

test('initialisation then tool list: six tools, all read-only', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { rpc, cleanup } = setup();
  const init = await rpc('initialize', initialize.params);
  assert.equal(init.result.serverInfo.name, 'trainerr');
  const { result } = await rpc('tools/list');
  assert.deepEqual(result.tools.map((t: { name: string }) => t.name), ['get_weekly_summary', 'get_recent_sessions', 'get_program', 'get_exercise_history', 'get_body_weight', 'get_body_composition']);
  for (const t of result.tools) {
    assert.equal(t.annotations.readOnlyHint, true, t.name);
    assert.ok(t.description.length > 20, t.name);
  }
  assert.deepEqual(Object.keys(result.tools[0].inputSchema.properties), ['date']);
  assert.deepEqual(Object.keys(result.tools[1].inputSchema.properties), ['limit']);
  assert.deepEqual(Object.keys(result.tools[3].inputSchema.properties), ['exerciseId', 'exerciseName', 'limit']);
  assert.deepEqual(Object.keys(result.tools[4].inputSchema.properties), ['limit']);
  assert.deepEqual(Object.keys(result.tools[5].inputSchema.properties), ['days']);
  assert.match(result.tools[5].description, /7 jours/);
  assert.match(result.tools[5].description, /14 jours/);
  cleanup();
});

test('the tools read the real data: review, sessions, program, history of an exercise', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, call, json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-12-08')).body;
  const a = boot.workouts[0];
  const pull = a.items[0].exerciseId;
  const curl = a.items[4].exerciseId;
  const send = (date: string, sets: unknown[], startedAt = Date.parse(`${date}T18:00:00Z`)) =>
    json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: a.id, date, startedAt, finishedAt: startedAt + 2_400_000, sets }) });
  await send('2026-12-03', [{ exerciseId: pull, setIndex: 0, reps: 3 }, { exerciseId: curl, setIndex: 0, reps: 10, weight: 8 }]);
  // just finished (00:30 in Paris): a session cannot end after the server's clock
  await send('2026-12-08', [{ exerciseId: pull, setIndex: 0, reps: 4 }, { exerciseId: pull, setIndex: 1, reps: 3 }, { exerciseId: curl, setIndex: 0, reps: 10, weight: 9 }], Date.parse('2026-12-07T22:50:00Z'));
  const changes = () => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
  const written = changes();

  // without a date: today in Paris (Tuesday 8), so the week of 7 to 13
  const bilan = (await call('get_weekly_summary')).data;
  assert.equal(bilan.date, '2026-12-08');
  assert.deepEqual([bilan.week.start, bilan.week.sessionsDone, bilan.previous.sessionsDone], ['2026-12-07', 1, 1]);
  assert.equal(bilan.week.totals.volumeKg, 90);
  assert.deepEqual(bilan.exercises.map((e: { name: string; tendance: string }) => [e.name, e.tendance]), [['Tractions', 'progression'], ['Curl haltères debout', 'progression']]);
  assert.equal(bilan.records.length, 2);
  // same result as the app's route
  assert.deepEqual(bilan, (await json('/api/stats/weekly?date=2026-12-08')).body);
  assert.equal((await call('get_weekly_summary', { date: '2026-12-01' })).data.week.sessionsDone, 1);
  const bad = await call('get_weekly_summary', { date: 'hier' });
  assert.equal(bad.isError, true);

  const recent = (await call('get_recent_sessions', { limit: 1 })).data;
  assert.equal(recent.length, 1);
  assert.deepEqual([recent[0].workoutName, recent[0].date, recent[0].durationSeconds, recent[0].sets.length], ['Séance A', '2026-12-08', 2400, 3]);
  assert.deepEqual(recent[0].sets[2], { exerciseId: curl, exerciseName: 'Curl haltères debout', setIndex: 0, reps: 10, seconds: null, weightKg: 9, springs: null, discipline: 'strength' });
  assert.equal((await call('get_recent_sessions')).data.length, 2);

  const prog = (await call('get_program')).data;
  assert.deepEqual(prog.schedule.map((d: { day: string; workoutName: string | null }) => `${d.day}:${d.workoutName}`), [
    'lundi:Séance A', 'mardi:Séance B', 'mercredi:Séance C', 'jeudi:Séance A', 'vendredi:Séance B', 'samedi:Séance C', 'dimanche:null',
  ]);
  assert.equal(prog.workouts.length, 3);
  assert.deepEqual(prog.workouts[0].items[0], {
    exerciseId: pull, exerciseName: 'Tractions', mode: 'reps', sets: 3, targetMin: 3, targetMax: 5, weightKg: null, springs: null,
    restSeconds: 90, restIsGeneral: true, note: '', implement: 'none', supersetWithNext: false,
  });
  // the curl is a dumbbell exercise of the catalogue: a pair, unless the workout says otherwise
  assert.equal(prog.workouts[0].items[4].implement, 'dumbbells');
  // only what the member uses: the exercises of the workouts and of the history (here the curl is in both)
  const used = new Set<number>(prog.workouts.flatMap((w: { items: { exerciseId: number }[] }) => w.items.map((i) => i.exerciseId)));
  assert.ok(used.has(pull) && used.has(curl));
  assert.deepEqual(prog.exercises.map((e: { id: number }) => e.id).sort((x: number, y: number) => x - y), [...used].sort((x, y) => x - y));
  assert.ok(prog.exercises.length < CATALOG.length);
  assert.equal(prog.restSeconds, 90);

  const byName = (await call('get_exercise_history', { exerciseName: 'curl haltères' })).data;
  assert.equal(byName.exercise.id, curl);
  assert.deepEqual(byName.sessions.map((s: { date: string; sets: unknown[] }) => [s.date, s.sets]), [
    ['2026-12-08', [{ setIndex: 0, reps: 10, seconds: null, weightKg: 9, springs: null }]],
    ['2026-12-03', [{ setIndex: 0, reps: 10, seconds: null, weightKg: 8, springs: null }]],
  ]);
  const byId = (await call('get_exercise_history', { exerciseId: pull, limit: 1 })).data;
  assert.deepEqual([byId.exercise.name, byId.sessions.length, byId.sessions[0].sets.length], ['Tractions', 1, 2]);
  // "tractions": the exact name wins over "Tractions négatives"
  assert.equal((await call('get_exercise_history', { exerciseName: 'tractions' })).data.exercise.id, pull);
  const ambiguous = await call('get_exercise_history', { exerciseName: 'curl' });
  assert.equal(ambiguous.isError, true);
  assert.match(ambiguous.text, /Plusieurs exercices/);
  const unknown = await call('get_exercise_history', { exerciseName: 'zumba' });
  assert.equal(unknown.isError, true);
  assert.match(unknown.text, /Aucun exercice/);
  assert.ok(unknown.text.length < 300, 'the catalogue is not dumped');
  // a partial name that matches many: at most 10 listed
  const many = await call('get_exercise_history', { exerciseName: 'e' });
  assert.equal(many.isError, true);
  assert.ok((many.text.match(/\(id \d+\)/g) ?? []).length <= 10);
  // an exact name outside the member's workouts is still found across the whole catalogue
  const outside = CATALOG[CATALOG.length - 1];
  assert.ok(!prog.exercises.some((e: { name: string }) => e.name === outside.name));
  assert.equal((await call('get_exercise_history', { exerciseName: outside.name })).data.exercise.name, outside.name);
  assert.equal((await call('get_exercise_history', {})).isError, true);

  assert.equal(changes(), written, 'aucune écriture en base depuis le MCP');
  cleanup();
});

test('the current date is the one in Paris, not the UTC one of the server', () => {
  assert.equal(parisDate(Date.parse('2026-12-07T22:59:00Z')), '2026-12-07');
  assert.equal(parisDate(Date.parse('2026-12-07T23:00:00Z')), '2026-12-08');
  assert.equal(parisDate(Date.parse('2026-07-01T21:59:00Z')), '2026-07-01'); // summer time: UTC+2
  assert.equal(parisDate(Date.parse('2026-07-01T22:00:00Z')), '2026-07-02');
});

test('MCP reads only the member it is built for', async () => {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 's2', 'Deux', 0, 0)").run();
  db.prepare("INSERT INTO sessions (user_id, workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (1, NULL, 'Mine', '2026-12-07', 0, 1000, 10)").run();
  db.prepare("INSERT INTO sessions (user_id, workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (2, NULL, 'Theirs', '2026-12-07', 0, 1000, 10)").run();
  db.prepare("INSERT INTO workouts (user_id, name, subtitle, warmup, position, created_at) VALUES (2, 'Seance deux', '', '', 0, 0)").run();
  const call = async (userId: number, name: string) => {
    const server = createMcpServer(db, userId);
    const client = new Client({ name: 'test', version: '1' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const res = (await client.callTool({ name, arguments: {} })) as { content: { text: string }[] };
    await client.close();
    return JSON.parse(res.content[0].text);
  };
  assert.deepEqual((await call(2, 'get_recent_sessions')).map((s: { workoutName: string }) => s.workoutName), ['Theirs']);
  assert.deepEqual((await call(1, 'get_recent_sessions')).map((s: { workoutName: string }) => s.workoutName), ['Mine']);
  const program = await call(2, 'get_program');
  assert.deepEqual(program.workouts.map((w: { name: string }) => w.name), ['Seance deux']);
  assert.ok(!(await call(1, 'get_program')).workouts.some((w: { name: string }) => w.name === 'Seance deux'));
});

test('a member\'s token reads that member\'s programme only', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, post, cleanup } = setup();
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'b', 'Bob', 0, 0)").run();
  db.prepare("INSERT INTO workouts (name, created_at, user_id) VALUES ('Bob only', 0, 2)").run();
  const { token } = createMcpToken(db, 2, 'Bob', 0);
  const names = async (bearer: string) => {
    const res = await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_program', arguments: {} } }, bearer);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { result: { content: { text: string }[] } };
    return (JSON.parse(body.result.content[0].text).workouts as { name: string }[]).map((w) => w.name);
  };
  assert.deepEqual(await names(token), ['Bob only']);
  assert.deepEqual(await names(TOKEN), ['Séance A', 'Séance B', 'Séance C']);
  delete process.env.MCP_TOKEN;
  assert.deepEqual(await names(token), ['Bob only'], 'a personal token works without the variable');
  cleanup();
});

test('a deleted token is refused with 401', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, post, cleanup } = setup();
  const { id, token } = createMcpToken(db, 1, 'x', 0);
  assert.equal((await post(initialize, token)).status, 200);
  deleteMcpToken(db, 1, id);
  assert.equal((await post(initialize, token)).status, 401);
  cleanup();
});

test('no variable and no token: 503; a wrong bearer once a token exists: 401', async () => {
  delete process.env.MCP_TOKEN;
  const { db, post, cleanup } = setup();
  assert.equal((await post(initialize)).status, 503);
  createMcpToken(db, 1, 'x', 0);
  assert.equal((await post(initialize, 'nope')).status, 401);
  cleanup();
});

test('get_program reports the rest, the note and the implement set on an exercise of a workout', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { call, json, cleanup } = setup();
  const a = (await json('/api/bootstrap?date=2026-12-08')).body.workouts[0];
  const items = a.items.map((it: Record<string, unknown>, i: number) => (i === 4 ? { ...it, restSeconds: 150, note: 'coudes serrés', implement: 'ez-bar' } : it));
  const saved = await json(`/api/workouts/${a.id}`, { method: 'PUT', body: JSON.stringify({ items }) });
  assert.equal(saved.status, 200);
  const prog = (await call('get_program')).data;
  const item = prog.workouts[0].items[4];
  assert.deepEqual([item.restSeconds, item.restIsGeneral, item.note, item.implement], [150, false, 'coudes serrés', 'ez-bar']);
  assert.deepEqual([prog.workouts[0].items[0].restSeconds, prog.workouts[0].items[0].restIsGeneral], [90, true]);
  cleanup();
});

test('get_body_weight: the latest values, newest first, of the member of the token only', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, call, json, cleanup } = setup();
  assert.deepEqual((await call('get_body_weight')).data, { entries: [] });
  for (const [date, kg] of [['2026-11-20', 73.2], ['2026-12-01', 72.6], ['2026-12-07', 72.1]] as const) {
    assert.equal((await json(`/api/body-weights/${date}`, { method: 'PUT', body: JSON.stringify({ kg }) })).status, 200);
  }
  // another member's value is never read
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'demo-b', 'Bob', 0, 0)").run();
  db.prepare("INSERT INTO body_weights (user_id, local_date, kg, source, created_at) VALUES (2, '2026-12-08', 91.4, 'manual', 0)").run();
  const changes = () => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
  const written = changes();
  assert.deepEqual((await call('get_body_weight')).data, {
    entries: [
      { date: '2026-12-07', weightKg: 72.1, source: 'manual' },
      { date: '2026-12-01', weightKg: 72.6, source: 'manual' },
      { date: '2026-11-20', weightKg: 73.2, source: 'manual' },
    ],
  });
  assert.deepEqual((await call('get_body_weight', { limit: 1 })).data.entries.map((e: { date: string }) => e.date), ['2026-12-07']);
  assert.equal(changes(), written, 'read-only');
  cleanup();
});

const scaleMeasure = (date: string, i: number): BodyMeasure => ({
  sourceId: `m-${date}`, measuredAt: Date.parse(`${date}T07:00:00Z`), date,
  weightKg: 70 + i * 0.1, fatPct: 20 - i * 0.05, muscleKg: 30 + i * 0.1, skeletalMuscleKg: null, waterPct: 55, boneKg: null, visceral: 5, bmrKcal: null, bodyAge: null,
  laMuscleKg: 1.5, raMuscleKg: 1.7, trunkMuscleKg: 25 + i * 0.1, llMuscleKg: 8, rlMuscleKg: 8.2,
  laFatKg: null, raFatKg: null, trunkFatKg: null, llFatKg: null, rlFatKg: null,
});
function saveScale(db: any, userId: number, from: string, n: number) {
  for (let i = 0; i < n; i++) recordBodyWeight(db, userId, addDays(from, i), 70 + i * 0.1, 'renpho');
  return saveMeasures(db, userId, 'renpho', Array.from({ length: n }, (_, i) => ({ measure: scaleMeasure(addDays(from, i), i), raw: { birthday: '1990-01-01', height: 180, gender: 1, mac: 'aa:bb' } })));
}

test('get_body_composition: the trends of the token member only, no raw field, read-only', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, call, cleanup } = setup();
  assert.deepEqual((await call('get_body_composition')).data, { lastMeasureDate: null, metrics: [], zones: [] });
  saveScale(db, 1, '2026-11-01', 37);
  // another member's measures are never read
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'demo-b', 'Bob', 0, 0)").run();
  saveScale(db, 2, '2026-11-01', 37);
  db.prepare("UPDATE body_measures SET muscle_kg = 99 WHERE user_id = 2").run();
  const changes = () => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
  const written = changes();
  const r = (await call('get_body_composition')).data;
  assert.equal(r.lastMeasureDate, '2026-12-07');
  assert.deepEqual(r.metrics.map((m: any) => [m.metric, m.unit]), [['weight', 'kg'], ['fat', '%'], ['muscle', 'kg']]);
  const muscle = r.metrics[2];
  assert.ok(muscle.latest > 33 && muscle.latest < 34, String(muscle.latest));
  assert.ok(muscle.change > 2 && muscle.change < 3.5, String(muscle.change));
  assert.deepEqual(r.zones.map((z: any) => z.zone), ['arms', 'trunk', 'legs']);
  assert.deepEqual([r.zones[0].left, r.zones[0].right, r.zones[0].latestKg], [1.5, 1.7, 3.2]);
  assert.deepEqual(r.zones[1].left, null);
  const text = (await call('get_body_composition')).text;
  assert.equal(/raw|birthday|height|gender|mac|1990|aa:bb|99/.test(text), false, 'nothing personal, nothing of another member');
  // a short window: not enough hindsight, no change
  const short = (await call('get_body_composition', { days: 10 })).data;
  assert.equal(short.metrics[2].change, null);
  assert.equal(changes(), written, 'read-only');
  cleanup();
});

test('get_body_composition: lastMeasureDate is the local day of the newest measurement, not a Paris day', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, call, cleanup } = setup();
  saveScale(db, 1, '2026-11-01', 37);
  // weighed in the evening abroad: still 7 December where it was taken, already 8 December in Paris
  saveMeasures(db, 1, 'renpho', [{ measure: { ...scaleMeasure('2026-12-07', 37), sourceId: 'm-abroad', measuredAt: Date.parse('2026-12-08T03:00:00Z') }, raw: {} }]);
  assert.equal((await call('get_body_composition')).data.lastMeasureDate, '2026-12-07');
  cleanup();
});

test('get_body_composition: days out of range is refused', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { rpc, cleanup } = setup();
  for (const days of [0, 366, 1.5]) {
    const { result, error } = await rpc('tools/call', { name: 'get_body_composition', arguments: { days } });
    assert.ok(error !== undefined || result?.isError === true, String(days));
  }
  cleanup();
});

test('sets and programme items show springs', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, call, json, cleanup } = setup();
  await json('/api/bootstrap?date=2026-12-08');
  const footwork = (db.prepare("SELECT id, name FROM exercises WHERE slug = 'reformer-footwork-heels'").get() as { id: number; name: string });
  const bike = (db.prepare("SELECT id, name FROM exercises WHERE slug = 'exercise-bike'").get() as { id: number; name: string });
  const w = (await json('/api/workouts', { method: 'POST', body: JSON.stringify({ name: 'Reformer', items: [
    { exerciseId: footwork.id, sets: 1, targetMin: 6, targetMax: 10, weight: null, springs: 3, restSeconds: 0 },
    { exerciseId: bike.id, sets: 1, targetMin: 1200, targetMax: 1200, weight: null },
  ] }) })).body;
  const startedAt = Date.parse('2026-12-07T18:00:00Z');
  await json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: w.id, date: '2026-12-07', startedAt, finishedAt: startedAt + 1_800_000, sets: [
    { exerciseId: footwork.id, setIndex: 0, reps: 8, springs: 2 },
    { exerciseId: bike.id, setIndex: 0, seconds: 1200 },
  ] }) });

  const recent = (await call('get_recent_sessions', { limit: 1 })).data;
  assert.deepEqual(recent[0].sets, [
    { exerciseId: footwork.id, exerciseName: footwork.name, setIndex: 0, reps: 8, seconds: null, weightKg: null, springs: 2, discipline: 'pilates' },
    { exerciseId: bike.id, exerciseName: bike.name, setIndex: 0, reps: null, seconds: 1200, weightKg: null, springs: null, discipline: 'cardio' },
  ]);

  const prog = (await call('get_program')).data;
  const items = prog.workouts.find((x: { name: string }) => x.name === 'Reformer').items;
  assert.deepEqual(items.map((i: { springs: number | null; weightKg: number | null }) => [i.springs, i.weightKg]), [[3, null], [null, null]]);
  const ex = (id: number) => prog.exercises.find((e: { id: number }) => e.id === id);
  assert.deepEqual([ex(footwork.id).discipline, ex(footwork.id).load], ['pilates', 'springs']);
  assert.deepEqual([ex(bike.id).discipline, ex(bike.id).load], ['cardio', 'none']);
  const pull = prog.exercises.find((e: { name: string }) => e.name === 'Tractions');
  assert.deepEqual([pull.discipline, pull.load], ['strength', 'none']);

  const hist = (await call('get_exercise_history', { exerciseId: footwork.id })).data;
  assert.deepEqual([hist.exercise.discipline, hist.exercise.load], ['pilates', 'springs']);
  assert.deepEqual(hist.sessions[0].sets, [{ setIndex: 0, reps: 8, seconds: null, weightKg: null, springs: 2 }]);

  cleanup();
});

test('a partial name shared with Pilates entries finds the exercise the member trains', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { db, call, json, cleanup } = setup();
  await json('/api/bootstrap?date=2026-12-08');
  const idOf = (slug: string) => (db.prepare('SELECT id FROM exercises WHERE slug = ?').get(slug) as { id: number }).id;
  const legCurl = CATALOG.find((e) => e.name === 'Leg curl allongé')!;
  const pushup = CATALOG.find((e) => e.name === 'Pompes pieds surélevés')!;
  // nobody trains them yet: "pieds" names a strength exercise and two Pilates ones
  const before = await call('get_exercise_history', { exerciseName: 'pieds' });
  assert.equal(before.isError, true);
  assert.match(before.text, /Plusieurs exercices/);
  // a strength member: one in a workout, the other in the history only
  const w = (await json('/api/workouts', { method: 'POST', body: JSON.stringify({ name: 'Jambes', items: [{ exerciseId: idOf(pushup.slug), sets: 3, targetMin: 8, targetMax: 12, weight: null }] }) })).body;
  const startedAt = Date.parse('2026-12-07T18:00:00Z');
  await json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: w.id, date: '2026-12-07', startedAt, finishedAt: startedAt + 1_800_000, sets: [{ exerciseId: idOf(legCurl.slug), setIndex: 0, reps: 10, weight: 30 }] }) });
  assert.equal((await call('get_exercise_history', { exerciseName: 'pieds' })).data.exercise.name, pushup.name);
  const curl = (await call('get_exercise_history', { exerciseName: 'allongé' })).data;
  assert.deepEqual([curl.exercise.name, curl.sessions.length], [legCurl.name, 1]);
  cleanup();
});

test('the descriptions say a load is kilograms or a number of springs', async () => {
  process.env.MCP_TOKEN = TOKEN;
  const { rpc, cleanup } = setup();
  const { result } = await rpc('tools/list');
  const of = (name: string) => result.tools.find((t: { name: string }) => t.name === name).description as string;
  for (const name of ['get_recent_sessions', 'get_program', 'get_exercise_history']) assert.match(of(name), /charge en kg ou nombre de ressorts/);
  cleanup();
});
