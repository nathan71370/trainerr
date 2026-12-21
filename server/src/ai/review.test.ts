import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../catalog/index.ts';
import { fakePush, post, put, setup, setupMembers, testAi } from '../testHelpers.ts';
import { AiFailure, type Task } from './ask.ts';
import { dueSlot, fixedTarget } from './review.ts';
import { localClock, parseReviewSettings } from './reviewSettings.ts';

// November 2026: Monday 2, Wednesday 4, Friday 6, Sunday 8, Monday 9.
const at = (iso: string) => Date.parse(iso);
const MIN = 60_000;
const HOUR = 3_600_000;
const KEY = 'sk-ant-api03-FAKE-0123456789-abcd';
const [W1, W2] = CATALOG.filter((e) => e.weighted && e.mode === 'reps' && e.equipment.every((t) => t === 'bodyweight' || t === 'dumbbells' || t === 'barbell'));
const ANSWER = (workoutId: number) => ({
  summary: 'Belle semaine.',
  findings: [{ kind: 'progress', text: 'Charge en hausse.' }],
  suggestions: [
    { kind: 'weight', workoutId, ref: W1.slug, to: null, weight: 62.5, sets: null, min: null, max: null, day: null, reason: 'Toutes tes séries sont en haut de la fourchette.' },
    { kind: 'schedule', workoutId: null, ref: null, to: null, weight: null, sets: null, min: null, max: null, day: 5, reason: 'Tu ne t’entraînes jamais le samedi.' },
  ],
});
const KEYS = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
const device = (name: string) => post({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: KEYS });

/** Ada (with a key) and Bob, a clock the test moves, and Ada's workout « Push » planned on Monday, Wednesday, Friday and Saturday. */
async function world(startAt = at('2026-11-06T18:00:00Z')) {
  let clock = startAt;
  const calls: Task[] = [];
  let behave: (task: Task) => unknown = () => { throw new Error('no behaviour set'); };
  const push = fakePush();
  const t = setupMembers({ push, now: () => clock, ai: testAi({ anthropic: async ({ task }) => { calls.push(task); return behave(task); } }) });
  const ada = t.as('ada', { name: 'Ada' });
  const bob = t.as('bob', { name: 'Bob' });
  const adaId = (await ada('/api/bootstrap')).body.me.id as number;
  await bob('/api/bootstrap');
  assert.equal((await ada('/api/ai/settings', put({ provider: 'anthropic', key: KEY }))).status, 200);
  const ex = (slug: string) => (t.db.prepare('SELECT id FROM exercises WHERE slug = ?').get(slug) as { id: number }).id;
  const wid = (await ada('/api/workouts', post({ name: 'Push', items: [{ exerciseId: ex(W1.slug), sets: 3, targetMin: 8, targetMax: 12, weight: 60 }, { exerciseId: ex(W2.slug), sets: 3, targetMin: 8, targetMax: 12, weight: 20 }] }))).body.id as number;
  const plan = (days: (number | null)[]) => ada('/api/schedule', put({ days }));
  await plan([wid, null, wid, null, wid, wid, null]);
  behave = () => ANSWER(wid);
  let n = 0;
  /** saves a session of that local date, finished one minute before the clock unless said otherwise */
  const session = async (date: string, o: { startedAt?: number; finishedAt?: number } = {}) => {
    const finishedAt = o.finishedAt ?? clock - MIN;
    const r = await ada('/api/sessions', post({ workoutId: wid, date, startedAt: o.startedAt ?? finishedAt - 30 * MIN - n++, finishedAt, sets: [{ exerciseId: ex(W1.slug), setIndex: 0, reps: 12, weight: 60 }] }));
    await t.settle();
    return r;
  };
  const mode = async (settings: Record<string, unknown>) => {
    const r = await ada('/api/ai/review', put({ timeZone: 'UTC', notes: '', ...settings }));
    assert.equal(r.status, 200);
  };
  const tick = async (iso: string) => {
    clock = at(iso);
    await t.tick(clock);
  };
  const report = async () => (await ada('/api/ai/analysis')).body.report;
  const state = async () => (await ada('/api/ai/review')).body;
  const setting = (key: string) => (t.db.prepare('SELECT value FROM user_settings WHERE user_id = ? AND key = ?').get(adaId, key) as { value: string } | undefined)?.value;
  return { ...t, ada, bob, adaId, wid, ex1: ex(W1.slug), calls, push, plan, session, mode, tick, report, state, setting, setClock: (ms: number) => { clock = ms; }, answerWith: (f: (task: Task) => unknown) => { behave = f; } };
}

