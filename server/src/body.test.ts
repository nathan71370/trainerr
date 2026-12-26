import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.ts';
import { saveMeasures, type BodyMeasure } from './bodyMeasures.ts';
import { recordBodyWeight } from './bodyWeight.ts';
import { addDays } from './weekly.ts';
import { bodySummary, changeOf, trendAt, trendLine, ZONE_GROUPS } from './body.ts';

type Db = ReturnType<typeof openDb>;

const dv = (date: string, value: number) => ({ date, value });

test('trendAt: under 3 values nothing, 3 their mean, values older than 7 days ignored', () => {
  assert.equal(trendAt([dv('2026-12-01', 70), dv('2026-12-02', 71)], '2026-12-02'), null);
  assert.equal(trendAt([dv('2026-12-01', 70), dv('2026-12-02', 71), dv('2026-12-03', 72)], '2026-12-03'), 71);
  const old = [dv('2026-12-01', 100), dv('2026-12-05', 70), dv('2026-12-06', 71), dv('2026-12-07', 72)];
  // 7 days ending the 7th = 1st to 7th: the 100 counts; ending the 8th = 2nd to 8th: it does not
  assert.equal(trendAt(old, '2026-12-07'), 78.25);
  assert.equal(trendAt(old, '2026-12-08'), 71);
  assert.equal(trendAt(old, '2026-12-11'), 71);
  assert.equal(trendAt(old, '2026-12-12'), null);
});

test('trendLine: one point per day that has a trend', () => {
  const values = [dv('2026-12-01', 70), dv('2026-12-02', 71), dv('2026-12-03', 72)];
  assert.deepEqual(trendLine(values, '2026-11-30', '2026-12-10'), [
    dv('2026-12-03', 71), dv('2026-12-04', 71), dv('2026-12-05', 71), dv('2026-12-06', 71), dv('2026-12-07', 71),
  ]);
});

test('changeOf: 13 days apart is null, 14 is the difference', () => {
  assert.equal(changeOf([dv('2026-12-01', 70), dv('2026-12-14', 71)]), null);
  assert.equal(changeOf([dv('2026-12-01', 70), dv('2026-12-02', 70.5), dv('2026-12-15', 71.2)]), 1.2);
  assert.equal(changeOf([dv('2026-12-01', 70)]), null);
  assert.equal(changeOf([]), null);
});

const measure = (date: string, extra: Partial<BodyMeasure> = {}): BodyMeasure => ({
  sourceId: `m-${date}`, measuredAt: Date.parse(`${date}T07:00:00Z`), date,
  weightKg: 70, fatPct: null, muscleKg: null, skeletalMuscleKg: null, waterPct: null, boneKg: null, visceral: null, bmrKcal: null, bodyAge: null,
  laMuscleKg: null, raMuscleKg: null, trunkMuscleKg: null, llMuscleKg: null, rlMuscleKg: null,
  laFatKg: null, raFatKg: null, trunkFatKg: null, llFatKg: null, rlFatKg: null,
  ...extra,
});
const save = (db: Db, uid: number, ms: BodyMeasure[]) => saveMeasures(db, uid, 'renpho', ms.map((measure) => ({ measure, raw: { birthday: 'secret' } })));
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

/** the id of a catalogue exercise of that muscle group */
const exOf = (db: Db, group: string) => (db.prepare('SELECT id FROM exercises WHERE muscle_group = ? AND builtin = 1 LIMIT 1').get(group) as { id: number }).id;
function addSets(db: Db, uid: number, date: string, exerciseId: number | null, n: number) {
  const start = Date.parse(`${date}T18:00:00Z`);
  const id = Number(db.prepare('INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (NULL, ?, ?, ?, ?, 0, ?)').run('W', date, start, start + 1000, uid).lastInsertRowid);
  for (let i = 0; i < n; i++) db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps) VALUES (?, ?, ?, ?, 5)').run(id, exerciseId, 'x', i);
}

