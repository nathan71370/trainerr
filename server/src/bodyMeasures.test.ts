import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.ts';
import { RENPHO, countMeasures, dayMeasures, deleteMeasures, knownIds, measureOf, saveMeasures, withoutPersonal } from './bodyMeasures.ts';
import { listBodyWeights, recordBodyWeight } from './bodyWeight.ts';

const full = {
  id: '1234567890123456789',
  timeStamp: 1767600000, // 2026-01-05T08:00:00Z
  timeZone: 'CET',
  localCreatedAt: '2026-01-05 09:00:00',
  weight: 66.4,
  bodyfat: 18.2,
  sinew: 52,
  muscle: 46.1,
  smmMass: 31.5,
  water: 57.3,
  bone: 3.1,
  visfat: 6,
  bmr: 1620,
  bodyage: 31,
  laMuscleMass: 2.9,
  raMuscleMass: 3,
  tMuscleMass: 28.4,
  llMuscleMass: 9.1,
  rlMuscleMass: 9.2,
  laBodyFatMass: 0.7,
  raBodyFatMass: 0.8,
  tBodyFatMass: 6.5,
  llBodyFatMass: 2.1,
  rlBodyFatMass: 2.2,
};

test('a full 8-electrode row maps every column', () => {
  assert.deepEqual(measureOf(full), {
    sourceId: '1234567890123456789',
    measuredAt: 1767600000000,
    date: '2026-01-05',
    weightKg: 66.4,
    fatPct: 18.2,
    muscleKg: 52,
    skeletalMuscleKg: 31.5,
    waterPct: 57.3,
    boneKg: 3.1,
    visceral: 6,
    bmrKcal: 1620,
    bodyAge: 31,
    laMuscleKg: 2.9,
    raMuscleKg: 3,
    trunkMuscleKg: 28.4,
    llMuscleKg: 9.1,
    rlMuscleKg: 9.2,
    laFatKg: 0.7,
    raFatKg: 0.8,
    trunkFatKg: 6.5,
    llFatKg: 2.1,
    rlFatKg: 2.2,
  });
});

/** every field name a real row carries (plan, "Probe result"), with invented values */
const realRow = {
  id: '9876543210987654321',
  timeStamp: 1767686400,
  timeZone: 'CET',
  localCreatedAt: '2026-01-06 09:00:00',
  weight: 72.3,
  bodyfat: 19.4,
  sinew: 55.1,
  sinewRatio: 76.2,
  muscle: 44.8,
  smmMass: 32.4,
  water: 56.1,
  bone: 3.2,
  visfat: 7,
  bmr: 1680,
  bodyage: 33,
  bodyScore: 81,
  whr: 0.86,
  laMuscleMass: 3.1,
  raMuscleMass: 3.2,
  tMuscleMass: 27.9,
  llMuscleMass: 9.6,
  rlMuscleMass: 9.7,
  laBodyFatMass: 0.9,
  raBodyFatMass: 0.9,
  tBodyFatMass: 7.4,
  llBodyFatMass: 2.4,
  rlBodyFatMass: 2.5,
  birthday: '1990-01-01',
  height: 178,
  gender: 1,
  mac: 'AA:BB:CC:DD:EE:FF',
};

test('a row with the field names of a real account fills every column', () => {
  const m = measureOf(realRow);
  assert.ok(m);
  for (const [k, v] of Object.entries(m)) assert.notEqual(v, null, k);
  assert.equal(m.visceral, 7);
});

test('withoutPersonal drops birthday, height, gender, mac, measureAge and any name, email or phone key', () => {
  const kept = withoutPersonal({ ...realRow, measureAge: 36, userName: 'x', nickname: 'x', Email: 'member@example.com', phoneNumber: '0', accountName: 'x' });
  for (const k of ['birthday', 'height', 'gender', 'mac', 'measureAge', 'userName', 'nickname', 'Email', 'phoneNumber', 'accountName']) assert.ok(!(k in kept), k);
  assert.equal(kept.visfat, 7);
  assert.equal(kept.weight, 72.3);
  assert.equal(kept.id, realRow.id);
});

