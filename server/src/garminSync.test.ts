import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getUserSetting, openDb } from './db.ts';
import { LOCAL_USER_ID } from './users.ts';
import { createApp } from './app.ts';
import { createGarminSync, type BridgeReply, type GarminBridge } from './garminSync.ts';

type Cmd = Record<string, any>;

/** Fake Garmin: records every command received and answers like the Python bridge. */
function fakeBridge(custom?: (cmd: Cmd, calls: Cmd[]) => BridgeReply | undefined | Promise<BridgeReply | undefined>) {
  const calls: Cmd[] = [];
  let nextId = 100;
  const state = { opened: 0, closed: 0 };
  const bridge: GarminBridge = {
    available: true,
    async open() {
      state.opened += 1;
      return {
        async send(cmd: Cmd) {
          calls.push(cmd);
          const forced = await custom?.(cmd, calls);
          if (forced) return forced;
          if (cmd.cmd === 'login' || cmd.cmd === 'mfa') return { ok: true, name: 'Alex' };
          if (cmd.cmd === 'activity') return { ok: true, activityId: String(nextId++), adopted: false };
          if (cmd.cmd === 'sets') return { ok: true, active: cmd.payload.exerciseSets.filter((s: Cmd) => s.setType === 'ACTIVE').length };
          return { ok: true };
        },
        async close() {
          state.closed += 1;
        },
      };
    },
  };
  return { bridge, calls, state };
}

function setup(custom?: Parameters<typeof fakeBridge>[0]) {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  const fake = fakeBridge(custom);
  const garmin = createGarminSync({ db, bridge: fake.bridge, userId: LOCAL_USER_ID, timeZone: 'Europe/Paris' });
  const app = createApp({ db, mediaDir, garmin: () => garmin, now: () => Date.parse('2026-12-02T19:00:00Z') });
  const json = async (path: string, init: RequestInit = {}) => {
    const res = await app.request(path, { ...init, headers: { 'content-type': 'application/json', host: 'trainerr.test', ...(init.headers ?? {}) } });
    return { status: res.status, body: await res.json() };
  };
  const dips = (db.prepare("SELECT id FROM exercises WHERE name = 'Dips'").get() as { id: number }).id;
  const b = (db.prepare("SELECT id FROM workouts WHERE name = 'Séance B'").get() as { id: number }).id;
  /** past session, written straight to the database like the existing history */
  const past = (day: string, hour = 18) => {
    const startedAt = Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
    const id = Number(db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, 'Séance B', ?, ?, ?, 70)").run(b, day, startedAt, startedAt + 1_800_000).lastInsertRowid);
    const ins = db.prepare("INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, ?, 'Dips', ?, ?, NULL, NULL)");
    [10, 8].forEach((reps, i) => ins.run(id, dips, i, reps));
    return id;
  };
  const links = () => db.prepare('SELECT id, garmin_activity_id AS activity, garmin_sets_ok AS ok FROM sessions ORDER BY started_at').all().map((r) => ({ ...r }));
  return { db, json, garmin, past, links, dips, b, ...fake, cleanup: () => rmSync(mediaDir, { recursive: true, force: true }) };
}

test('without a connected Garmin account, nothing is sent', async () => {
  const t = setup();
  t.past('2026-11-09');
  assert.equal(t.garmin.start(), false);
  await t.garmin.idle();
  assert.equal(t.state.opened, 0);
  const { body } = await t.json('/api/garmin');
  assert.deepEqual(body, { available: true, connected: false, name: null, needsMfa: false, total: 1, sent: 0, pending: 1, running: false, progress: null, error: null });
  assert.equal((await t.json('/api/garmin/sync', { method: 'POST' })).status, 409);
  t.cleanup();
});

