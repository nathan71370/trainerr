import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOG } from '../catalog/index.ts';
import type { EquipmentProfile } from '../equipment.ts';
import { openDb } from '../db.ts';
import { setupMembers, setup, testAi, post, put, TEST_NOW } from '../testHelpers.ts';
import { AiFailure } from './ask.ts';
import { cleanProgramme, parseForm, programmeTask } from './programme.ts';

const KEY = 'sk-ant-api03-FAKE-0123456789-abcd';
const BARE = CATALOG.filter((e) => e.equipment.every((t) => t === 'bodyweight'));
const REPS = BARE.find((e) => e.mode === 'reps')!;
const REPS2 = BARE.filter((e) => e.mode === 'reps')[1];
const TIMED = CATALOG.find((e) => e.mode === 'time' && e.equipment.every((t) => t === 'bodyweight'))!;
const BARBELL = CATALOG.find((e) => e.equipment.includes('barbell'))!;
const HOME: EquipmentProfile = { mode: 'home', items: [] };
const GYM: EquipmentProfile = { mode: 'gym' };

const draft = () => ({
  explanation: 'Un plan simple.',
  workouts: [
    { name: 'Haut du corps', subtitle: 'Pousser', warmup: 'Dix minutes de mobilité.', items: [{ slug: REPS.slug, sets: 3, min: 8, max: 12 }, { slug: TIMED.slug, sets: 3, min: 30, max: 60 }] },
    { name: 'Bas du corps', subtitle: '', warmup: '', items: [{ slug: REPS2.slug, sets: 4, min: 10, max: 15 }] },
  ],
  schedule: [0, null, 1, null, 0, null, null],
});
const form = (over: Record<string, unknown> = {}) => ({ goal: 'muscle', level: 'beginner', sessionsPerWeek: 3, minutes: 45, equipment: HOME, notes: '', ...over });

// ---- cleanProgramme ----
const bad = (mutate: (d: any) => void, profile: EquipmentProfile = HOME, perWeek = 3) => {
  const d: any = draft();
  mutate(d);
  assert.throws(() => cleanProgramme(d, profile, perWeek), (e: unknown) => e instanceof AiFailure && e.code === 'invalid_answer');
};

test('cleanProgramme accepts a valid answer and returns the cleaned draft', () => {
  const d: any = draft();
  d.extra = 'x';
  d.workouts[0].name = '  Haut du corps  ';
  d.workouts[0].items[0].weight = 50;
  const c = cleanProgramme(d, HOME, 3);
  assert.deepEqual(c, { ...draft(), workouts: c.workouts });
  assert.equal(c.workouts[0].name, 'Haut du corps');
  assert.equal('weight' in c.workouts[0].items[0], false);
  assert.equal('extra' in c, false);
});

test('cleanProgramme strips control characters from every text, lengths checked after cleaning', () => {
  const d: any = draft();
  d.explanation = 'Un\u0000 plan\u202e\n simple\u200f\u2066.';
  d.workouts[0].name = '\u0007Haut\tdu corps\u0085';
  d.workouts[0].subtitle = 'Pous\u2028ser';
  d.workouts[0].warmup = 'Dix\r\nminutes';
  const c = cleanProgramme(d, HOME, 3);
  assert.equal(c.explanation, 'Un plan simple.'); // bidirectional overrides and isolates are removed, not spaced
  assert.equal(c.workouts[0].name, 'Haut du corps');
  assert.equal(c.workouts[0].subtitle, 'Pous ser');
  assert.equal(c.workouts[0].warmup, 'Dix minutes');
  bad((dd) => { dd.workouts[0].name = '\u0000\u0001 \t'; }); // nothing left after cleaning
  const long: any = draft();
  long.workouts[0].name = 'x'.repeat(60) + '\u0000';
  assert.equal(cleanProgramme(long, HOME, 3).workouts[0].name.length, 60);
  long.workouts[0].name = 'x'.repeat(61);
  assert.throws(() => cleanProgramme(long, HOME, 3), AiFailure);
});

test('cleanProgramme: shape and sizes', () => {
  assert.throws(() => cleanProgramme(null, HOME, 3), AiFailure);
  assert.throws(() => cleanProgramme('x', HOME, 3), AiFailure);
  bad((d) => { d.workouts = []; d.schedule = [null, null, null, null, null, null, null]; }, HOME, 0);
  bad((d) => { d.workouts = 'x'; });
  bad((d) => { d.workouts[0].name = ''; });
  bad((d) => { d.workouts[0].name = 'x'.repeat(61); });
  bad((d) => { d.workouts[0].name = 3; });
  bad((d) => { d.workouts[0].subtitle = 'x'.repeat(81); });
  bad((d) => { d.workouts[0].warmup = 'x'.repeat(1001); });
  bad((d) => { d.explanation = ''; });
  bad((d) => { d.explanation = 'x'.repeat(1501); });
  bad((d) => { d.workouts[0].items = []; });
  bad((d) => { d.workouts[0].items = Array.from({ length: 16 }, (_, i) => ({ slug: BARE.filter((e) => e.mode === 'reps')[i].slug, sets: 3, min: 5, max: 8 })); });
  const ok = (d: any) => cleanProgramme(d, HOME, 3);
  const d15: any = draft();
  d15.workouts[0].items = Array.from({ length: 15 }, (_, i) => ({ slug: BARE.filter((e) => e.mode === 'reps')[i].slug, sets: 3, min: 5, max: 8 }));
  assert.equal(ok(d15).workouts[0].items.length, 15);
  const d60: any = draft();
  d60.workouts[0].name = 'x'.repeat(60);
  d60.workouts[0].subtitle = 'x'.repeat(80);
  d60.explanation = 'x'.repeat(1500);
  d60.workouts[0].warmup = 'x'.repeat(1000);
  ok(d60);
});