test('saveMeasures does not keep the personal fields in raw', () => {
  const db = openDb(':memory:');
  const measure = measureOf(realRow);
  assert.ok(measure);
  saveMeasures(db, 1, RENPHO, [{ measure, raw: realRow }]);
  const { raw } = db.prepare('SELECT raw FROM body_measures WHERE user_id = 1').get() as { raw: string };
  const stored = JSON.parse(raw) as Record<string, unknown>;
  for (const k of ['birthday', 'height', 'gender', 'mac']) assert.ok(!(k in stored), k);
  assert.equal(stored.visfat, 7);
});

test('a classic row leaves the zones null', () => {
  const m = measureOf({ id: '1', timeStamp: 1767600000, weight: 70, bodyfat: 20 });
  assert.ok(m);
  assert.equal(m.weightKg, 70);
  for (const k of ['laMuscleKg', 'raMuscleKg', 'trunkMuscleKg', 'llMuscleKg', 'rlMuscleKg', 'laFatKg', 'raFatKg', 'trunkFatKg', 'llFatKg', 'rlFatKg', 'muscleKg', 'skeletalMuscleKg'] as const) {
    assert.equal(m[k], null, k);
  }
});

test('strings are read as numbers, garbage is null', () => {
  const m = measureOf({ id: 42, timeStamp: '1767600000', weight: '70.5', bodyfat: 'abc', water: {}, bone: null, bmr: '', visfat: [] });
  assert.ok(m);
  assert.equal(m.sourceId, '42');
  assert.equal(m.measuredAt, 1767600000000);
  assert.equal(m.weightKg, 70.5);
  for (const k of ['fatPct', 'waterPct', 'boneKg', 'bmrKcal', 'visceral'] as const) assert.equal(m[k], null, k);
});

test('values outside the plausible range are null', () => {
  const m = measureOf({ id: '1', timeStamp: 1767600000, weight: 70, bodyfat: 80, water: 10, bone: 9, visfat: 0, bmr: 100, bodyage: 130, laMuscleMass: 50, laBodyFatMass: -1, tMuscleMass: 2, tBodyFatMass: 90 });
  assert.ok(m);
  for (const k of ['fatPct', 'waterPct', 'boneKg', 'visceral', 'bmrKcal', 'bodyAge', 'laMuscleKg', 'laFatKg', 'trunkMuscleKg', 'trunkFatKg'] as const) assert.equal(m[k], null, k);
});

test('no id, no time or no weight gives null', () => {
  assert.equal(measureOf({ timeStamp: 1767600000, weight: 70 }), null);
  assert.equal(measureOf({ id: '1', weight: 70 }), null);
  assert.equal(measureOf({ id: '1', timeStamp: 1767600000 }), null);
  assert.equal(measureOf({ id: '1', timeStamp: 1767600000, weight: 10 }), null);
  assert.equal(measureOf({ id: 1.5, timeStamp: 1767600000, weight: 70 }), null);
  assert.equal(measureOf({ id: '', timeStamp: 1767600000, weight: 70 }), null);
});

test('timeStamp in milliseconds is accepted', () => {
  assert.equal(measureOf({ id: '1', timeStamp: 1767600000000, weight: 70 })?.measuredAt, 1767600000000);
});

test('muscle in kg is sinew, never muscle', () => {
  const at = (extra: Record<string, unknown>) => measureOf({ id: '1', timeStamp: 1767600000, weight: 66, ...extra })?.muscleKg;
  assert.equal(at({ sinew: 52, muscle: 46.1 }), 52);
  assert.equal(at({ muscle: 46.1 }), null);
  assert.equal(at({ sinew: 70, muscle: 46.1 }), null);
  assert.equal(at({ sinew: 14.9 }), null);
  const smm = (v: number) => measureOf({ id: '1', timeStamp: 1767600000, weight: 66, smmMass: v })?.skeletalMuscleKg;
  assert.equal(smm(31.5), 31.5);
  assert.equal(smm(9), null);
  assert.equal(smm(50), null);
});

test('a weigh-in at 00:30 local time whose timeStamp is 23:30 UTC the day before belongs to the local day', () => {
  const m = measureOf({ id: '1', timeStamp: Date.parse('2026-01-04T23:30:00Z') / 1000, timeZone: 'CET', localCreatedAt: '2026-01-05 00:30:00', weight: 70 });
  assert.equal(m?.date, '2026-01-05');
});