test('the login only keeps the account name, never the password', async () => {
  const t = setup();
  const { status, body } = await t.json('/api/garmin/login', { method: 'POST', body: JSON.stringify({ email: 'me@example.com', password: 'secret-test' }) });
  assert.equal(status, 200);
  assert.equal(body.connected, true);
  assert.equal(body.name, 'Alex');
  assert.deepEqual(t.calls, [{ cmd: 'login', email: 'me@example.com', password: 'secret-test' }]);
  assert.equal(t.state.closed, 1);
  const stored = JSON.stringify(t.db.prepare('SELECT key, value FROM settings').all());
  assert.equal(stored.includes('secret-test'), false);
  assert.equal(stored.includes('me@example.com'), false);
  assert.equal((await t.json('/api/garmin/login', { method: 'POST', body: JSON.stringify({ email: '', password: '' }) })).status, 400);
  t.cleanup();
});

test('with two-factor authentication, the code completes the login that was started', async () => {
  const t = setup((cmd) => (cmd.cmd === 'login' ? { ok: true, needsMfa: true, state: { cookies: 'abc' } } : undefined));
  const first = (await t.json('/api/garmin/login', { method: 'POST', body: JSON.stringify({ email: 'me@example.com', password: 'secret-test' }) })).body;
  assert.equal(first.connected, false);
  assert.equal(first.needsMfa, true);
  const done = (await t.json('/api/garmin/mfa', { method: 'POST', body: JSON.stringify({ code: ' 123456 ' }) })).body;
  assert.equal(done.connected, true);
  assert.equal(done.needsMfa, false);
  assert.deepEqual(t.calls[1], { cmd: 'mfa', state: { cookies: 'abc' }, code: '123456' });
  // the pending state is only used once
  assert.equal((await t.json('/api/garmin/mfa', { method: 'POST', body: JSON.stringify({ code: '123456' }) })).status, 409);
  t.cleanup();
});

test('a wrong password leaves the account disconnected, with the message from Garmin', async () => {
  const t = setup((cmd) => (cmd.cmd === 'login' ? { ok: false, error: 'identifiants refusés', kind: 'auth' } : undefined));
  const { status, body } = await t.json('/api/garmin/login', { method: 'POST', body: JSON.stringify({ email: 'a@example.com', password: 'x' }) });
  assert.equal(status, 502);
  assert.equal(body.error, 'identifiants refusés');
  assert.equal((await t.json('/api/garmin')).body.connected, false);
  t.cleanup();
});

async function connect(t: ReturnType<typeof setup>) {
  await t.json('/api/garmin/login', { method: 'POST', body: JSON.stringify({ email: 'me@example.com', password: 'secret-test' }) });
  t.calls.length = 0;
}

test('the history goes in one run, oldest to newest, and each session keeps its Garmin activity', async () => {
  const t = setup();
  const s2 = t.past('2026-11-10');
  const s1 = t.past('2026-11-09');
  const s3 = t.past('2026-12-02', 17);
  await connect(t);
  const { status, body } = await t.json('/api/garmin/sync', { method: 'POST' });
  assert.equal(status, 202);
  assert.equal(body.running, true);
  await t.garmin.idle();

  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity', 'sets', 'activity', 'sets', 'activity', 'sets']);
  assert.equal(t.state.opened, 2, 'une seule session Garmin pour tout le lot, après celle de la connexion');
  assert.deepEqual(t.links(), [
    { id: s1, activity: '100', ok: 1 },
    { id: s2, activity: '101', ok: 1 },
    { id: s3, activity: '102', ok: 1 },
  ]);
  const last = t.calls[4];
  assert.deepEqual(last.match, { date: '2026-12-02', startLocal: '2026-12-02T18:00:00', typeKey: 'strength_training' });
  assert.equal(last.payload.summaryDTO.startTimeLocal, '2026-12-02T18:00:00.000');
  assert.equal(last.payload.summaryDTO.duration, 1800);
  assert.equal(last.payload.activityName, 'Séance B : Poussée');
  assert.equal(t.calls[5].activityId, '102');
  assert.deepEqual(t.calls[5].payload.exerciseSets.filter((s: Cmd) => s.setType === 'ACTIVE').map((s: Cmd) => s.repetitionCount), [10, 8]);

  const after = (await t.json('/api/garmin')).body;
  assert.deepEqual({ sent: after.sent, pending: after.pending, running: after.running, error: after.error }, { sent: 3, pending: 0, running: false, error: null });
  t.cleanup();
});