test('cleanProgramme: 8 workouts or more are refused, 7 are fine', () => {
  const many = (n: number) => {
    const d: any = draft();
    d.workouts = Array.from({ length: n }, (_, i) => ({ name: `S${i}`, subtitle: '', warmup: '', items: [{ slug: REPS.slug, sets: 3, min: 5, max: 8 }] }));
    d.schedule = Array.from({ length: 7 }, (_, i) => (i < n && i < 7 ? i : null));
    return d;
  };
  assert.equal(cleanProgramme(many(7), HOME, 7).workouts.length, 7);
  assert.throws(() => cleanProgramme(many(12), HOME, 7), AiFailure);
});

test('cleanProgramme: slugs', () => {
  bad((d) => { d.workouts[0].items[0].slug = 'does-not-exist'; });
  bad((d) => { d.workouts[0].items[0].slug = 5; });
  bad((d) => { d.workouts[0].items[1].slug = REPS.slug; }); // twice in a workout
  bad((d) => { d.workouts[0].items[0].slug = BARBELL.slug; }); // equipment the profile cannot do
  const d: any = draft();
  d.workouts[0].items[0].slug = BARBELL.slug;
  assert.equal(cleanProgramme(d, GYM, 3).workouts[0].items[0].slug, BARBELL.slug);
  // the same slug in two different workouts is fine
  const e: any = draft();
  e.workouts[1].items[0].slug = REPS.slug;
  cleanProgramme(e, HOME, 3);
});

test('cleanProgramme: sets and targets', () => {
  for (const sets of [0, 21, 50, 2.5, '3']) bad((d) => { d.workouts[0].items[0].sets = sets; });
  for (const [min, max] of [[0, 5], [-1, 5], [10, 5], [1, 101], [101, 101], [1.5, 5], ['5', 8]]) bad((d) => { d.workouts[0].items[0].min = min; d.workouts[0].items[0].max = max; });
  bad((d) => { d.workouts[0].items[1].max = 3601; }); // seconds, mode time
  const d: any = draft();
  d.workouts[0].items[0].sets = 20;
  d.workouts[0].items[0].min = 1;
  d.workouts[0].items[0].max = 100;
  d.workouts[0].items[1].min = 3600;
  d.workouts[0].items[1].max = 3600;
  cleanProgramme(d, HOME, 3);
});

test('cleanProgramme: schedule', () => {
  bad((d) => { d.schedule = [0, null, 1, null, 0, null]; });
  bad((d) => { d.schedule = [0, null, 1, null, 0, null, null, null]; });
  bad((d) => { d.schedule = [0, null, 2, null, 0, null, null]; }); // a workout that is not in the answer
  bad((d) => { d.schedule = [0, null, -1, null, 0, null, null]; });
  bad((d) => { d.schedule = [0, null, 1.5, null, 0, null, null]; });
  bad((d) => { d.schedule = [0, null, '1', null, 0, null, null]; });
  bad((d) => { d.schedule = [0, null, 1, null, null, null, null]; }); // 2 days, 3 asked
  bad((d) => { d.schedule = [0, 1, 1, null, 0, null, null]; }); // 4 days
  bad((d) => { d.schedule = [0, null, 0, null, 0, null, null]; }); // the second workout never appears
});

// ---- form ----
test('parseForm: every rule gives a French message', () => {
  assert.ok('goal' in (parseForm(form()) as object));
  const err = (over: Record<string, unknown>) => { const r = parseForm(form(over)); assert.equal(typeof r, 'string', JSON.stringify(over)); return r as string; };
  err({ goal: 'x' }); err({ level: 'pro' }); err({ sessionsPerWeek: 1 }); err({ sessionsPerWeek: 7 }); err({ sessionsPerWeek: 3.5 });
  err({ minutes: 19 }); err({ minutes: 121 }); err({ minutes: '45' }); err({ equipment: { mode: 'park' } }); err({ notes: 'x'.repeat(501) }); err({ notes: 3 });
  err({ remark: 'x'.repeat(301) }); err({ previous: { bad: true } });
  assert.equal(typeof parseForm(null), 'string');
  assert.equal(typeof parseForm(form({ notes: undefined })), 'object', 'notes are optional');
  assert.equal(typeof parseForm(form({ sessionsPerWeek: 2, minutes: 20 })), 'object');
  assert.equal(typeof parseForm(form({ sessionsPerWeek: 6, minutes: 120, notes: 'x'.repeat(500), remark: 'x'.repeat(300) })), 'object');
});

