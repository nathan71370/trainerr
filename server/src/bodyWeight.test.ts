import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.ts';
import { bodyWeightAt, cleanBodyKg, deleteBodyWeight, latestBodyWeights, listBodyWeights, recordBodyWeight } from './bodyWeight.ts';
import { DEL, put, setup, setupMembers } from './testHelpers.ts';

test('cleanBodyKg keeps one decimal and refuses what is not a body weight', () => {
  assert.equal(cleanBodyKg(72.44), 72.4);
  assert.equal(cleanBodyKg(72.45), 72.5);
  assert.equal(cleanBodyKg(20), 20);
  assert.equal(cleanBodyKg(400), 400);
  for (const v of [19.9, 400.1, NaN, Infinity, '72', null, undefined]) assert.equal(cleanBodyKg(v), undefined, String(v));
});

test('recordBodyWeight: one value per day; manual wins over an import, an import replaces an import', () => {
  const db = openDb(':memory:');
  assert.equal(recordBodyWeight(db, 1, '2026-11-02', 71.26, 'scale', 1000), true);
  assert.deepEqual(listBodyWeights(db, 1), [{ date: '2026-11-02', kg: 71.3, source: 'scale' }]);
  // an import replaces an import
  assert.equal(recordBodyWeight(db, 1, '2026-11-02', 71.1, 'scale', 2000), true);
  assert.deepEqual(listBodyWeights(db, 1), [{ date: '2026-11-02', kg: 71.1, source: 'scale' }]);
  // manual replaces anything
  assert.equal(recordBodyWeight(db, 1, '2026-11-02', 70.8, 'manual', 3000), true);
  assert.deepEqual(listBodyWeights(db, 1), [{ date: '2026-11-02', kg: 70.8, source: 'manual' }]);
  // an import never replaces a value typed by the member
  assert.equal(recordBodyWeight(db, 1, '2026-11-02', 75, 'scale', 4000), false);
  assert.deepEqual(listBodyWeights(db, 1), [{ date: '2026-11-02', kg: 70.8, source: 'manual' }]);
  // manual replaces manual
  assert.equal(recordBodyWeight(db, 1, '2026-11-02', 70.5, 'manual', 5000), true);
  assert.equal(listBodyWeights(db, 1)[0].kg, 70.5);
  // another day is another row, whatever the source
  assert.equal(recordBodyWeight(db, 1, '2026-11-03', 70.9, 'scale', 6000), true);
  assert.deepEqual(listBodyWeights(db, 1).map((w) => w.date), ['2026-11-02', '2026-11-03']);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM body_weights').get() as { n: number }).n, 2);
});

test('recordBodyWeight refuses an invalid date, weight or source', () => {
  const db = openDb(':memory:');
  assert.throws(() => recordBodyWeight(db, 1, '2026-02-30', 70, 'manual'), RangeError);
  assert.throws(() => recordBodyWeight(db, 1, 'today', 70, 'manual'), RangeError);
  assert.throws(() => recordBodyWeight(db, 1, '2026-11-02', 12, 'manual'), RangeError);
  assert.throws(() => recordBodyWeight(db, 1, '2026-11-02', 500, 'manual'), RangeError);
  assert.throws(() => recordBodyWeight(db, 1, '2026-11-02', 70, '  '), RangeError);
  assert.deepEqual(listBodyWeights(db, 1), []);
});

test('lists by range (oldest first), newest first with a limit, and deletes', () => {
  const db = openDb(':memory:');
  for (const [d, kg] of [['2026-10-01', 72], ['2026-10-15', 71.5], ['2026-11-01', 71]] as const) recordBodyWeight(db, 1, d, kg, 'manual', 1);
  assert.deepEqual(listBodyWeights(db, 1, { from: '2026-10-02', to: '2026-11-01' }).map((w) => w.kg), [71.5, 71]);
  assert.deepEqual(listBodyWeights(db, 1, { to: '2026-10-15' }).map((w) => w.kg), [72, 71.5]);
  assert.deepEqual(latestBodyWeights(db, 1, 2).map((w) => w.date), ['2026-11-01', '2026-10-15']);
  assert.equal(deleteBodyWeight(db, 1, '2026-10-15'), true);
  assert.equal(deleteBodyWeight(db, 1, '2026-10-15'), false);
  assert.deepEqual(listBodyWeights(db, 1).map((w) => w.date), ['2026-10-01', '2026-11-01']);
});