// ---- the setting ----

test('the setting: off by default, saved as sent, and what is wrong is refused in French', async () => {
  const w = await world();
  assert.deepEqual((await w.state()), { settings: { mode: 'off', weekday: 6, hour: 9, timeZone: 'UTC', notes: '' }, lastError: null });
  const saved = await w.ada('/api/ai/review', put({ mode: 'fixed', weekday: 0, hour: 20, timeZone: 'Europe/Paris', notes: '  Je cours le samedi.  ' }));
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.settings, { mode: 'fixed', weekday: 0, hour: 20, timeZone: 'Europe/Paris', notes: 'Je cours le samedi.' });
  assert.deepEqual((await w.state()).settings, saved.body.settings);
  // day and hour may be left out: Sunday, 9 h
  assert.deepEqual((await w.ada('/api/ai/review', put({ mode: 'after_last', timeZone: 'America/New_York' }))).body.settings, { mode: 'after_last', weekday: 6, hour: 9, timeZone: 'America/New_York', notes: '' });
  const bads = [
    null, [], { mode: 'weekly', timeZone: 'UTC' }, { mode: 'fixed', timeZone: 'Mars/Olympus' }, { mode: 'fixed' }, { mode: 'fixed', timeZone: 5 },
    { mode: 'fixed', timeZone: 'UTC', weekday: 7 }, { mode: 'fixed', timeZone: 'UTC', weekday: 1.5 }, { mode: 'fixed', timeZone: 'UTC', hour: 24 }, { mode: 'fixed', timeZone: 'UTC', hour: '9' },
    { mode: 'off', timeZone: 'UTC', notes: 'x'.repeat(501) }, { mode: 'off', timeZone: 'UTC', notes: 5 },
  ];
  for (const bad of bads) {
    const r = await w.ada('/api/ai/review', put(bad));
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.match(r.body.error, /\S/);
  }
  assert.equal((await w.state()).settings.timeZone, 'America/New_York', 'a refused change writes nothing');
  assert.equal((await w.ada('/api/ai/review', put({ mode: 'off', timeZone: 'UTC', notes: 'x'.repeat(500) }))).status, 200);
  // each member their own
  assert.equal((await w.bob('/api/ai/review')).body.settings.notes, '');
  w.cleanup();
  const off = setup({ ai: null });
  assert.equal((await off.json('/api/ai/review')).status, 404);
  assert.equal((await off.json('/api/ai/review', put({ mode: 'off', timeZone: 'UTC' }))).status, 404);
  off.cleanup();
});

test('parseReviewSettings, localClock, dueSlot and fixedTarget', () => {
  assert.equal(typeof parseReviewSettings({ mode: 'fixed', timeZone: 'Nope/Nope' }), 'string');
  // Sunday 8 November 2026, 08:30 UTC: 09:30 in Paris, 00:30 in Los Angeles, and already Monday in Auckland
  const ms = at('2026-11-08T08:30:00Z');
  assert.deepEqual(localClock(ms, 'Europe/Paris'), { date: '2026-11-08', weekday: 6, minutes: 570 });
  assert.deepEqual(localClock(ms, 'America/Los_Angeles'), { date: '2026-11-08', weekday: 6, minutes: 30 });
  assert.deepEqual(localClock(ms, 'Pacific/Auckland'), { date: '2026-11-08', weekday: 6, minutes: 21 * 60 + 30 });
  assert.deepEqual(localClock(at('2026-11-08T12:00:00Z'), 'Pacific/Auckland'), { date: '2026-11-09', weekday: 0, minutes: 60 });
  assert.deepEqual(localClock(ms, 'Nope/Nope'), { date: '2026-11-08', weekday: 6, minutes: 510 }, 'an unknown zone reads as UTC');
  // Sunday 9 h in Paris
  assert.equal(dueSlot(at('2026-11-08T07:59:00Z'), 'Europe/Paris', 6, 9), null, 'one minute early: last Sunday is far behind');
  assert.equal(dueSlot(at('2026-11-08T08:00:00Z'), 'Europe/Paris', 6, 9), '2026-11-08');
  assert.equal(dueSlot(at('2026-11-08T14:00:00Z'), 'Europe/Paris', 6, 9), '2026-11-08', '6 hours late is still made');
  assert.equal(dueSlot(at('2026-11-08T14:01:00Z'), 'Europe/Paris', 6, 9), null, 'later than 6 hours is skipped');
  // a slot late in the evening is still due after midnight
  assert.equal(dueSlot(at('2026-11-09T02:00:00Z'), 'UTC', 6, 23), '2026-11-08');
  assert.equal(dueSlot(at('2026-11-09T05:01:00Z'), 'UTC', 6, 23), null);
  // Monday to Wednesday: the week before, read as on its Sunday; from Thursday: the week under way
  assert.deepEqual(fixedTarget('2026-11-09', 0), { week: '2026-11-02', date: '2026-11-08' });
  assert.deepEqual(fixedTarget('2026-11-11', 2), { week: '2026-11-02', date: '2026-11-08' });
  assert.deepEqual(fixedTarget('2026-11-12', 3), { week: '2026-11-09', date: '2026-11-12' });
  assert.deepEqual(fixedTarget('2026-11-08', 6), { week: '2026-11-02', date: '2026-11-08' });
});