// ---- routes ----
async function members(answer: unknown | ((task: { system: string; user: string }) => unknown) = draft()) {
  const prompts: { system: string; user: string }[] = [];
  const t = setupMembers({
    ai: testAi({ anthropic: async ({ task }) => { prompts.push(task); return typeof answer === 'function' ? (answer as any)(task) : answer; } }),
  });
  const ada = t.as('ada', { name: 'Ada Lovelace-Unique' });
  const bob = t.as('bob', { name: 'Bob Babbage-Unique' });
  await ada('/api/bootstrap');
  await bob('/api/bootstrap');
  for (const who of [ada, bob]) assert.equal((await who('/api/ai/settings', put({ provider: 'anthropic', key: KEY }))).status, 200);
  return { ...t, ada, bob, prompts };
}
const count = (db: any, sql: string, ...a: any[]) => (db.prepare(sql).get(...a) as { n: number }).n;
const myId = (db: any, name: string) => (db.prepare('SELECT id FROM users WHERE name = ?').get(name) as { id: number }).id;

test('generate: returns the draft and what the preview needs, writes nothing', async () => {
  const { ada, db, cleanup, prompts } = await members();
  const before = [count(db, 'SELECT COUNT(*) AS n FROM workouts'), count(db, 'SELECT COUNT(*) AS n FROM workout_items'), count(db, 'SELECT COUNT(*) AS n FROM schedule')];
  const r = await ada('/api/ai/programme?date=2026-11-06', post(form()));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.draft, draft());
  assert.deepEqual(r.body.exercises.map((e: any) => e.slug).sort(), [REPS.slug, REPS2.slug, TIMED.slug].sort());
  const e = r.body.exercises.find((x: any) => x.slug === TIMED.slug);
  assert.deepEqual(e, { slug: TIMED.slug, name: TIMED.name, mode: 'time', anim: TIMED.anim, load: 'none' });
  assert.deepEqual([count(db, 'SELECT COUNT(*) AS n FROM workouts'), count(db, 'SELECT COUNT(*) AS n FROM workout_items'), count(db, 'SELECT COUNT(*) AS n FROM schedule')], before);
  assert.equal(prompts.length, 1);
  cleanup();
});