test('running the import again sends nothing: no duplicate possible', async () => {
  const t = setup();
  t.past('2026-11-09');
  t.past('2026-11-10');
  await connect(t);
  t.garmin.start();
  await t.garmin.idle();
  t.calls.length = 0;
  const opened = t.state.opened;
  await t.json('/api/garmin/sync', { method: 'POST' });
  await t.garmin.idle();
  await t.json('/api/garmin/sync', { method: 'POST' });
  await t.garmin.idle();
  assert.deepEqual(t.calls, []);
  assert.equal(t.state.opened, opened, 'Garmin n est même pas contacté');
  t.cleanup();
});

test('two import requests at the same time make a single upload', async () => {
  const t = setup();
  t.past('2026-11-09');
  t.past('2026-11-10');
  await connect(t);
  const [a, b] = await Promise.all([t.json('/api/garmin/sync', { method: 'POST' }), t.json('/api/garmin/sync', { method: 'POST' })]);
  assert.equal(a.status, 202);
  assert.equal(b.status, 202);
  t.garmin.start();
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity', 'sets', 'activity', 'sets']);
  t.cleanup();
});

test('if Garmin refuses the sets, the import stops there and resumes without recreating the activity', async () => {
  let refuse = true;
  const t = setup((cmd, calls) => (cmd.cmd === 'sets' && refuse && calls.filter((c) => c.cmd === 'sets').length === 2 ? { ok: false, error: 'HTTP 400', kind: 'other' } : undefined));
  const s1 = t.past('2026-11-09');
  const s2 = t.past('2026-11-10');
  const s3 = t.past('2026-11-12');
  await connect(t);
  t.garmin.start();
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity', 'sets', 'activity', 'sets'], 'la troisième séance n est pas tentée');
  assert.deepEqual(t.links(), [
    { id: s1, activity: '100', ok: 1 },
    { id: s2, activity: '101', ok: 0 },
    { id: s3, activity: null, ok: 0 },
  ]);
  const st = (await t.json('/api/garmin')).body;
  assert.deepEqual({ sent: st.sent, pending: st.pending }, { sent: 1, pending: 2 });
  assert.match(st.error, /HTTP 400/);
  assert.match(st.error, /2026-11-10/, 'le message dit quelle séance a bloqué');

  refuse = false;
  t.calls.length = 0;
  t.garmin.start();
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => [c.cmd, c.activityId ?? null]), [['sets', '101'], ['activity', null], ['sets', '102']]);
  assert.equal((await t.json('/api/garmin')).body.error, null);
  t.cleanup();
});

test('sets that Garmin did not all keep count as a failure', async () => {
  const t = setup((cmd) => (cmd.cmd === 'sets' ? { ok: true, active: 1 } : undefined));
  const s1 = t.past('2026-11-09');
  await connect(t);
  t.garmin.start();
  await t.garmin.idle();
  assert.deepEqual(t.links(), [{ id: s1, activity: '100', ok: 0 }]);
  assert.match((await t.json('/api/garmin')).body.error, /1 série sur 2/);
  t.cleanup();
});

test('a finished session goes to Garmin alone, without dragging the history along', async () => {
  const t = setup();
  const old = t.past('2026-11-09');
  await connect(t);
  const sets = [{ exerciseId: t.dips, setIndex: 0, reps: 9, seconds: null, weight: null, doneAt: Date.parse('2026-12-02T18:10:00Z') }];
  const { body } = await t.json('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ workoutId: t.b, date: '2026-12-02', startedAt: Date.parse('2026-12-02T18:00:00Z'), finishedAt: Date.parse('2026-12-02T18:30:00Z'), sets }),
  });
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity', 'sets']);
  assert.equal(t.calls[1].payload.exerciseSets[0].startTime, '2026-12-02T18:09:33.0');
  assert.deepEqual(t.links(), [
    { id: old, activity: null, ok: 0 },
    { id: body.id, activity: '100', ok: 1 },
  ]);
  t.cleanup();
});