// ---- a fixed day ----

test('fixed day: one review at that hour of the member’s clock, stored as automatic with its week, and never a second one', async () => {
  const w = await world();
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9, timeZone: 'Europe/Paris' });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  await w.tick('2026-11-08T07:55:00Z');
  assert.equal(w.calls.length, 0, 'five minutes before 9 h in Paris');
  await w.tick('2026-11-08T08:00:00Z');
  assert.equal(w.calls.length, 1);
  const r = await w.report();
  assert.deepEqual([r.trigger, r.week, r.createdAt], ['auto', '2026-11-02', at('2026-11-08T08:00:00Z')]);
  assert.deepEqual(r.suggestions.map((s: any) => [s.label, s.status]), [[`${W1.name} : passe à 62,5 kg (Push)`, 'pending'], ['Samedi : repos', 'pending']]);
  assert.match(w.calls[0].user, /^Today: 2026-11-08$/m);
  assert.match(w.calls[0].user, /^Week under review: Monday 2026-11-02 to Sunday 2026-11-08$/m);
  assert.equal(w.setting('aiReview:lastWeek'), '2026-11-02');
  for (const later of ['2026-11-08T08:05:00Z', '2026-11-08T13:55:00Z', '2026-11-08T20:00:00Z']) await w.tick(later);
  assert.equal(w.calls.length, 1, 'once a week');
  // nothing is ever applied by the review itself
  assert.deepEqual((await w.ada('/api/bootstrap')).body.schedule, [w.wid, null, w.wid, null, w.wid, w.wid, null]);
  // the week after: no session, no review; then a week with one
  await w.tick('2026-11-15T08:00:00Z');
  assert.equal(w.calls.length, 1);
  await w.session('2026-11-18', { finishedAt: at('2026-11-18T18:00:00Z') });
  await w.tick('2026-11-22T08:00:00Z');
  assert.equal(w.calls.length, 2);
  assert.equal((await w.report()).week, '2026-11-16');
  w.cleanup();
});

test('fixed day from Monday to Wednesday: the week that just ended is reviewed', async () => {
  const w = await world();
  await w.mode({ mode: 'fixed', weekday: 0, hour: 7 });
  // a session this Monday only: the week before has none
  await w.session('2026-11-02', { finishedAt: at('2026-11-02T06:00:00Z') });
  await w.tick('2026-11-02T07:00:00Z');
  assert.equal(w.calls.length, 0);
  await w.tick('2026-11-09T07:00:00Z');
  assert.equal(w.calls.length, 1);
  assert.equal((await w.report()).week, '2026-11-02');
  assert.match(w.calls[0].user, /^Today: 2026-11-08$/m);
  w.cleanup();
});

test('a slot found more than 6 hours late is skipped; nothing in `off` mode; nobody else is reviewed', async () => {
  const w = await world();
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  await w.tick('2026-11-08T09:00:00Z');
  assert.equal(w.calls.length, 0, 'off');
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.tick('2026-11-08T15:01:00Z');
  assert.equal(w.calls.length, 0, 'the server was down at 9 h');
  assert.equal(w.setting('aiReview:lastWeek'), undefined);
  assert.equal((await w.bob('/api/ai/analysis')).body.report, null);
  w.cleanup();
});

// ---- after the last session of the week ----