test('the prompt: only the allowed catalogue, French text, no weights, nothing of the other member', async () => {
  const { ada, bob, db, cleanup, prompts } = await members();
  const [a, b] = [myId(db, 'Ada Lovelace-Unique'), myId(db, 'Bob Babbage-Unique')];
  // member B: a workout, a personal exercise and a session with a recognisable weight
  const ex = Number(db.prepare("INSERT INTO exercises (name, mode, created_at, user_id) VALUES ('Bob-Mouvement-Secret', 'reps', 0, ?)").run(b).lastInsertRowid);
  const w = Number(db.prepare("INSERT INTO workouts (name, created_at, user_id) VALUES ('Bob-Séance-Secrète', 0, ?)").run(b).lastInsertRowid);
  db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, weight) VALUES (?, ?, 0, 3, 87.5)').run(w, ex);
  const s = Number(db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (?, 'Bob-Séance-Secrète', '2026-11-05', 1, 2, 50, ?)").run(w, b).lastInsertRowid);
  db.prepare("INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, weight) VALUES (?, ?, 'Bob-Mouvement-Secret', 0, 5, 87.5)").run(s, ex);
  // member A: own history
  const pushUp = (db.prepare("SELECT id FROM exercises WHERE slug = 'push-up'").get() as { id: number }).id;
  const sa = Number(db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (NULL, 'Ada-Séance', '2026-11-04', 1, 2, 50, ?)").run(a).lastInsertRowid);
  db.prepare("INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, weight) VALUES (?, ?, 'Pompes', 0, 12, NULL)").run(sa, pushUp);
  const r = await ada('/api/ai/programme?date=2026-11-06', post(form({ notes: 'Épaule fragile.' })));
  assert.equal(r.status, 200);
  const text = `${prompts[0].system}\n${prompts[0].user}`;
  for (const secret of ['Bob', 'Babbage', 'Secret', 'Secrète', '87.5', 'Ada', 'Lovelace']) assert.equal(text.includes(secret), false, secret);
  assert.ok(text.includes('Épaule fragile.'), 'the notes of the member are sent');
  assert.ok(text.includes(`${REPS.slug} | ${REPS.name} | ${REPS.group} | ${REPS.muscles} | ${REPS.mode}`));
  assert.equal(text.includes(BARBELL.slug + ' |'), false, 'no barbell exercise for a home profile with nothing');
  assert.match(prompts[0].system, /French/);
  assert.match(prompts[0].system, /tu/);
  assert.match(prompts[0].system, /no weight/i);
  assert.ok(text.includes('push-up'), 'her history is sent');
  // the other member sees only his own
  prompts.length = 0;
  await bob('/api/ai/programme?date=2026-11-06', post(form({ equipment: GYM })));
  const bobText = `${prompts[0].system}\n${prompts[0].user}`;
  assert.ok(bobText.includes('Bob-Mouvement-Secret'));
  assert.equal(bobText.includes('Ada-Séance'), false);
  assert.ok(bobText.includes(`${BARBELL.slug} |`), 'gym: the whole catalogue');
  cleanup();
});

test('a member with no history and no programme can still generate; regenerate sends the previous draft and the remark', async () => {
  const { ada, cleanup, prompts } = await members();
  assert.equal((await ada('/api/ai/programme', post(form()))).status, 200);
  assert.ok(!/previous/i.test(prompts[0].user));
  const r = await ada('/api/ai/programme', post(form({ previous: draft(), remark: 'Moins de pompes' })));
  assert.equal(r.status, 200);
  assert.ok(prompts[1].user.includes('Moins de pompes'));
  assert.ok(prompts[1].user.includes('Haut du corps'));
  cleanup();
});

test('an answer with an unknown slug, a barbell at home, 50 sets or 12 workouts: 502 invalid_answer and nothing saved', async () => {
  const mutations: ((d: any) => void)[] = [
    (d) => { d.workouts[0].items[0].slug = 'nope'; },
    (d) => { d.workouts[0].items[0].slug = BARBELL.slug; },
    (d) => { d.workouts[0].items[0].sets = 50; },
    (d) => { d.schedule[2] = 5; },
  ];
  for (const m of mutations) {
    const d: any = draft();
    m(d);
    const { ada, db, cleanup } = await members(d);
    const before = count(db, 'SELECT COUNT(*) AS n FROM workouts');
    const r = await ada('/api/ai/programme', post(form()));
    assert.equal(r.status, 502);
    assert.equal(r.body.error, 'invalid_answer');
    assert.equal(typeof r.body.message, 'string');
    assert.equal(count(db, 'SELECT COUNT(*) AS n FROM workouts'), before);
    cleanup();
  }
});

test('form errors answer 400 before any request and do not use up the limit', async () => {
  const { ada, cleanup, prompts } = await members();
  for (let i = 0; i < 40; i++) {
    const r = await ada('/api/ai/programme', post(form({ sessionsPerWeek: 9 })));
    assert.equal(r.status, 400);
    assert.match(r.body.error, /séances/);
  }
  assert.equal((await ada('/api/ai/programme?date=nope', post(form()))).status, 400);
  assert.equal(prompts.length, 0);
  assert.equal((await ada('/api/ai/programme', post(form()))).status, 200, 'still 30 requests available');
  cleanup();
});

test('no key: 409 no_key; without SECRET_KEY the routes are 404', async () => {
  const { as, cleanup } = setupMembers({ ai: testAi({ anthropic: async () => draft() }) });
  const eve = as('eve');
  const r = await eve('/api/ai/programme', post(form()));
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'no_key');
  cleanup();
  const off = setup({ ai: null });
  assert.equal((await off.json('/api/ai/programme', post(form()))).status, 404);
  assert.equal((await off.json('/api/ai/programme/apply', post({}))).status, 404);
  off.cleanup();
});

// ---- apply ----
const apply = (who: any, body: unknown) => who('/api/ai/programme/apply', post(body));
const program = async (who: any) => (await who('/api/bootstrap?date=2026-11-06')).body;

test('apply add: workouts appended after the existing ones, only empty days filled, weights null', async () => {
  const { ada, cleanup, db } = await members();
  const first = await ada('/api/workouts', post({ name: 'Ma séance' }));
  const mine = first.body.id;
  await ada('/api/schedule', put({ days: [null, mine, null, null, null, null, null] }));
  const before = await program(ada);
  const r = await apply(ada, { draft: draft(), mode: 'add', equipment: HOME });
  assert.equal(r.status, 201);
  assert.equal(r.body.workouts.length, 2);
  const after = await program(ada);
  assert.equal(after.workouts.length, before.workouts.length + 2);
  assert.deepEqual(after.workouts.slice(0, before.workouts.length).map((w: any) => w.id), before.workouts.map((w: any) => w.id));
  assert.deepEqual(after.workouts.slice(-2).map((w: any) => w.id), r.body.workouts);
  const [w1, w2] = after.workouts.slice(-2);
  assert.equal(w1.name, 'Haut du corps');
  assert.equal(w1.subtitle, 'Pousser');
  assert.equal(w1.warmup, 'Dix minutes de mobilité.');
  assert.deepEqual(w1.items.map((i: any) => [i.sets, i.targetMin, i.targetMax, i.weight]), [[3, 8, 12, null], [3, 30, 60, null]]);
  assert.equal(w2.items[0].weight, null);
  // schedule: Monday(0) = w1, Wednesday(2) = w2, Friday(4) = w1; Tuesday (1) was taken and stays
  const s = after.schedule;
  assert.equal(s[1], mine);
  assert.deepEqual([s[0], s[2], s[3], s[4]], [w1.id, w2.id, null, w1.id].map((v) => v));
  void db;
  cleanup();
});

