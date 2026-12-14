import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BY_ANIM, activityName, buildActivity, buildExerciseSets, garminExercise, localStart, type SyncSet } from './garmin.ts';
import { SEED_EXERCISES } from './seed.ts';
import { openDb } from './db.ts';
import { LEGACY_ENTRIES } from './catalog/entries/legacy.ts';

const set = (over: Partial<SyncSet>): SyncSet => ({ exerciseName: 'Dips', anim: 'dip', garminCategory: null, garminName: null, catalogue: false, reps: 10, seconds: null, weight: null, doneAt: null, ...over });

test('every exercise of the program has its equivalent in the Garmin catalogue', () => {
  for (const e of SEED_EXERCISES) {
    const g = garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: e.anim, name: e.name });
    assert.notEqual(g.category, 'TOTAL_BODY', `${e.name} sans équivalent`);
    assert.match(g.category, /^[A-Z_]+$/);
  }
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: 'pullup', name: 'Tractions' }), { category: 'PULL_UP', name: 'PULL_UP' });
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: 'ab-wheel', name: 'Roue abdominale' }), { category: 'CORE', name: 'KNEELING_AB_WHEEL' });
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: 'long-plank', name: 'Gainage long levier' }), { category: 'PLANK', name: 'EXTENDED_PLANK' });
});

test('a deleted exercise is found by its name, an unknown one goes to the generic category without a name', () => {
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: null, name: 'Curl marteau' }), { category: 'CURL', name: 'DUMBBELL_HAMMER_CURL' });
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: null, name: 'Rowing haltère à un bras' }), { category: 'ROW', name: 'ONE_ARM_BENT_OVER_ROW' });
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: null, name: 'Tirage élastique maison' }), { category: 'TOTAL_BODY', name: null });
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: null, garminName: null, anim: 'silhouette-inconnue', name: 'Truc' }), { category: 'TOTAL_BODY', name: null });
});

test('the start time is given in local time, summer and winter alike', () => {
  assert.equal(localStart(Date.parse('2026-12-02T17:35:22Z'), 'Europe/Paris'), '2026-12-02T18:35:22.000');
  assert.equal(localStart(Date.parse('2026-07-02T22:35:22Z'), 'Europe/Paris'), '2026-07-03T00:35:22.000');
});

test('the Garmin activity is a private strength session, with its date, duration and name', () => {
  const s = { id: 16, workoutName: 'Séance C', subtitle: 'Jambes', startedAt: Date.parse('2026-12-02T17:35:22Z'), finishedAt: Date.parse('2026-12-02T18:23:26Z') };
  assert.equal(activityName(s), 'Séance C : Jambes');
  assert.equal(activityName({ ...s, subtitle: '' }), 'Séance C');
  assert.deepEqual(buildActivity(s, 'Europe/Paris'), {
    activityTypeDTO: { typeKey: 'strength_training' },
    accessControlRuleDTO: { typeId: 2, typeKey: 'private' },
    timeZoneUnitDTO: { unitKey: 'Europe/Paris' },
    activityName: 'Séance C : Jambes',
    metadataDTO: { autoCalcCalories: true },
    summaryDTO: { startTimeLocal: '2026-12-02T18:35:22.000', distance: 0, duration: 2884 },
  });
});

test('timestamped sets keep their real time, with a rest between two', () => {
  const start = Date.parse('2026-12-02T17:00:00Z');
  const session = { id: 1, workoutName: 'Séance B', subtitle: '', startedAt: start, finishedAt: start + 600_000 };
  const { exerciseSets } = buildExerciseSets(session, [
    set({ reps: 10, doneAt: start + 60_000 }),
    set({ reps: 8, doneAt: start + 180_000 }),
    set({ exerciseName: 'Développé incliné', anim: 'incline-press', reps: 12, weight: 13.5, doneAt: start + 320_000 }),
  ]);
  assert.deepEqual(exerciseSets.map((s) => s.setType), ['ACTIVE', 'REST', 'ACTIVE', 'REST', 'ACTIVE']);
  assert.deepEqual(exerciseSets.map((s) => s.messageIndex), [0, 1, 2, 3, 4]);
  const [a, rest, b, , c] = exerciseSets;
  // 10 reps ≈ 30 s of work, finished at 17:01:00
  assert.deepEqual(a, {
    exercises: [{ category: 'TRICEPS_EXTENSION', name: 'BODY_WEIGHT_DIP', probability: 100 }],
    duration: 30,
    repetitionCount: 10,
    weight: 0,
    setType: 'ACTIVE',
    startTime: '2026-12-02T17:00:30.0',
    wktStepIndex: 0,
    messageIndex: 0,
  });
  assert.deepEqual(rest, { exercises: [], duration: 96, setType: 'REST', startTime: '2026-12-02T17:01:00.0', wktStepIndex: 0, messageIndex: 1 });
  assert.equal(b.startTime, '2026-12-02T17:02:36.0');
  assert.equal(b.duration, 24);
  assert.equal(c.wktStepIndex, 1, 'deuxième exercice');
  assert.equal(c.weight, 13500, 'la charge part en grammes');
});