test('after the last session: the session of the last planned weekday starts the review, in the background, once', async () => {
  const w = await world();
  await w.mode({ mode: 'after_last' });
  await w.plan([w.wid, null, w.wid, null, w.wid, null, null]);
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  assert.equal(w.calls.length, 0, 'Wednesday is not the last planned day, and it was saved two days late');
  // Friday, the last planned day (Monday was skipped): the answer does not wait for the review
  const saved = await w.ada('/api/sessions', post({ workoutId: w.wid, date: '2026-11-06', startedAt: at('2026-11-06T17:00:00Z'), finishedAt: at('2026-11-06T17:45:00Z'), sets: [{ exerciseId: w.ex1, setIndex: 0, reps: 10 }] }));
  assert.equal(saved.status, 201);
  assert.equal(w.calls.length, 0, 'nothing asked before the response');
  await w.settle();
  assert.equal(w.calls.length, 1);
  const r = await w.report();
  assert.deepEqual([r.trigger, r.week], ['auto', '2026-11-02']);
  assert.match(w.calls[0].user, /^Today: 2026-11-06$/m);
  // the same session sent again, then another one that week: nothing more
  await w.ada('/api/sessions', post({ workoutId: w.wid, date: '2026-11-06', startedAt: at('2026-11-06T17:00:00Z'), finishedAt: at('2026-11-06T17:45:00Z'), sets: [{ exerciseId: w.ex1, setIndex: 0, reps: 10 }] }));
  await w.settle();
  await w.session('2026-11-06');
  await w.tick('2026-11-08T18:00:00Z');
  assert.equal(w.calls.length, 1);
  w.cleanup();
});

test('after the last session: as many sessions in the week as planned days starts it too', async () => {
  const w = await world(at('2026-11-03T18:00:00Z'));
  await w.mode({ mode: 'after_last' });
  await w.plan([w.wid, null, null, null, null, null, w.wid]);
  await w.session('2026-11-03');
  assert.equal(w.calls.length, 0, 'one of two');
  w.setClock(at('2026-11-05T18:00:00Z'));
  await w.session('2026-11-05');
  assert.equal(w.calls.length, 1, 'two of two, on a day that is not planned');
  assert.equal((await w.report()).week, '2026-11-02');
  w.cleanup();
});

test('after the last session: a session saved 12 hours after its end starts nothing; in another mode neither', async () => {
  const w = await world();
  await w.mode({ mode: 'after_last' });
  await w.plan([null, null, null, null, w.wid, null, null]);
  await w.session('2026-11-06', { finishedAt: at('2026-11-06T06:00:00Z') });
  assert.equal(w.calls.length, 0);
  await w.mode({ mode: 'fixed', weekday: 0, hour: 7 });
  await w.session('2026-11-06');
  assert.equal(w.calls.length, 0);
  await w.mode({ mode: 'after_last' });
  await w.session('2026-11-06');
  assert.equal(w.calls.length, 1);
  w.cleanup();
});

test('after the last session: when it never comes, Sunday 18:00 of the member’s clock reviews the week that has a session', async () => {
  const w = await world(at('2026-11-02T18:00:00Z'));
  await w.mode({ mode: 'after_last', timeZone: 'America/New_York' });
  await w.session('2026-11-02');
  assert.equal(w.calls.length, 0, 'three more days are planned');
  await w.tick('2026-11-08T22:55:00Z');
  assert.equal(w.calls.length, 0, '17:55 in New York');
  await w.tick('2026-11-08T23:00:00Z');
  assert.equal(w.calls.length, 1);
  assert.deepEqual([(await w.report()).week, (await w.report()).trigger], ['2026-11-02', 'auto']);
  assert.match(w.calls[0].user, /^Today: 2026-11-08$/m);
  // a week without any session: nothing
  await w.tick('2026-11-15T23:00:00Z');
  assert.equal(w.calls.length, 1);
  w.cleanup();
});

// ---- exactly once, and what happens when it fails ----

test('the week is remembered before the service is called: a call that never comes back is not made again', async () => {
  const w = await world();
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  let seen: string | undefined;
  let release: (v: unknown) => void = () => {};
  w.answerWith(() => { seen = w.setting('aiReview:lastWeek'); return new Promise((r) => { release = r; }); });
  const slow = w.tick('2026-11-08T09:00:00Z');
  await new Promise((r) => setImmediate(r));
  assert.equal(seen, '2026-11-02');
  // the next beats come while the first call is still waiting
  await w.tick('2026-11-08T09:05:00Z');
  await w.tick('2026-11-08T09:10:00Z');
  assert.equal(w.calls.length, 1);
  release(ANSWER(w.wid));
  await slow;
  assert.equal((await w.report()).trigger, 'auto');
  w.cleanup();
});