test('apply add leaves a taken day alone even when the draft wants it', async () => {
  const { ada, cleanup } = await members();
  const mine = (await ada('/api/workouts', post({ name: 'Ma séance' }))).body.id;
  await ada('/api/schedule', put({ days: [mine, null, null, null, null, null, null] }));
  const r = await apply(ada, { draft: draft(), mode: 'add', equipment: HOME });
  assert.equal(r.status, 201);
  const s = (await program(ada)).schedule;
  assert.equal(s[0], mine);
  assert.equal(s[2], r.body.workouts[1]);
  assert.equal(s[4], r.body.workouts[0]);
  cleanup();
});

test('apply replace: old workouts gone, past sessions keep their name, the 7 days are set, other members untouched', async () => {
  const { ada, bob, cleanup, db } = await members();
  const ex = (await program(ada)).exercises[0].id;
  await ada('/api/workouts', post({ name: 'Ancienne A', items: [{ exerciseId: ex, sets: 3, targetMin: 5, targetMax: 8 }] }));
  await ada('/api/workouts', post({ name: 'Ancienne B', items: [{ exerciseId: ex, sets: 3, targetMin: 5, targetMax: 8 }] }));
  const old = (await program(ada)).workouts;
  assert.equal(old.length, 2);
  const bobBefore = JSON.stringify(await program(bob));
  const sess = await ada('/api/sessions', post({ workoutId: old[0].id, date: '2026-11-05', startedAt: 1, finishedAt: 2, sets: [{ exerciseId: old[0].items[0].exerciseId, setIndex: 0, reps: 5 }] }));
  assert.equal(sess.status, 201);
  const keepName = old[0].name;
  const r = await apply(ada, { draft: draft(), mode: 'replace', equipment: HOME });
  assert.equal(r.status, 201);
  const after = await program(ada);
  assert.deepEqual(after.workouts.map((w: any) => w.id), r.body.workouts);
  assert.equal(after.workouts.length, 2);
  const row = db.prepare('SELECT workout_id, workout_name FROM sessions WHERE id = ?').get(sess.body.id) as any;
  assert.equal(row.workout_id, null);
  assert.equal(row.workout_name, keepName);
  const [w1, w2] = r.body.workouts;
  assert.deepEqual(after.schedule, [w1, null, w2, null, w1, null, null]);
  assert.equal(JSON.stringify(await program(bob)), bobBefore);
  cleanup();
});

test('apply replace drops the member’s stored analysis (workout ids are reused, a stale suggestion would hit another workout); add keeps it; other members keep theirs', async () => {
  const { ada, bob, cleanup, db } = await members();
  const uid = (id: string) => (db.prepare('SELECT id FROM users WHERE oidc_sub = ?').get(id) as any).id as number;
  await ada('/api/workouts', post({ name: 'Ancienne A' }));
  await bob('/api/workouts', post({ name: 'Bob A' }));
  const body = JSON.stringify({ summary: 'x', findings: [], suggestions: [] });
  for (const id of ['ada', 'bob']) db.prepare('INSERT INTO ai_reports (user_id, created_at, body) VALUES (?, 1, ?)').run(uid(id), body);
  const reports = (id: string) => (db.prepare('SELECT COUNT(*) AS n FROM ai_reports WHERE user_id = ?').get(uid(id)) as any).n;
  assert.equal((await apply(ada, { draft: draft(), mode: 'add', equipment: HOME })).status, 201);
  assert.equal(reports('ada'), 1, 'add keeps the report');
  assert.equal((await apply(ada, { draft: draft(), mode: 'replace', equipment: HOME })).status, 201);
  assert.equal(reports('ada'), 0, 'replace drops the report');
  assert.equal(reports('bob'), 1, 'another member keeps theirs');
  cleanup();
});

test('apply replace: the new workouts get ids above every id ever used', async () => {
  const { ada, cleanup } = await members();
  await ada('/api/workouts', post({ name: 'Ancienne A' }));
  const last = (await ada('/api/workouts', post({ name: 'Ancienne B' }))).body.id as number;
  const r = await apply(ada, { draft: draft(), mode: 'replace', equipment: HOME });
  assert.equal(r.status, 201);
  for (const id of r.body.workouts) assert.ok(id > last, `${id} must be above ${last}`);
  const r2 = await apply(ada, { draft: draft(), mode: 'replace', equipment: HOME });
  for (const id of r2.body.workouts) assert.ok(id > Math.max(...r.body.workouts));
  cleanup();
});