test('without timestamps, the sets are spread over the session without overrunning it', () => {
  const start = Date.parse('2026-11-10T18:00:00Z');
  const session = { id: 2, workoutName: 'Séance A', subtitle: '', startedAt: start, finishedAt: start + 1_200_000 };
  const sets = [set({ reps: 5 }), set({ reps: 5 }), set({ reps: 4 }), set({ reps: 12 })];
  const { exerciseSets } = buildExerciseSets(session, sets);
  const active = exerciseSets.filter((s) => s.setType === 'ACTIVE');
  assert.equal(active.length, 4);
  assert.deepEqual(active.map((s) => s.repetitionCount), [5, 5, 4, 12]);
  // the last set ends with the session
  const last = active[3];
  assert.equal(Date.parse(`${last.startTime.slice(0, 19)}Z`) + last.duration * 1000, start + 1_200_000);
  // no set starts before the session or overlaps the previous one
  let cursor = start;
  for (const s of exerciseSets) {
    const t = Date.parse(`${s.startTime.slice(0, 19)}Z`);
    assert.ok(t >= cursor, `chevauchement à l index ${s.messageIndex}`);
    cursor = t + s.duration * 1000;
  }
  assert.ok(cursor <= start + 1_200_000);
});

test('a timed set keeps its duration, without repetitions', () => {
  const start = Date.parse('2026-11-10T18:00:00Z');
  const session = { id: 3, workoutName: 'Séance B', subtitle: '', startedAt: start, finishedAt: start + 300_000 };
  const { exerciseSets } = buildExerciseSets(session, [set({ exerciseName: 'Gainage', anim: 'plank', reps: null, seconds: 45, doneAt: start + 100_000 })]);
  assert.equal(exerciseSets.length, 1);
  assert.equal(exerciseSets[0].duration, 45);
  assert.equal(exerciseSets[0].repetitionCount, 0);
  assert.equal(exerciseSets[0].startTime, '2026-11-10T18:00:55.0');
});

test('inconsistent timestamps fall back to the even spread', () => {
  const start = Date.parse('2026-11-10T18:00:00Z');
  const session = { id: 4, workoutName: 'Séance B', subtitle: '', startedAt: start, finishedAt: start + 300_000 };
  const { exerciseSets } = buildExerciseSets(session, [set({ doneAt: start + 200_000 }), set({ doneAt: start + 100_000 })]);
  const active = exerciseSets.filter((s) => s.setType === 'ACTIVE');
  assert.equal(Date.parse(`${active[1].startTime.slice(0, 19)}Z`) + active[1].duration * 1000, start + 300_000);
});

const none = { garminCategory: null, garminName: null };

test('a catalogue label wins over the figure', () => {
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: 'BENCH_PRESS', garminName: null, anim: 'incline-press', name: 'Développé couché' }), { category: 'BENCH_PRESS', name: null });
  assert.deepEqual(garminExercise({ catalogue: false, garminCategory: 'CURL', garminName: 'DUMBBELL_HAMMER_CURL', anim: 'pullup', name: 'X' }), { category: 'CURL', name: 'DUMBBELL_HAMMER_CURL' });
});

test('a personal exercise with a figure keeps today\'s label', () => {
  assert.deepEqual(garminExercise({ catalogue: false, ...none, anim: 'dip', name: 'Mes dips' }), { category: 'TRICEPS_EXTENSION', name: 'BODY_WEIGHT_DIP' });
});

test('no label and no figure is TOTAL_BODY', () => {
  assert.deepEqual(garminExercise({ catalogue: false, ...none, anim: null, name: 'Inconnu' }), { category: 'TOTAL_BODY', name: null });
});

test('the 24 legacy entries give exactly the label they gave before', () => {
  assert.equal(LEGACY_ENTRIES.length, 24);
  for (const e of LEGACY_ENTRIES) {
    const before = BY_ANIM[e.anim ?? ''];
    assert.ok(before, e.name);
    const [garminCategory, garminName] = e.garmin ?? [null, null];
    assert.deepEqual(garminExercise({ catalogue: true, garminCategory, garminName, anim: e.anim, name: e.name }), { category: before[0], name: before[1] }, e.name);
  }
});

test('a migrated database row of each legacy entry gives the same label as before', () => {
  const db = openDb(':memory:');
  for (const e of LEGACY_ENTRIES) {
    const row = db.prepare('SELECT garmin_category, garmin_name, anim, name, slug FROM exercises WHERE slug = ?').get(e.slug) as { garmin_category: string | null; garmin_name: string | null; anim: string | null; name: string; slug: string | null } | undefined;
    assert.ok(row, `${e.name}: row found by slug`);
    const before = BY_ANIM[e.anim ?? ''];
    assert.deepEqual(garminExercise({ catalogue: row.slug !== null, garminCategory: row.garmin_category, garminName: row.garmin_name, anim: row.anim, name: row.name }), { category: before[0], name: before[1] }, e.name);
  }
});

test('a catalogue exercise without a label never borrows its figure\'s label', () => {
  assert.deepEqual(garminExercise({ catalogue: true, garminCategory: null, garminName: null, anim: 'incline-press', name: 'Développé couché' }), { category: 'TOTAL_BODY', name: null });
  // not even through the legacy name fallback
  assert.deepEqual(garminExercise({ catalogue: true, garminCategory: null, garminName: null, anim: null, name: 'Curl marteau' }), { category: 'TOTAL_BODY', name: null });
});