test('a service that did not answer is asked once more at the next beat; the failure shows until a review succeeds', async () => {
  const w = await world();
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  w.answerWith(() => { throw new AiFailure('unreachable'); });
  await w.tick('2026-11-08T09:00:00Z');
  assert.equal(w.calls.length, 1);
  assert.equal(await w.report(), null);
  const failed = (await w.state()).lastError;
  assert.deepEqual([failed.code, failed.at, failed.week], ['unreachable', at('2026-11-08T09:00:00Z'), '2026-11-02']);
  assert.match(failed.message, /n’a pas répondu/);
  w.answerWith(() => ANSWER(w.wid));
  await w.tick('2026-11-08T09:05:00Z');
  assert.equal(w.calls.length, 2);
  assert.equal((await w.report()).week, '2026-11-02');
  assert.equal((await w.state()).lastError, null, 'cleared by the success');
  await w.tick('2026-11-08T09:10:00Z');
  assert.equal(w.calls.length, 2);
  w.cleanup();
});

test('never more than two calls for a week; a refused key or an unusable answer is not tried again', async () => {
  const w = await world();
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  w.answerWith(() => { throw new AiFailure('quota'); });
  for (const beat of ['2026-11-08T09:00:00Z', '2026-11-08T09:05:00Z', '2026-11-08T09:10:00Z', '2026-11-08T09:15:00Z']) await w.tick(beat);
  assert.equal(w.calls.length, 2);
  assert.equal((await w.state()).lastError.code, 'quota');
  // the week after: the key is refused, then (a week later) the answer is unusable
  await w.session('2026-11-11', { finishedAt: at('2026-11-11T18:00:00Z') });
  w.answerWith(() => { throw new AiFailure('bad_key'); });
  for (const beat of ['2026-11-15T09:00:00Z', '2026-11-15T09:05:00Z']) await w.tick(beat);
  assert.equal(w.calls.length, 3);
  assert.deepEqual([(await w.state()).lastError.code, (await w.state()).lastError.week], ['bad_key', '2026-11-09']);
  await w.session('2026-11-18', { finishedAt: at('2026-11-18T18:00:00Z') });
  w.answerWith(() => ({ summary: '', findings: [], suggestions: [] }));
  for (const beat of ['2026-11-22T09:00:00Z', '2026-11-22T09:05:00Z']) await w.tick(beat);
  assert.equal(w.calls.length, 4);
  assert.equal((await w.state()).lastError.code, 'invalid_answer');
  assert.equal(await w.report(), null, 'nothing stored');
  w.cleanup();
});

test('a retry that waited more than 6 hours (the server was down) is dropped', async () => {
  const w = await world();
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  w.answerWith(() => { throw new AiFailure('unreachable'); });
  await w.tick('2026-11-08T09:00:00Z');
  await w.tick('2026-11-08T15:05:00Z');
  await w.tick('2026-11-08T15:10:00Z');
  assert.equal(w.calls.length, 1);
  w.cleanup();
});

test('without a key nothing is asked: the failure is stored for the settings, and the week is not tried again', async () => {
  const w = await world();
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  assert.equal((await w.ada('/api/ai/settings', { method: 'DELETE' })).status, 204);
  await w.tick('2026-11-08T09:00:00Z');
  await w.tick('2026-11-08T09:05:00Z');
  assert.equal(w.calls.length, 0);
  const e = (await w.state()).lastError;
  assert.equal(e.code, 'no_key');
  assert.match(e.message, /Réglages → IA/);
  w.cleanup();
});

test('the automatic review goes through the same hourly limit as the member’s own requests', async () => {
  const w = await world(at('2026-11-08T08:30:00Z'));
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  for (let i = 0; i < 30; i++) assert.equal((await w.ada('/api/ai/analysis?date=2026-11-08', post({}))).status, 200);
  await w.tick('2026-11-08T09:00:00Z');
  assert.equal(w.calls.length, 30);
  assert.equal((await w.state()).lastError.code, 'limit');
  assert.equal((await w.report()).trigger, 'manual', 'the report the member asked for stays');
  w.cleanup();
});

// ---- telling the member ----