test('apply replace is one transaction: a failure leaves the old programme whole', async () => {
  const { ada, app, cleanup, db } = await members();
  await ada('/api/workouts', post({ name: 'Ancienne A' }));
  await ada('/api/schedule', put({ days: [(await program(ada)).workouts[0].id, null, null, null, null, null, null] }));
  const before = JSON.stringify(await program(ada));
  // a trigger makes the insert of the second new workout fail, after the old ones were deleted
  db.exec("CREATE TRIGGER boom BEFORE INSERT ON workouts WHEN NEW.name = 'Bas du corps' BEGIN SELECT RAISE(ABORT, 'boom'); END");
  const res = await app.request('/api/ai/programme/apply', {
    method: 'POST', body: JSON.stringify({ draft: draft(), mode: 'replace', equipment: HOME }),
    headers: { 'content-type': 'application/json', host: 'trainerr.test', 'x-sub': 'ada', 'x-name': 'Ada Lovelace-Unique' },
  });
  assert.equal(res.status, 500);
  db.exec('DROP TRIGGER boom');
  assert.equal(JSON.stringify(await program(ada)), before);
  cleanup();
});

test('apply refuses a tampered or malformed request with 400 and writes nothing', async () => {
  const { ada, cleanup } = await members();
  const before = JSON.stringify(await program(ada));
  const tampered: any = draft();
  tampered.workouts[0].items[0].slug = BARBELL.slug;
  const sets: any = draft();
  sets.workouts[0].items[0].sets = 99;
  for (const body of [
    { draft: tampered, mode: 'replace', equipment: HOME },
    { draft: tampered, mode: 'add', equipment: HOME },
    { draft: sets, mode: 'add', equipment: GYM },
    { draft: draft(), mode: 'merge', equipment: HOME },
    { draft: draft(), mode: 'add', equipment: { mode: 'park' } },
    { draft: draft(), mode: 'add' },
    { mode: 'add', equipment: HOME },
    { draft: 'x', mode: 'add', equipment: HOME },
  ]) {
    const r = await apply(ada, body);
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(typeof r.body.error, 'string');
  }
  assert.equal(JSON.stringify(await program(ada)), before);
  cleanup();
});

test('apply does not use the AI service nor the limit', async () => {
  const { ada, cleanup, prompts } = await members();
  for (let i = 0; i < 35; i++) assert.equal((await apply(ada, { draft: draft(), mode: 'add', equipment: HOME })).status, 201);
  assert.equal(prompts.length, 0);
  cleanup();
});

test('without sign-in the local member can build and apply', async () => {
  const { json, cleanup } = setup({ ai: testAi({ anthropic: async () => draft() }) });
  assert.equal((await json('/api/ai/settings', put({ provider: 'anthropic', key: KEY }))).status, 200);
  const r = await json('/api/ai/programme', post(form()));
  assert.equal(r.status, 200);
  assert.equal((await json('/api/ai/programme/apply', post({ draft: r.body.draft, mode: 'replace', equipment: HOME }))).status, 201);
  cleanup();
});

void TEST_NOW;
void openDb;

test('the strength request is byte-identical to the one before Pilates', () => {
  const frozen = JSON.parse(readFileSync(new URL('./testdata/programme-strength-gym.json', import.meta.url), 'utf8'));
  assert.deepEqual(programmeTask({ goal: 'muscle', level: 'beginner', sessionsPerWeek: 3, minutes: 45, equipment: GYM, notes: '' }, null), frozen);
});

// ---- Pilates on a reformer ----
const REFORMER: EquipmentProfile = { mode: 'home', items: ['reformer'] };
const REFORMER_BOX: EquipmentProfile = { mode: 'home', items: ['reformer', 'reformer-box'] };
const pilatesDraft = () => ({
  explanation: 'Un cours fluide.',
  workouts: [
    {
      name: 'Cours complet', subtitle: 'Du footwork à la sirène', warmup: 'Respiration, bascules du bassin.',
      items: [
        { slug: 'reformer-footwork-heels', sets: 1, min: 8, max: 10, springs: 3, rest: 0 },
        { slug: 'reformer-hundred', sets: 1, min: 60, max: 60, springs: 2, rest: 0 },
        { slug: 'reformer-mermaid', sets: 2, min: 6, max: 8, springs: 1, rest: 30 },
      ],
    },
  ],
  schedule: [0, null, 0, null, null, null, null],
});
const pilatesForm = (over: Record<string, unknown> = {}) => form({ discipline: 'pilates', goal: 'tone', sessionsPerWeek: 2, equipment: REFORMER, ...over });
const catalogueLines = (user: string) => user.split('Available exercises')[1].split('\n').slice(1).filter((l) => l.includes(' | '));
const BY = new Map(CATALOG.map((e) => [e.slug, e]));