test('weight comes from body_weights and shows history from before the scale', () => {
  const db = openDb(':memory:');
  for (const [i, d] of range('2026-11-01', 5).entries()) recordBodyWeight(db, 1, d, 80 + i, 'manual');
  const s = bodySummary(db, 1, { to: '2026-12-26' });
  assert.equal(s.from, '2026-11-01');
  assert.deepEqual(s.metrics.weight.values.map((v) => v.value), [80, 81, 82, 83, 84]);
  assert.equal(s.metrics.weight.trend[0].date, '2026-11-03');
  assert.equal(s.metrics.weight.latest, s.metrics.weight.trend.at(-1)?.value);
  assert.equal(s.metrics.fat.latest, null);
  assert.equal(s.lastMeasureAt, null);
  // an explicit period keeps the 6 days before it for its first trend
  const p = bodySummary(db, 1, { from: '2026-11-04', to: '2026-11-05' });
  assert.deepEqual(p.metrics.weight.values.map((v) => v.date), ['2026-11-04', '2026-11-05']);
  assert.deepEqual(p.metrics.weight.trend.map((v) => v.value), [81.5, 82]);
  db.close();
});

test('a classic-only history has zones []', () => {
  const db = openDb(':memory:');
  save(db, 1, range('2026-12-01', 5).map((d) => measure(d, { fatPct: 15, muscleKg: 50 })));
  const s = bodySummary(db, 1, { to: '2026-12-10' });
  assert.deepEqual(s.zones, []);
  assert.equal(s.metrics.fat.latest, 15);
  assert.equal(s.metrics.muscle.latest, 50);
  assert.equal(s.lastMeasureAt, Date.parse('2026-12-05T07:00:00Z'));
  db.close();
});

test('full-body sets count in the three zones, per Monday-to-Sunday week, empty weeks included', () => {
  const db = openDb(':memory:');
  save(db, 1, range('2026-12-01', 20).map((d) => measure(d, { laMuscleKg: 3, raMuscleKg: 3.2, trunkMuscleKg: 25, llMuscleKg: 9, rlMuscleKg: 9.1 })));
  addSets(db, 1, '2026-12-08', exOf(db, 'full-body'), 2);
  addSets(db, 1, '2026-12-09', exOf(db, 'biceps'), 3);
  addSets(db, 1, '2026-12-10', exOf(db, 'chest'), 4);
  addSets(db, 1, '2026-12-10', exOf(db, 'quadriceps'), 5);
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'sub-b', 'Bob', 0, 0)").run();
  addSets(db, 2, '2026-12-10', exOf(db, 'quadriceps'), 7); // another member
  const s = bodySummary(db, 1, { from: '2026-12-03', to: '2026-12-20' });
  assert.deepEqual(s.zones.map((z) => z.zone), ['arms', 'trunk', 'legs']);
  const weeks = (zone: string) => s.zones.find((z) => z.zone === zone)!.weeks.map((w) => [w.start, w.sets]);
  assert.deepEqual(weeks('arms'), [['2026-11-30', 0], ['2026-12-07', 5], ['2026-12-14', 0]]);
  assert.deepEqual(weeks('trunk'), [['2026-11-30', 0], ['2026-12-07', 6], ['2026-12-14', 0]]);
  assert.deepEqual(weeks('legs'), [['2026-11-30', 0], ['2026-12-07', 7], ['2026-12-14', 0]]);
  const arms = s.zones[0];
  assert.equal(arms.latestKg, 6.2);
  assert.deepEqual([arms.left, arms.right], [3, 3.2]);
  assert.deepEqual([s.zones[1].left, s.zones[1].right], [null, null]);
  assert.equal(arms.weeks[1].muscleKg, 6.2);
  assert.equal(s.uncountedSets, 0);
  assert.ok(ZONE_GROUPS.arms.includes('shoulders'));
  db.close();
});

test('a member-made exercise with no group, or a deleted one, is in uncountedSets', () => {
  const db = openDb(':memory:');
  save(db, 1, range('2026-12-01', 5).map((d) => measure(d, { trunkMuscleKg: 25 })));
  const own = Number(db.prepare("INSERT INTO exercises (name, created_at, user_id) VALUES ('Mine', 0, 1)").run().lastInsertRowid);
  addSets(db, 1, '2026-12-03', own, 3);
  addSets(db, 1, '2026-12-04', null, 2);
  addSets(db, 1, '2026-11-20', own, 9); // out of the period
  const s = bodySummary(db, 1, { from: '2026-12-01', to: '2026-12-07' });
  assert.equal(s.uncountedSets, 5);
  assert.deepEqual(s.zones.flatMap((z) => z.weeks.map((w) => w.sets)), [0, 0, 0, 0, 0, 0]);
  db.close();
});