test('a session finished during an import waits for its turn instead of being forgotten', async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  const t = setup(async (cmd, calls) => {
    if (cmd.cmd === 'activity' && calls.filter((c) => c.cmd === 'activity').length === 1) await gate;
    return undefined;
  });
  t.past('2026-11-09');
  await connect(t);
  t.garmin.start();
  const later = t.past('2026-11-20');
  assert.equal(t.garmin.start([later]), true);
  release();
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity', 'sets', 'activity', 'sets']);
  assert.equal(t.links().every((l) => l.ok === 1), true);
  t.cleanup();
});

test('a refused token disconnects and asks to log in again', async () => {
  const t = setup((cmd) => (cmd.cmd === 'activity' ? { ok: false, error: 'jeton expiré', kind: 'auth' } : undefined));
  t.past('2026-11-09');
  await connect(t);
  t.garmin.start();
  await t.garmin.idle();
  const st = (await t.json('/api/garmin')).body;
  assert.equal(st.connected, false);
  assert.match(st.error, /reconnecte/i);
  t.cleanup();
});

test('logging out erases the token but keeps the links already made', async () => {
  const t = setup();
  const s1 = t.past('2026-11-09');
  await connect(t);
  t.garmin.start();
  await t.garmin.idle();
  t.calls.length = 0;
  const { body } = await t.json('/api/garmin', { method: 'DELETE' });
  assert.equal(body.connected, false);
  assert.deepEqual(t.calls, [{ cmd: 'logout' }]);
  assert.deepEqual(t.links(), [{ id: s1, activity: '100', ok: 1 }]);
  t.cleanup();
});

test('without the Garmin bridge installed, the screen knows it and nothing is attempted', async () => {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  const garmin = createGarminSync({ db, bridge: { available: false, open: () => Promise.reject(new Error('absent')) }, userId: LOCAL_USER_ID });
  const app = createApp({ db, mediaDir, garmin: () => garmin });
  const res = await app.request('/api/garmin', { headers: { host: 'trainerr.test' } });
  assert.equal((await res.json()).available, false);
  const login = await app.request('/api/garmin/login', { method: 'POST', body: JSON.stringify({ email: 'a@example.com', password: 'x' }), headers: { 'content-type': 'application/json', host: 'trainerr.test' } });
  assert.equal(login.status, 409);
  rmSync(mediaDir, { recursive: true, force: true });
});

/** Two members on one database, each with its own sync and its own fake Garmin. */
function twoMembers() {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'b', 'Bea', 0, 1)").run();
  const fakeA = fakeBridge();
  // the unique index on the Garmin activity id is global: the two accounts hand out different ids
  const fakeB = fakeBridge((cmd) => (cmd.cmd === 'activity' ? { ok: true, activityId: '900', adopted: false } : undefined));
  const a = createGarminSync({ db, bridge: fakeA.bridge, userId: 1, timeZone: 'Europe/Paris' });
  const b = createGarminSync({ db, bridge: fakeB.bridge, userId: 2, timeZone: 'Europe/Paris' });
  const ins = db.prepare("INSERT INTO sessions (user_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, ?, '2026-11-09', ?, ?, 10)");
  const sessionA = Number(ins.run(1, 'Séance A', 1_000, 2_000).lastInsertRowid);
  const sessionB = Number(ins.run(2, 'Séance B', 3_000, 4_000).lastInsertRowid);
  return { db, a, b, fakeA, fakeB, sessionA, sessionB };
}

test('a member\'s sync never sends another member\'s sessions', async () => {
  const t = twoMembers();
  await t.a.login('a@example.com', 'x');
  await t.b.login('b@example.com', 'x');
  t.fakeA.calls.length = 0;
  t.fakeB.calls.length = 0;
  t.a.start();
  t.b.start();
  await Promise.all([t.a.idle(), t.b.idle()]);
  const created = (calls: Cmd[]) => calls.filter((c) => c.cmd === 'activity');
  assert.equal(created(t.fakeA.calls).length, 1);
  assert.equal(created(t.fakeB.calls).length, 1);
  assert.match(created(t.fakeA.calls)[0].payload.activityName, /A/);
  assert.match(created(t.fakeB.calls)[0].payload.activityName, /B/);
  const link = (id: number) => (t.db.prepare('SELECT garmin_activity_id AS a FROM sessions WHERE id = ?').get(id) as { a: string | null }).a;
  assert.notEqual(link(t.sessionA), null);
  assert.notEqual(link(t.sessionB), null);
  // asking for the other member's session by id sends nothing
  t.fakeA.calls.length = 0;
  t.a.start([t.sessionB]);
  await t.a.idle();
  assert.equal(t.fakeA.calls.length, 0);
});