test('bodyWeightAt: the latest value on or before the day, else the earliest after, else nothing', () => {
  const list = [{ date: '2026-10-01', kg: 72 }, { date: '2026-10-15', kg: 71.5 }, { date: '2026-11-01', kg: 71 }];
  assert.equal(bodyWeightAt(list, '2026-10-01'), 72);
  assert.equal(bodyWeightAt(list, '2026-10-14'), 72);
  assert.equal(bodyWeightAt(list, '2026-10-15'), 71.5);
  assert.equal(bodyWeightAt(list, '2026-12-25'), 71);
  assert.equal(bodyWeightAt(list, '2026-09-01'), 72, 'nothing before: the earliest after');
  assert.equal(bodyWeightAt([], '2026-10-01'), null);
});

test('routes: note, correct, list and delete a body weight; the latest one is in the bootstrap', async () => {
  const { json, cleanup } = setup();
  assert.equal((await json('/api/bootstrap?date=2026-11-06')).body.bodyWeight, null);
  let r = await json('/api/body-weights/2026-11-04', put({ kg: 72.46 }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { date: '2026-11-04', kg: 72.5, source: 'manual' });
  await json('/api/body-weights/2026-11-06', put({ kg: 72 }));
  await json('/api/body-weights/2026-10-20', put({ kg: 73.1 }));
  assert.deepEqual((await json('/api/bootstrap?date=2026-11-06')).body.bodyWeight, { date: '2026-11-06', kg: 72 });
  // corrected: still one value that day
  r = await json('/api/body-weights/2026-11-06', put({ kg: 71.8 }));
  assert.equal(r.body.kg, 71.8);
  r = await json('/api/body-weights');
  assert.deepEqual(r.body, [
    { date: '2026-10-20', kg: 73.1, source: 'manual' },
    { date: '2026-11-04', kg: 72.5, source: 'manual' },
    { date: '2026-11-06', kg: 71.8, source: 'manual' },
  ]);
  assert.deepEqual((await json('/api/body-weights?from=2026-11-01&to=2026-11-05')).body.map((w: { date: string }) => w.date), ['2026-11-04']);
  // refused: out of range, not a number, wrong dates
  for (const kg of [19, 401, '72', null]) assert.equal((await json('/api/body-weights/2026-11-05', put({ kg }))).status, 400, String(kg));
  assert.equal((await json('/api/body-weights/2026-13-01', put({ kg: 70 }))).status, 400);
  assert.equal((await json('/api/body-weights?from=yesterday')).status, 400);
  assert.equal((await json('/api/body-weights?from=2026-11-05&to=2026-11-01')).status, 400);
  assert.equal((await json('/api/body-weights')).body.length, 3, 'a refused request writes nothing');
  // deleted: the bootstrap falls back on the one before
  assert.equal((await json('/api/body-weights/2026-11-06', DEL)).status, 200);
  assert.equal((await json('/api/body-weights/2026-11-06', DEL)).status, 404);
  assert.deepEqual((await json('/api/bootstrap?date=2026-11-06')).body.bodyWeight, { date: '2026-11-04', kg: 72.5 });
  cleanup();
});

test('privacy: another member never reads, changes or deletes a body weight', async () => {
  const { as, cleanup } = setupMembers();
  // the admin takes over the local member and its seeded programme
  const ada = as('demo-a', { name: 'Ada', admin: true });
  const bob = as('demo-b', { name: 'Bob' });
  const adaId = (await ada('/api/bootstrap?date=2026-11-06')).body.me.id as number;
  await bob('/api/bootstrap?date=2026-11-06');
  await ada('/api/body-weights/2026-11-05', put({ kg: 61.7 }));
  // a session, so that the feed, the member page and the stats have something to show
  const boot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const w = boot.workouts[0];
  const saved = await ada('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ workoutId: w.id, date: '2026-11-06', startedAt: Date.parse('2026-11-06T17:00:00Z'), finishedAt: Date.parse('2026-11-06T17:30:00Z'), sets: [{ exerciseId: w.items[0].exerciseId, setIndex: 0, reps: 5, seconds: null, weight: null }] }),
  });
  assert.equal(saved.status, 201);

  // Bob's own routes only ever see Bob's values
  assert.deepEqual((await bob('/api/body-weights')).body, []);
  assert.equal((await bob('/api/bootstrap?date=2026-11-06')).body.bodyWeight, null);
  assert.equal((await bob('/api/body-weights/2026-11-05', DEL)).status, 404);
  await bob('/api/body-weights/2026-11-05', put({ kg: 88 }));
  assert.deepEqual((await ada('/api/body-weights')).body, [{ date: '2026-11-05', kg: 61.7, source: 'manual' }]);

  // nothing about Ada that Bob can open mentions it
  const seen = [
    await bob('/api/feed'),
    await bob('/api/members?date=2026-11-06'),
    await bob(`/api/members/${adaId}?date=2026-11-06`),
    await bob(`/api/members/${adaId}/stats?to=2026-11-06&date=2026-11-06`),
    await bob(`/api/members/${adaId}/stats?from=2026-10-01&to=2026-11-06&date=2026-11-06`),
    await bob(`/api/members/${adaId}/program`),
    await bob(`/api/sessions/${saved.body.id}`),
    await bob(`/api/members/${adaId}/program/copy`, { method: 'POST' }),
  ];
  for (const r of seen) {
    assert.equal(r.status < 300, true);
    const text = JSON.stringify(r.body);
    assert.equal(text.includes('61.7'), false, text.slice(0, 120));
    assert.equal(/bodyWeight|bodyKg|bodyLoad|body_weights/.test(text), false, text.slice(0, 120));
  }
  // while Ada's own stats do carry it
  const own = await ada('/api/stats?to=2026-11-06&date=2026-11-06');
  assert.equal(own.status, 200);
  assert.equal(/"bodyLoad":true/.test(JSON.stringify(own.body)), true, 'the first exercise of the seeded programme is the pull-up');
  assert.equal(JSON.stringify(own.body).includes('"bodyKg":61.7'), true);
  cleanup();
});