test('arms is null when one arm is missing', () => {
  const db = openDb(':memory:');
  save(db, 1, range('2026-12-01', 5).map((d) => measure(d, { laMuscleKg: 3, trunkMuscleKg: 25 })));
  const s = bodySummary(db, 1, { to: '2026-12-10' });
  const arms = s.zones.find((z) => z.zone === 'arms')!;
  assert.equal(arms.latestKg, null);
  assert.deepEqual([arms.left, arms.right], [null, null]); // a side alone is not shown
  assert.ok(arms.weeks.every((w) => w.muscleKg === null));
  assert.equal(s.zones.find((z) => z.zone === 'trunk')!.latestKg, 25);
  db.close();
});

test('no measure at all: every metric empty, zones [], no throw', () => {
  const db = openDb(':memory:');
  const s = bodySummary(db, 1, { to: '2026-12-26' });
  assert.equal(s.from, '2026-12-26');
  for (const m of Object.values(s.metrics)) assert.deepEqual(m, { values: [], trend: [], latest: null, change: null });
  assert.deepEqual([s.zones, s.uncountedSets, s.lastMeasureAt], [[], 0, null]);
  db.close();
});

test('the summary never carries the raw column or personal fields', () => {
  const db = openDb(':memory:');
  save(db, 1, range('2026-12-01', 5).map((d) => measure(d, { fatPct: 15, trunkMuscleKg: 25 })));
  const text = JSON.stringify(bodySummary(db, 1, { to: '2026-12-10' }));
  assert.ok(!/secret|birthday|height|gender|mac/i.test(text));
  db.close();
});

test('sets cover whole weeks: a first week cut by from and a last week cut by to', () => {
  const db = openDb(':memory:');
  save(db, 1, range('2026-11-25', 30).map((d) => measure(d, { trunkMuscleKg: 25 })));
  const chest = exOf(db, 'chest');
  const own = Number(db.prepare("INSERT INTO exercises (name, created_at, user_id) VALUES ('Mine', 0, 1)").run().lastInsertRowid);
  addSets(db, 1, '2026-12-01', chest, 2); // Monday, before from
  addSets(db, 1, '2026-12-02', chest, 1); // Tuesday, before from
  addSets(db, 1, '2026-12-04', chest, 4); // Friday, inside
  addSets(db, 1, '2026-12-01', own, 3); // uncounted, before from
  addSets(db, 1, '2026-12-18', chest, 5); // Friday after to, same week as to
  addSets(db, 1, '2026-12-18', own, 1); // uncounted, after to
  addSets(db, 1, '2026-12-21', chest, 9); // next week: outside
  addSets(db, 1, '2026-11-27', own, 8); // previous week: outside
  const s = bodySummary(db, 1, { from: '2026-12-03', to: '2026-12-16' });
  const trunk = s.zones.find((z) => z.zone === 'trunk')!;
  assert.deepEqual(trunk.weeks.map((w) => [w.start, w.sets]), [['2026-11-30', 7], ['2026-12-07', 0], ['2026-12-14', 5]]);
  assert.equal(trunk.weeks[2].muscleKg, 25); // the trend at `to`
  assert.equal(s.uncountedSets, 4);
  db.close();
});

test('left and right come from the last measure that has them, and zones need one in the period', () => {
  const db = openDb(':memory:');
  save(db, 1, [
    measure('2026-12-01', { laMuscleKg: 3, raMuscleKg: 3.2, llMuscleKg: 9, rlMuscleKg: 9.1 }),
    measure('2026-12-02', { laMuscleKg: 3.1, raMuscleKg: 3.3, llMuscleKg: 9.2, rlMuscleKg: 9.3 }),
    measure('2026-12-03', { fatPct: 15 }), // a classic weigh-in after the segmental ones
  ]);
  const s = bodySummary(db, 1, { to: '2026-12-05' });
  const arms = s.zones.find((z) => z.zone === 'arms')!;
  assert.deepEqual([arms.left, arms.right], [3.1, 3.3]);
  const legs = s.zones.find((z) => z.zone === 'legs')!;
  assert.deepEqual([legs.left, legs.right], [9.2, 9.3]);
  // a zone measure only in the 6 days before the period is no zone data of the period
  assert.deepEqual(bodySummary(db, 1, { from: '2026-12-04', to: '2026-12-06' }).zones, []);
  db.close();
});

test('from absent with body measures but no body weight starts at the first measure', () => {
  const db = openDb(':memory:');
  save(db, 1, range('2026-12-05', 3).map((d) => measure(d, { fatPct: 15 })));
  const s = bodySummary(db, 1, { to: '2026-12-26' });
  assert.equal(s.from, '2026-12-05');
  assert.equal(s.metrics.fat.values.length, 3);
  db.close();
});