test('push: the member’s own devices are told when the review is stored, with the number of changes', async () => {
  const w = await world();
  await w.ada('/api/push/subscriptions', device('ada-phone'));
  await w.bob('/api/push/subscriptions', device('bob-phone'));
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  w.push.calls.length = 0;
  await w.tick('2026-11-08T09:00:00Z');
  assert.deepEqual(w.push.calls.map((c) => [c.to.endpoint, c.msg]), [[
    'https://fcm.googleapis.com/fcm/send/ada-phone',
    { title: 'Ton bilan de la semaine est prêt', body: '2 changements proposés pour ton programme', url: '/?review=1', tag: 'review' },
  ]]);
  // one change, then none
  await w.session('2026-11-11', { finishedAt: at('2026-11-11T18:00:00Z') });
  w.answerWith(() => ({ ...ANSWER(w.wid), suggestions: ANSWER(w.wid).suggestions.slice(0, 1) }));
  w.push.calls.length = 0;
  await w.tick('2026-11-15T09:00:00Z');
  assert.equal(w.push.calls[0].msg.body, '1 changement proposé pour ton programme');
  await w.session('2026-11-18', { finishedAt: at('2026-11-18T18:00:00Z') });
  w.answerWith(() => ({ ...ANSWER(w.wid), suggestions: [] }));
  w.push.calls.length = 0;
  await w.tick('2026-11-22T09:00:00Z');
  assert.equal(w.push.calls[0].msg.body, 'Rien à changer cette semaine');
  w.cleanup();
});

test('push: nothing when the member turned the review notification off, nothing for a failed review or one they asked for', async () => {
  const w = await world();
  await w.ada('/api/push/subscriptions', device('ada-phone'));
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  w.push.calls.length = 0;
  assert.equal((await w.ada('/api/ai/analysis?date=2026-11-06', post({}))).status, 200);
  assert.equal(w.push.calls.length, 0, 'a manual analysis');
  const prefs = await w.ada('/api/settings', put({ notifications: { sessions: 'all', likes: true, review: false } }));
  assert.deepEqual(prefs.body.notifications, { sessions: 'all', likes: true, review: false });
  await w.tick('2026-11-08T09:00:00Z');
  assert.equal((await w.report()).trigger, 'auto');
  assert.equal(w.push.calls.length, 0);
  // back on, but the review fails
  await w.ada('/api/settings', put({ notifications: { sessions: 'all', likes: true, review: true } }));
  await w.session('2026-11-11', { finishedAt: at('2026-11-11T18:00:00Z') });
  w.answerWith(() => { throw new AiFailure('bad_key'); });
  w.push.calls.length = 0;
  await w.tick('2026-11-15T09:00:00Z');
  assert.equal(w.push.calls.length, 0);
  assert.equal((await w.ada('/api/settings', put({ notifications: { sessions: 'all', likes: true, review: 'yes' } }))).status, 400);
  w.cleanup();
});

test('bootstrap carries the stored report in three facts for the home card', async () => {
  const w = await world();
  assert.equal((await w.ada('/api/bootstrap')).body.aiReview, null);
  await w.mode({ mode: 'fixed', weekday: 6, hour: 9 });
  await w.session('2026-11-04', { finishedAt: at('2026-11-04T18:00:00Z') });
  await w.tick('2026-11-08T09:00:00Z');
  const createdAt = at('2026-11-08T09:00:00Z');
  assert.deepEqual((await w.ada('/api/bootstrap')).body.aiReview, { createdAt, pending: 2, trigger: 'auto' });
  assert.equal((await w.bob('/api/bootstrap')).body.aiReview, null);
  const done = await w.ada('/api/ai/analysis/suggestions', post({ action: 'apply', createdAt }));
  assert.deepEqual(done.body.outdated, []);
  assert.deepEqual((await w.ada('/api/bootstrap')).body.aiReview, { createdAt, pending: 0, trigger: 'auto' });
  assert.deepEqual((await w.ada('/api/bootstrap')).body.schedule, [w.wid, null, w.wid, null, w.wid, null, null], 'applied by the member’s tap only');
  w.setClock(createdAt + HOUR);
  assert.equal((await w.ada('/api/ai/analysis?date=2026-11-08', post({}))).status, 200);
  assert.equal((await w.ada('/api/bootstrap')).body.aiReview.trigger, 'manual');
  const off = setup({ ai: null });
  assert.equal((await off.json('/api/bootstrap')).body.aiReview, null);
  off.cleanup();
  w.cleanup();
});