test('recordBodyWeight: manual beats renpho beats any other import', () => {
  const db = openDb(':memory:');
  const day = '2026-11-02';
  const kgOf = () => listBodyWeights(db, 1)[0];
  assert.equal(recordBodyWeight(db, 1, day, 71, 'google-health', 1), true);
  // renpho replaces google-health
  assert.equal(recordBodyWeight(db, 1, day, 70.5, 'renpho', 2), true);
  assert.deepEqual(kgOf(), { date: day, kg: 70.5, source: 'renpho' });
  // google-health does not replace renpho
  assert.equal(recordBodyWeight(db, 1, day, 72, 'google-health', 3), false);
  assert.deepEqual(kgOf(), { date: day, kg: 70.5, source: 'renpho' });
  // renpho replaces renpho
  assert.equal(recordBodyWeight(db, 1, day, 70.2, 'renpho', 4), true);
  // manual replaces renpho
  assert.equal(recordBodyWeight(db, 1, day, 70, 'manual', 5), true);
  assert.deepEqual(kgOf(), { date: day, kg: 70, source: 'manual' });
  // renpho does not replace manual
  assert.equal(recordBodyWeight(db, 1, day, 69, 'renpho', 6), false);
  assert.deepEqual(kgOf(), { date: day, kg: 70, source: 'manual' });
});