test('a Pilates form offers only Pilates entries the equipment allows', () => {
  const f = parseForm(pilatesForm()) as any;
  assert.equal(f.discipline, 'pilates');
  const task = programmeTask(f, null);
  const lines = catalogueLines(task.user);
  assert.ok(lines.length > 10);
  for (const l of lines) {
    assert.ok(l.startsWith('reformer-'), l);
    assert.equal(BY.get(l.split(' | ')[0])!.equipment.includes('reformer-box'), false, l);
  }
  assert.match(task.user, /Available exercises \(slug \| name \| group \| muscles \| mode \| usual springs\):/);
  assert.ok(lines.includes('reformer-footwork-heels | Footwork talons | quadriceps | ' + BY.get('reformer-footwork-heels')!.muscles + ' | reps | 3'));
  assert.match(task.user, /- goal: tone and posture/);
  assert.match(task.system, /^You are a Pilates teacher building a weekly reformer programme for one person\./);
  assert.match(task.system, /never add springs to make an exercise progress/);
  const item = (task.schema as any).properties.workouts.items.properties.items.items;
  assert.deepEqual(item.required, ['slug', 'sets', 'min', 'max', 'springs', 'rest']);
  assert.deepEqual([item.properties.springs, item.properties.rest], [{ type: 'integer' }, { type: 'integer' }]);
  const withBox = catalogueLines(programmeTask(parseForm(pilatesForm({ equipment: REFORMER_BOX })) as any, null).user);
  assert.ok(withBox.some((l) => l.startsWith('reformer-swan |')), 'with the box its exercises appear');
  const gym = catalogueLines(programmeTask(parseForm(pilatesForm({ equipment: { mode: 'gym', extras: ['reformer', 'reformer-box', 'exercise-bike'] } })) as any, null).user);
  assert.equal(gym.some((l) => l.startsWith('exercise-bike')), false, 'never the bike');
  assert.equal(withBox.some((l) => l.startsWith('exercise-bike')), false);
  for (const [goal, text] of [['mobility', 'mobility'], ['core', 'core strength']]) {
    assert.ok(programmeTask(parseForm(pilatesForm({ goal })) as any, null).user.includes(`- goal: ${text}\n`));
  }
});

test('the strength form of a member who owns a reformer offers no Pilates entry', () => {
  for (const equipment of [REFORMER_BOX, { mode: 'gym', extras: ['reformer', 'reformer-box', 'exercise-bike'] }]) {
    const f = parseForm(form({ equipment })) as any;
    assert.equal(f.discipline, 'strength');
    const lines = catalogueLines(programmeTask(f, null).user);
    assert.ok(lines.length > 10);
    for (const l of lines) assert.equal(l.startsWith('reformer-') || l.startsWith('exercise-bike'), false, l);
  }
});

test('springs and rest are checked', () => {
  const badP = (mutate: (d: any) => void) => {
    const d: any = pilatesDraft();
    mutate(d);
    assert.throws(() => cleanProgramme(d, REFORMER, 2, 'pilates'), (e: unknown) => e instanceof AiFailure && e.code === 'invalid_answer');
  };
  badP((d) => { d.workouts[0].items[0].springs = 6; });
  badP((d) => { d.workouts[0].items[0].springs = 1.5; });
  badP((d) => { d.workouts[0].items[0].springs = -1; });
  badP((d) => { delete d.workouts[0].items[0].springs; });
  badP((d) => { d.workouts[0].items[0].rest = 5; });
  badP((d) => { d.workouts[0].items[0].rest = 601; });
  badP((d) => { delete d.workouts[0].items[0].rest; });
  const d: any = pilatesDraft();
  d.workouts[0].items[0].springs = 0;
  d.workouts[0].items[0].weight = 20;
  const c = cleanProgramme(d, REFORMER, 2, 'pilates');
  assert.deepEqual(c.workouts[0].items[0], { slug: 'reformer-footwork-heels', sets: 1, min: 8, max: 10, springs: 0, rest: 0 });
  assert.deepEqual(c.workouts[0].items[2], { slug: 'reformer-mermaid', sets: 2, min: 6, max: 8, springs: 1, rest: 30 });
  // a strength draft keeps its exact shape: springs and rest a model would add are dropped
  const s: any = draft();
  s.workouts[0].items[0].springs = 2;
  s.workouts[0].items[0].rest = 0;
  assert.deepEqual(cleanProgramme(s, HOME, 3), draft());
});

test('a strength slug in a Pilates answer is refused, and the reverse', () => {
  const p: any = pilatesDraft();
  p.workouts[0].items[0].slug = REPS.slug;
  assert.throws(() => cleanProgramme(p, REFORMER, 2, 'pilates'), AiFailure);
  const s: any = draft();
  s.workouts[0].items[0].slug = 'reformer-footwork-heels';
  assert.throws(() => cleanProgramme(s, REFORMER, 3), AiFailure);
  assert.throws(() => cleanProgramme(s, REFORMER, 3, 'strength'), AiFailure);
  // a box exercise without the box
  const box: any = pilatesDraft();
  box.workouts[0].items[0].slug = 'reformer-swan';
  assert.throws(() => cleanProgramme(box, REFORMER, 2, 'pilates'), AiFailure);
  assert.equal(cleanProgramme(box, REFORMER_BOX, 2, 'pilates').workouts[0].items[0].slug, 'reformer-swan');
  // the bike is never a Pilates exercise
  const bike: any = pilatesDraft();
  bike.workouts[0].items[0].slug = 'exercise-bike';
  assert.throws(() => cleanProgramme(bike, { mode: 'home', items: ['reformer', 'exercise-bike'] }, 2, 'pilates'), AiFailure);
});