test('without localCreatedAt the day comes from timeZone CET, else UTC', () => {
  const ts = Date.parse('2026-01-04T23:30:00Z') / 1000;
  assert.equal(measureOf({ id: '1', timeStamp: ts, timeZone: 'CET', weight: 70 })?.date, '2026-01-05');
  assert.equal(measureOf({ id: '1', timeStamp: ts, timeZone: 'nowhere', weight: 70 })?.date, '2026-01-04');
  assert.equal(measureOf({ id: '1', timeStamp: ts, localCreatedAt: 'garbage', weight: 70 })?.date, '2026-01-04');
  assert.equal(measureOf({ id: '1', timeStamp: ts, localCreatedAt: '2026-02-30 10:00:00', weight: 70 })?.date, '2026-01-04');
});

function rowOf(id: string, ts: string, weight = 70) {
  const measure = measureOf({ id, timeStamp: Date.parse(ts) / 1000, weight });
  assert.ok(measure);
  return { measure, raw: { id, weight } };
}

test('dayMeasures keeps the first of two measures of a day', () => {
  const db = openDb(':memory:');
  saveMeasures(db, 1, RENPHO, [rowOf('2', '2026-01-05T18:00:00Z', 71), rowOf('1', '2026-01-05T07:00:00Z', 70), rowOf('3', '2026-01-06T07:00:00Z', 69)]);
  const days = dayMeasures(db, 1);
  assert.deepEqual(days.map((d) => [d.date, d.sourceId, d.weightKg]), [['2026-01-05', '1', 70], ['2026-01-06', '3', 69]]);
  assert.deepEqual(dayMeasures(db, 1, { from: '2026-01-06' }).map((d) => d.date), ['2026-01-06']);
  assert.deepEqual(dayMeasures(db, 1, { to: '2026-01-05' }).map((d) => d.date), ['2026-01-05']);
  assert.deepEqual(dayMeasures(db, 2), []);
});

test('saveMeasures twice inserts once', () => {
  const db = openDb(':memory:');
  const rows = [rowOf('1', '2026-01-05T07:00:00Z'), rowOf('2', '2026-01-06T07:00:00Z')];
  assert.equal(saveMeasures(db, 1, RENPHO, rows), 2);
  assert.equal(saveMeasures(db, 1, RENPHO, rows), 0);
  assert.equal(saveMeasures(db, 1, RENPHO, [...rows, rowOf('3', '2026-01-07T07:00:00Z')]), 1);
  assert.equal(countMeasures(db, 1, RENPHO), 3);
  assert.equal(countMeasures(db, 2, RENPHO), 0);
  assert.deepEqual([...knownIds(db, 1, RENPHO, ['1', '3', '9'])].sort(), ['1', '3']);
  assert.deepEqual([...knownIds(db, 2, RENPHO, ['1'])], []);
  assert.deepEqual([...knownIds(db, 1, RENPHO, [])], []);
});

test('deleteMeasures removes the renpho weights and leaves manual and google-health ones', () => {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'b', 'Bea', 0, 1)").run();
  saveMeasures(db, 1, RENPHO, [rowOf('1', '2026-01-05T07:00:00Z')]);
  saveMeasures(db, 2, RENPHO, [rowOf('1', '2026-01-05T07:00:00Z')]);
  recordBodyWeight(db, 1, '2026-01-05', 70, RENPHO);
  recordBodyWeight(db, 1, '2026-01-06', 70, 'manual');
  recordBodyWeight(db, 1, '2026-01-07', 70, 'google-health');
  recordBodyWeight(db, 2, '2026-01-05', 70, RENPHO);
  deleteMeasures(db, 1, RENPHO);
  assert.equal(countMeasures(db, 1, RENPHO), 0);
  assert.equal(countMeasures(db, 2, RENPHO), 1);
  assert.deepEqual(listBodyWeights(db, 1).map((w) => w.source), ['manual', 'google-health']);
  assert.equal(listBodyWeights(db, 2).length, 1);
});