test('status counts only the member\'s sessions, and the link is the member\'s own', async () => {
  const t = twoMembers();
  t.db.prepare("INSERT INTO sessions (user_id, workout_name, local_date, started_at, finished_at, xp) VALUES (2, 'Séance B', '2026-11-10', 5000, 6000, 10)").run();
  assert.equal(t.a.status().total, 1);
  assert.equal(t.b.status().total, 2);
  await t.b.login('b@example.com', 'x');
  assert.equal(t.b.status().connected, true);
  assert.equal(t.a.status().connected, false);
  assert.equal(getUserSetting(t.db, 2, 'garmin:name'), 'Alex');
  assert.equal(getUserSetting(t.db, 1, 'garmin:name'), undefined);
  await t.b.logout();
  assert.equal(getUserSetting(t.db, 2, 'garmin:name'), undefined);
});

test('a catalogue exercise without a Garmin pair is sent as TOTAL_BODY, whatever its figure', async () => {
  const t = setup();
  const id = Number(t.db.prepare("INSERT INTO exercises (name, anim, builtin, created_at, slug, garmin_category, garmin_name) VALUES ('Développé couché', 'incline-press', 1, 0, 'bench-press-test', NULL, NULL)").run().lastInsertRowid);
  const session = t.past('2026-11-09');
  t.db.prepare('UPDATE session_sets SET exercise_id = ? WHERE session_id = ?').run(id, session);
  await connect(t);
  await t.json('/api/garmin/sync', { method: 'POST' });
  await t.garmin.idle();
  const sets = t.calls.find((c) => c.cmd === 'sets')!.payload.exerciseSets.filter((x: Cmd) => x.setType === 'ACTIVE');
  assert.ok(sets.length > 0);
  for (const x of sets) assert.deepEqual(x.exercises, [{ category: 'TOTAL_BODY', name: null, probability: 100 }]);
  t.cleanup();
});

test('a deleted exercise keeps the name fallback', async () => {
  const t = setup();
  const session = t.past('2026-11-09');
  t.db.prepare('UPDATE session_sets SET exercise_id = NULL WHERE session_id = ?').run(session);
  await connect(t);
  await t.json('/api/garmin/sync', { method: 'POST' });
  await t.garmin.idle();
  const sets = t.calls.find((c) => c.cmd === 'sets')!.payload.exerciseSets.filter((x: Cmd) => x.setType === 'ACTIVE');
  for (const x of sets) assert.deepEqual(x.exercises, [{ category: 'TRICEPS_EXTENSION', name: 'BODY_WEIGHT_DIP', probability: 100 }]);
  t.cleanup();
});

// ---- Pilates and the bike: an activity of their own kind, without sets ----
const bySlug = (t: ReturnType<typeof setup>, slug: string) => (t.db.prepare('SELECT id, name FROM exercises WHERE slug = ?').get(slug) as { id: number; name: string });
/** A finished session posted like the run screen does, its sets 5 minutes apart from 18:00. */
const postSession = (t: ReturnType<typeof setup>, sets: Record<string, unknown>[]) =>
  t.json('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({
      workoutId: t.b, date: '2026-12-02', startedAt: Date.parse('2026-12-02T18:00:00Z'), finishedAt: Date.parse('2026-12-02T18:40:00Z'),
      sets: sets.map((s, i) => ({ setIndex: i, reps: null, seconds: null, weight: null, doneAt: Date.parse('2026-12-02T18:00:00Z') + (i + 1) * 300_000, ...s })),
    }),
  });