test('Pilates without a reformer is refused by the form', async () => {
  for (const equipment of [HOME, GYM, { mode: 'home', items: ['reformer-box'] }, { mode: 'gym', extras: ['exercise-bike'] }]) {
    assert.equal(parseForm(pilatesForm({ equipment })), 'Il te faut un reformer pour un programme Pilates.');
  }
  assert.equal(typeof parseForm(pilatesForm({ equipment: { mode: 'gym', extras: ['reformer'] } })), 'object');
  const { ada, cleanup, prompts } = await members(pilatesDraft());
  const r = await ada('/api/ai/programme', post(pilatesForm({ equipment: GYM })));
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'Il te faut un reformer pour un programme Pilates.');
  assert.equal(prompts.length, 0);
  cleanup();
});

test('a Pilates goal on a strength form is refused', () => {
  assert.equal(parseForm(form({ goal: 'tone' })), 'Choisis un objectif.');
  assert.equal(parseForm(form({ discipline: 'strength', goal: 'core', equipment: REFORMER })), 'Choisis un objectif.');
  assert.equal(parseForm(pilatesForm({ goal: 'muscle' })), 'Choisis un objectif.');
  assert.equal(typeof parseForm(form({ discipline: 'cardio' })), 'string');
});

test('a body without discipline is a strength form', async () => {
  const f = parseForm(form()) as any;
  assert.equal(f.discipline, 'strength');
  const { ada, cleanup, prompts } = await members();
  const r = await ada('/api/ai/programme', post(form()));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.draft, draft());
  assert.match(prompts[0].system, /^You are a strength-training coach/);
  assert.equal((await apply(ada, { draft: draft(), mode: 'add', equipment: HOME })).status, 201);
  cleanup();
});

test('a Pilates generation: the answer is checked as Pilates, its exercises say they are on springs', async () => {
  const { ada, cleanup, prompts } = await members(pilatesDraft());
  const r = await ada('/api/ai/programme', post(pilatesForm()));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.draft, pilatesDraft());
  assert.deepEqual(r.body.exercises.find((e: any) => e.slug === 'reformer-mermaid'), { slug: 'reformer-mermaid', name: 'Sirène', mode: 'reps', anim: 'reformer-mermaid', load: 'springs' });
  assert.match(prompts[0].system, /Pilates teacher/);
  // regenerating sends the previous Pilates draft back, checked as Pilates
  const again = await ada('/api/ai/programme', post(pilatesForm({ previous: pilatesDraft(), remark: 'Plus de gainage' })));
  assert.equal(again.status, 200);
  assert.ok(prompts[1].user.includes('Plus de gainage'));
  cleanup();
  // a strength member's answer exercises carry their load too
  const s = await members();
  const sr = await s.ada('/api/ai/programme', post(form()));
  assert.equal(sr.body.exercises.find((e: any) => e.slug === REPS.slug).load, 'none');
  s.cleanup();
});

test('apply writes springs and a rest of 0', async () => {
  const { ada, cleanup, db } = await members();
  const r = await apply(ada, { draft: pilatesDraft(), mode: 'replace', equipment: REFORMER, discipline: 'pilates' });
  assert.equal(r.status, 201);
  const rows = db.prepare(
    'SELECT e.slug, i.sets, i.target_min, i.target_max, i.springs, i.rest_seconds, i.weight FROM workout_items i JOIN exercises e ON e.id = i.exercise_id WHERE i.workout_id = ? ORDER BY i.position',
  ).all(r.body.workouts[0]) as any[];
  assert.deepEqual(rows.map((x) => ({ ...x })), [
    { slug: 'reformer-footwork-heels', sets: 1, target_min: 8, target_max: 10, springs: 3, rest_seconds: 0, weight: null },
    { slug: 'reformer-hundred', sets: 1, target_min: 60, target_max: 60, springs: 2, rest_seconds: 0, weight: null },
    { slug: 'reformer-mermaid', sets: 2, target_min: 6, target_max: 8, springs: 1, rest_seconds: 30, weight: null },
  ]);
  const s = (await program(ada)).schedule;
  assert.deepEqual(s, [r.body.workouts[0], null, r.body.workouts[0], null, null, null, null]);
  // without the discipline the draft is read as strength: its Pilates slugs are refused
  assert.equal((await apply(ada, { draft: pilatesDraft(), mode: 'add', equipment: REFORMER })).status, 400);
  assert.equal((await apply(ada, { draft: pilatesDraft(), mode: 'add', equipment: REFORMER, discipline: 'yoga' })).status, 400);
  assert.equal((await apply(ada, { draft: draft(), mode: 'add', equipment: REFORMER, discipline: 'pilates' })).status, 400);
  cleanup();
});