test('a Pilates session becomes a Pilates activity, without sets', async () => {
  const t = setup();
  await connect(t);
  const footwork = bySlug(t, 'reformer-footwork-heels').id;
  const { status, body } = await postSession(t, [{ exerciseId: footwork, reps: 8, springs: 3 }, { exerciseId: footwork, reps: 8, springs: 3 }]);
  assert.equal(status, 201);
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity'], 'no sets: Garmin only keeps them on strength');
  assert.equal(t.calls[0].payload.activityTypeDTO.typeKey, 'pilates');
  assert.equal(t.calls[0].payload.summaryDTO.duration, 2400);
  assert.equal(t.calls[0].match.typeKey, 'pilates');
  assert.deepEqual(t.links(), [{ id: body.id, activity: '100', ok: 1 }]);
  const st = (await t.json('/api/garmin')).body;
  assert.deepEqual([st.total, st.sent, st.pending, st.error], [1, 1, 0, null]);
  // asking again sends nothing more
  t.calls.length = 0;
  t.garmin.start();
  await t.garmin.idle();
  assert.deepEqual(t.calls, []);
  t.cleanup();
});

test('a bike session becomes an indoor cycling activity', async () => {
  const t = setup();
  await connect(t);
  const bike = bySlug(t, 'exercise-bike').id;
  const { body } = await postSession(t, [{ exerciseId: bike, seconds: 1200 }]);
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity']);
  assert.equal(t.calls[0].payload.activityTypeDTO.typeKey, 'indoor_cycling');
  assert.equal(t.calls[0].match.typeKey, 'indoor_cycling');
  assert.deepEqual(t.links(), [{ id: body.id, activity: '100', ok: 1 }]);
  t.cleanup();
});

test('Pilates with some bike is a Pilates activity', async () => {
  const t = setup();
  await connect(t);
  await postSession(t, [{ exerciseId: bySlug(t, 'exercise-bike').id, seconds: 600 }, { exerciseId: bySlug(t, 'reformer-footwork-heels').id, reps: 8, springs: 3 }]);
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => [c.cmd, c.payload.activityTypeDTO.typeKey]), [['activity', 'pilates']]);
  t.cleanup();
});

test('a refused Pilates activity is kept for the next try', async () => {
  const t = setup((cmd) => (cmd.cmd === 'activity' ? { ok: false, error: 'refus', kind: 'other' } : undefined));
  await connect(t);
  const { body } = await postSession(t, [{ exerciseId: bySlug(t, 'reformer-footwork-heels').id, reps: 8, springs: 3 }]);
  await t.garmin.idle();
  assert.deepEqual(t.links(), [{ id: body.id, activity: null, ok: 0 }]);
  assert.equal((await t.json('/api/garmin')).body.pending, 1);
  t.cleanup();
});

test('a mixed session sends its strength sets only', async () => {
  const t = setup();
  await connect(t);
  const footwork = bySlug(t, 'reformer-footwork-heels').id;
  const bike = bySlug(t, 'exercise-bike').id;
  const { body } = await postSession(t, [
    { exerciseId: footwork, reps: 8, springs: 3 },
    { exerciseId: t.dips, reps: 10 },
    { exerciseId: footwork, reps: 8, springs: 2 },
    { exerciseId: t.dips, reps: 9 },
    { exerciseId: bike, seconds: 600 },
  ]);
  await t.garmin.idle();
  assert.deepEqual(t.calls.map((c) => c.cmd), ['activity', 'sets']);
  assert.equal(t.calls[0].payload.activityTypeDTO.typeKey, 'strength_training');
  // the activity is the whole session
  assert.equal(t.calls[0].payload.summaryDTO.duration, 2400);
  const active = t.calls[1].payload.exerciseSets.filter((s: Cmd) => s.setType === 'ACTIVE');
  assert.deepEqual(active.map((s: Cmd) => s.repetitionCount), [10, 9]);
  // Garmin keeping those 2 confirms the session
  assert.deepEqual(t.links(), [{ id: body.id, activity: '100', ok: 1 }]);
  const st = (await t.json('/api/garmin')).body;
  assert.deepEqual([st.total, st.sent, st.pending, st.error], [1, 1, 0, null]);
  t.cleanup();
});
