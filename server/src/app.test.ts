import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from './db.ts';
import { LEGACY_ISOLATION_NOTES, LEGACY_LEG_RAISE_NOTES, LEGACY_PULLUP_NOTES, LEGACY_ROW_NAME } from './migrations.ts';
import { createApp } from './app.ts';
import { CATALOG } from './catalog/index.ts';
import { LEGACY_ENTRIES } from './catalog/entries/legacy.ts';
import type { AuthLayer } from './auth.ts';
import type { GarminSync } from './garminSync.ts';
import { DEL, TEST_NOW, post, put, setup, setupMembers, type Body } from './testHelpers.ts';

test('the empty database is seeded with the exercises, workouts A/B/C and the schedule', async () => {
  const { json, cleanup } = setup();
  const { status, body } = await json('/api/bootstrap?date=2026-11-06');
  assert.equal(status, 200);
  assert.equal(body.exercises.length, CATALOG.length);
  const legacy = new Set(LEGACY_ENTRIES.map((e) => e.slug));
  assert.deepEqual(body.exercises.filter((e: { slug: string }) => legacy.has(e.slug)).map((e: { anim: string | null }) => e.anim), ['pullup', 'chinup', 'chest-row', 'reverse-fly', 'incline-curl', 'leg-raise', 'dip', 'incline-press', 'shoulder-press', 'lateral-raise', 'plank', 'inverted-row', 'standing-curl', 'negative-pullup', 'ab-wheel',
    'hammer-curl', 'triceps-extension', 'deficit-pushup', 'long-plank', 'bulgarian-split-squat', 'rdl', 'goblet-squat', 'calf-raise', 'row']);
  assert.deepEqual({ slug: body.exercises[0].slug, group: body.exercises[0].group, equipment: body.exercises[0].equipment }, { slug: 'pullup', group: 'back', equipment: ['pull-up-bar'] });
  assert.deepEqual(body.workouts.map((w: { name: string }) => w.name), ['Séance A', 'Séance B', 'Séance C']);
  const a = body.workouts[0];
  assert.deepEqual(a.items.map((i: { exerciseId: number }) => i.exerciseId).length, 7);
  assert.equal(a.items[0].sets, 3);
  assert.equal(a.items[0].targetMin, 3, 'tractions : 3 à 5, pas à l’échec');
  assert.equal(a.items[2].weight, null);
  assert.equal(body.schedule.length, 7);
  // 2026-11-06 is a Friday → workout B (index 4, Monday = 0)
  assert.equal(body.today.weekday, 4);
  assert.equal(body.today.workoutId, body.workouts[1].id);
  assert.equal(body.today.sessionId, null);
  assert.equal(body.settings.restSeconds, 90);
  assert.deepEqual(body.profile, { totalXp: 0, level: 1, levelXp: 0, levelNeeded: 100, sessions: 0 });
  cleanup();
});

test('GET /api/bootstrap gives each exercise its discipline, load and default springs', async () => {
  const { json, cleanup } = setup();
  const own = (await json('/api/exercises', post({ name: 'Mon développé maison', mode: 'reps', weighted: true }))).body.id;
  const { body } = await json('/api/bootstrap?date=2026-11-06');
  const pick = (e: Body) => ({ discipline: e.discipline, load: e.load, defaultSprings: e.defaultSprings });
  const bySlug = (slug: string) => body.exercises.find((e: Body) => e.slug === slug);
  assert.deepEqual(pick(bySlug('pullup')), { discipline: 'strength', load: 'none', defaultSprings: null });
  assert.deepEqual(pick(bySlug(CATALOG.find((e) => e.weighted)!.slug)), { discipline: 'strength', load: 'kg', defaultSprings: null });
  assert.deepEqual(pick(body.exercises.find((e: Body) => e.id === own)), { discipline: 'strength', load: 'kg', defaultSprings: null });
  cleanup();
});

test('a database from before the anim column is migrated and the built-in exercises get their animation', async () => {
  const db = openDb(':memory:');
  db.exec('ALTER TABLE exercises DROP COLUMN anim');
  openDb(db); // reopens the same database: migration + backfill of the animations
  const rows = db.prepare('SELECT name, anim FROM exercises ORDER BY id').all() as { name: string; anim: string | null }[];
  assert.equal(rows[0].anim, 'pullup');
  const legacy = rows.filter((r) => LEGACY_ENTRIES.some((e) => e.name === r.name));
  assert.equal(legacy.length, LEGACY_ENTRIES.length);
  assert.equal(legacy.every((r) => r.anim !== null), true);
});

type Row = Record<string, unknown>;
const NEW_ROW_NAME = 'Rowing buste appuyé sur banc incliné';

const REINFORCED_NEW = ['Curl marteau', 'Extension triceps au-dessus de la tête', 'Pompes sur poignées', 'Gainage long levier', 'Fente bulgare', 'Soulevé de terre jambes tendues', 'Squat goblet', 'Mollets sur une marche'];
const idOf = (db: ReturnType<typeof openDb>, name: string) => (db.prepare('SELECT id FROM exercises WHERE name = ?').get(name) as { id: number }).id;

/** Puts a fresh database back in the state before the catalogue: no slug, no catalogue fields, the slug migration still to run. */
function rewindBeforeCatalogue(db: ReturnType<typeof openDb>) {
  // the entries added with the catalogue did not exist yet
  const legacy = LEGACY_ENTRIES.map((e) => e.slug);
  db.prepare(`DELETE FROM exercises WHERE slug IS NOT NULL AND slug NOT IN (${legacy.map(() => '?').join(', ')})`).run(...legacy);
  db.prepare('UPDATE exercises SET slug = NULL, muscle_group = NULL, equipment = NULL, garmin_category = NULL, garmin_name = NULL').run();
  db.prepare("DELETE FROM settings WHERE key = 'migrated:catalogue-slugs'").run();
}

/** Puts a fresh database back in the state before the 2026-11-29 reinforcement (workouts A/B of 6 and 5 exercises, no legs). */
function rewindBeforeReinforced(db: ReturnType<typeof openDb>) {
  rewindBeforeCatalogue(db);
  db.prepare('UPDATE workout_items SET exercise_id = ?, target_min = 45, target_max = 60 WHERE exercise_id = ?').run(idOf(db, 'Gainage'), idOf(db, 'Gainage long levier'));
  db.prepare("DELETE FROM workouts WHERE name = 'Séance C'").run(); // its exercises go by cascade, its days become rest days again
  for (const name of REINFORCED_NEW) db.prepare('DELETE FROM exercises WHERE name = ?').run(name);
  db.prepare('UPDATE workout_items SET sets = 3 WHERE exercise_id = ?').run(idOf(db, 'Rowing inversé'));
  for (const w of db.prepare('SELECT id FROM workouts').all() as { id: number }[]) {
    const items = db.prepare('SELECT id FROM workout_items WHERE workout_id = ? ORDER BY position').all(w.id) as { id: number }[];
    items.forEach((it, pos) => db.prepare('UPDATE workout_items SET position = ? WHERE id = ?').run(pos, it.id));
  }
  for (const [name, notes] of Object.entries(LEGACY_ISOLATION_NOTES)) db.prepare('UPDATE exercises SET notes = ? WHERE name = ?').run(notes, name);
  db.prepare("DELETE FROM settings WHERE key = 'migrated:2026-11-29-programme-renforce'").run();
}

/** Puts a fresh database back in the state of the first release (one-arm row, leg raises to the max). */
function rewindToFirstRelease(db: ReturnType<typeof openDb>) {
  rewindBeforeReinforced(db);
  db.prepare('DELETE FROM exercises WHERE name = ?').run(LEGACY_ROW_NAME); // the first release only had the row renamed below
  const row = db.prepare('SELECT id FROM exercises WHERE name = ?').get(NEW_ROW_NAME) as { id: number };
  db.prepare("UPDATE exercises SET name = ?, anim = 'row', unilateral = 1 WHERE id = ?").run(LEGACY_ROW_NAME, row.id);
  const legs = db.prepare("SELECT id FROM exercises WHERE name = 'Relevés de jambes'").get() as { id: number };
  const wheel = db.prepare("SELECT id FROM exercises WHERE name = 'Roue abdominale'").get() as { id: number };
  db.prepare('UPDATE workout_items SET exercise_id = ? WHERE exercise_id = ?').run(legs.id, wheel.id);
  db.prepare('DELETE FROM exercises WHERE id = ?').run(wheel.id);
  db.prepare('UPDATE exercises SET notes = ? WHERE id = ?').run(LEGACY_LEG_RAISE_NOTES, legs.id);
  db.prepare('UPDATE workout_items SET target_min = NULL, target_max = NULL WHERE exercise_id = ?').run(legs.id);
  const pull = db.prepare("SELECT id FROM exercises WHERE name = 'Tractions'").get() as { id: number };
  db.prepare('UPDATE exercises SET notes = ? WHERE id = ?').run(LEGACY_PULLUP_NOTES, pull.id);
  db.prepare('UPDATE workout_items SET sets = 4, target_min = NULL, target_max = NULL WHERE exercise_id = ?').run(pull.id);
  const chin = db.prepare("SELECT id FROM exercises WHERE name = 'Chin-ups'").get() as { id: number };
  const neg = db.prepare("SELECT id FROM exercises WHERE name = 'Tractions négatives'").get() as { id: number };
  db.prepare('UPDATE workout_items SET exercise_id = ?, target_min = NULL, target_max = NULL WHERE exercise_id = ?').run(chin.id, neg.id);
  db.prepare('DELETE FROM exercises WHERE id = ?').run(neg.id);
  db.prepare("DELETE FROM settings WHERE key LIKE 'migrated:%'").run();
  return { rowId: row.id, legsId: legs.id, pullId: pull.id, chinId: chin.id };
}
const itemsOf = (db: ReturnType<typeof openDb>, workout: string) =>
  db.prepare(
    `SELECT e.name, e.anim, i.sets, i.target_min, i.target_max FROM workout_items i
     JOIN exercises e ON e.id = i.exercise_id JOIN workouts w ON w.id = i.workout_id
     WHERE w.name = ? ORDER BY i.position`,
  ).all(workout) as Row[];

test('the seeded workout A needs no bench: inverted row, standing curl, ab wheel at 6-10', () => {
  const db = openDb(':memory:');
  const a = itemsOf(db, 'Séance A');
  assert.deepEqual({ ...a[0] }, { name: 'Tractions', anim: 'pullup', sets: 3, target_min: 3, target_max: 5 });
  assert.deepEqual({ ...a[1] }, { name: 'Tractions négatives', anim: 'negative-pullup', sets: 3, target_min: 3, target_max: 5 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE name = 'Chin-ups' AND builtin = 1").get()!.n, 1, 'les chin-ups restent dans la bibliothèque');
  assert.deepEqual({ ...a[2] }, { name: 'Rowing inversé', anim: 'inverted-row', sets: 4, target_min: 8, target_max: 12 });
  assert.deepEqual({ ...a[4] }, { name: 'Curl haltères debout', anim: 'standing-curl', sets: 3, target_min: 8, target_max: 12 });
  assert.deepEqual({ ...a[6] }, { name: 'Roue abdominale', anim: 'ab-wheel', sets: 3, target_min: 6, target_max: 10 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE name = 'Relevés de jambes' AND builtin = 1").get()!.n, 1, 'les relevés restent dans la bibliothèque');
  // the one-arm row is a catalogue exercise, in no workout
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM workout_items i JOIN exercises e ON e.id = i.exercise_id WHERE e.name = ?').get(LEGACY_ROW_NAME)!.n, 0);
});

test('a database of the first release is migrated: row replaced in the workout, wheel instead of leg raises, history intact', () => {
  const db = openDb(':memory:');
  const { rowId, legsId } = rewindToFirstRelease(db);
  const wid = (db.prepare("SELECT id FROM workouts WHERE name = 'Séance A'").get() as { id: number }).id;
  const sid = Number(db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, 'Séance A', '2026-11-07', 1, 2, 60)").run(wid).lastInsertRowid);
  db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, ?, ?, 0, 10, NULL, 14)').run(sid, rowId, LEGACY_ROW_NAME);

  openDb(db); // container restart with the new version

  const a = itemsOf(db, 'Séance A');
  assert.deepEqual(a.map((i) => i.name), ['Tractions', 'Tractions négatives', 'Rowing inversé', 'Oiseau buste penché', 'Curl haltères debout', 'Curl marteau', 'Roue abdominale']);
  assert.deepEqual({ ...a[0] }, { name: 'Tractions', anim: 'pullup', sets: 3, target_min: 3, target_max: 5 });
  assert.deepEqual({ ...a[1] }, { name: 'Tractions négatives', anim: 'negative-pullup', sets: 3, target_min: 3, target_max: 5 });
  assert.match((db.prepare("SELECT notes FROM exercises WHERE name = 'Tractions'").get() as { notes: string }).notes, /en réserve/);
  assert.deepEqual({ ...a[2] }, { name: 'Rowing inversé', anim: 'inverted-row', sets: 4, target_min: 8, target_max: 12 });
  assert.deepEqual({ ...a[6] }, { name: 'Roue abdominale', anim: 'ab-wheel', sets: 3, target_min: 6, target_max: 10 });
  assert.match((db.prepare("SELECT notes FROM exercises WHERE name = 'Roue abdominale'").get() as { notes: string }).notes, /dos plat/);
  const legs = db.prepare('SELECT notes FROM exercises WHERE id = ?').get(legsId) as { notes: string };
  assert.notEqual(legs.notes, LEGACY_LEG_RAISE_NOTES);
  assert.match(legs.notes, /bassin/);
  // the old exercise stays in the library and the history still points to it
  assert.equal((db.prepare('SELECT name FROM exercises WHERE id = ?').get(rowId) as { name: string }).name, LEGACY_ROW_NAME);
  const set = db.prepare('SELECT exercise_id, exercise_name, weight FROM session_sets WHERE session_id = ?').get(sid) as Row;
  assert.deepEqual({ ...set }, { exercise_id: rowId, exercise_name: LEGACY_ROW_NAME, weight: 14 });
  const fresh = db.prepare('SELECT builtin, weighted, unilateral FROM exercises WHERE name = ?').get(NEW_ROW_NAME) as Row;
  assert.deepEqual({ ...fresh }, { builtin: 1, weighted: 1, unilateral: 0 });
});

test('the migration respects personal settings and runs only once', () => {
  const db = openDb(':memory:');
  const { rowId, legsId, pullId, chinId } = rewindToFirstRelease(db);
  db.prepare("UPDATE exercises SET notes = 'Ma consigne à moi' WHERE id = ?").run(legsId);
  db.prepare('UPDATE workout_items SET target_min = 20, target_max = 25 WHERE exercise_id = ?').run(legsId);
  db.prepare('UPDATE workout_items SET sets = 5 WHERE exercise_id = ?').run(pullId); // pull-ups set to 5×max by hand
  db.prepare('UPDATE workout_items SET sets = 2, target_min = 3, target_max = 5 WHERE exercise_id = ?').run(chinId); // chin-ups already adjusted
  openDb(db);
  const a = itemsOf(db, 'Séance A');
  assert.deepEqual({ ...a[0] }, { name: 'Tractions', anim: 'pullup', sets: 5, target_min: null, target_max: null });
  assert.deepEqual({ ...a[1] }, { name: 'Chin-ups', anim: 'chinup', sets: 2, target_min: 3, target_max: 5 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE name = 'Tractions négatives' AND builtin = 1").get()!.n, 1, 'les négatives entrent quand même dans la bibliothèque');
  assert.equal((db.prepare('SELECT notes FROM exercises WHERE id = ?').get(legsId) as { notes: string }).notes, 'Ma consigne à moi');
  assert.deepEqual({ ...itemsOf(db, 'Séance A').at(-1)! }, { name: 'Relevés de jambes', anim: 'leg-raise', sets: 3, target_min: 20, target_max: 25 }, 'relevés réglés à la main : la roue ne les remplace pas');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE name = 'Roue abdominale' AND builtin = 1").get()!.n, 1, 'la roue entre quand même dans la bibliothèque');

  // the user deliberately puts the old row back in workout B: a restart no longer touches it
  const wid = (db.prepare("SELECT id FROM workouts WHERE name = 'Séance B'").get() as { id: number }).id;
  db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (?, ?, 9, 3, 8, 12, NULL)').run(wid, rowId);
  openDb(db);
  assert.equal(itemsOf(db, 'Séance B').at(-1)!.name, LEGACY_ROW_NAME);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM exercises WHERE name = ?').get(NEW_ROW_NAME)!.n, 1);
});

const spec = (rows: Row[]) => rows.map((r) => `${r.name} ${r.sets}×${r.target_min === null ? 'max' : `${r.target_min}-${r.target_max}`}`);
const A_REINFORCED = ['Tractions 3×3-5', 'Tractions négatives 3×3-5', 'Rowing inversé 4×8-12', 'Oiseau buste penché 3×12-15', 'Curl haltères debout 3×8-12', 'Curl marteau 3×10-12', 'Roue abdominale 3×6-10'];
const B_REINFORCED = ['Dips 4×max', 'Développé incliné 3×8-12', 'Développé épaules assis 3×8-12', 'Élévations latérales 4×12-20', 'Extension triceps au-dessus de la tête 3×10-15', 'Pompes sur poignées 2×max', 'Gainage long levier 3×30-45'];
const C_LEGS = ['Fente bulgare 3×8-12', 'Soulevé de terre jambes tendues 4×8-12', 'Squat goblet 3×12-15', 'Mollets sur une marche 4×12-20'];
const weekOf = (db: ReturnType<typeof openDb>) =>
  (db.prepare('SELECT w.name FROM schedule s LEFT JOIN workouts w ON w.id = s.workout_id ORDER BY s.weekday').all() as { name: string | null }[]).map((r) => r.name);
const positionsOf = (db: ReturnType<typeof openDb>, workout: string) =>
  (db.prepare('SELECT i.position FROM workout_items i JOIN workouts w ON w.id = i.workout_id WHERE w.name = ? ORDER BY i.position').all(workout) as { position: number }[]).map((r) => r.position);

test('the seeded program is reinforced: triceps, push-ups and hammer curl, legs workout C on Wednesday and Saturday', () => {
  const db = openDb(':memory:');
  assert.deepEqual(spec(itemsOf(db, 'Séance A')), A_REINFORCED);
  assert.deepEqual(spec(itemsOf(db, 'Séance B')), B_REINFORCED);
  assert.deepEqual(spec(itemsOf(db, 'Séance C')), C_LEGS);
  assert.deepEqual(weekOf(db), ['Séance A', 'Séance B', 'Séance C', 'Séance A', 'Séance B', 'Séance C', null]);
  const c = db.prepare("SELECT subtitle, warmup FROM workouts WHERE name = 'Séance C'").get() as { subtitle: string; warmup: string };
  assert.equal(c.subtitle, 'Jambes');
  assert.equal(c.warmup.split('\n').length, 3);
  const bulgare = db.prepare("SELECT unilateral, weighted FROM exercises WHERE name = 'Fente bulgare'").get() as Row;
  assert.deepEqual({ ...bulgare }, { unilateral: 1, weighted: 1 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE name = 'Gainage' AND builtin = 1").get()!.n, 1, 'le gainage classique reste dans la bibliothèque');
});

test('a database from before the reinforcement gets triceps, push-ups, hammer curl and workout C, weights and history intact', () => {
  const db = openDb(':memory:');
  rewindBeforeReinforced(db);
  assert.deepEqual(spec(itemsOf(db, 'Séance A')), ['Tractions 3×3-5', 'Tractions négatives 3×3-5', 'Rowing inversé 3×8-12', 'Oiseau buste penché 3×12-15', 'Curl haltères debout 3×8-12', 'Roue abdominale 3×6-10']);
  assert.deepEqual(spec(itemsOf(db, 'Séance B')).at(-1), 'Gainage 3×45-60');
  assert.deepEqual(weekOf(db), ['Séance A', 'Séance B', null, 'Séance A', 'Séance B', null, null]);
  const curl = idOf(db, 'Curl haltères debout');
  const plank = idOf(db, 'Gainage');
  db.prepare('UPDATE workout_items SET weight = 13 WHERE exercise_id = ?').run(curl);
  const bId = (db.prepare("SELECT id FROM workouts WHERE name = 'Séance B'").get() as { id: number }).id;
  const sid = Number(db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, 'Séance B', '2026-11-27', 1, 2, 60)").run(bId).lastInsertRowid);
  db.prepare("INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, ?, 'Gainage', 0, NULL, 75, NULL)").run(sid, plank);

  openDb(db); // container restart with the new version

  assert.deepEqual(spec(itemsOf(db, 'Séance A')), A_REINFORCED);
  assert.deepEqual(spec(itemsOf(db, 'Séance B')), B_REINFORCED);
  assert.deepEqual(spec(itemsOf(db, 'Séance C')), C_LEGS);
  for (const [w, n] of [['Séance A', 7], ['Séance B', 7], ['Séance C', 4]] as const) {
    assert.deepEqual(positionsOf(db, w), Array.from({ length: n }, (_, i) => i), `positions contiguës dans ${w}`);
  }
  assert.deepEqual(weekOf(db), ['Séance A', 'Séance B', 'Séance C', 'Séance A', 'Séance B', 'Séance C', null]);
  assert.equal((db.prepare('SELECT weight FROM workout_items WHERE exercise_id = ?').get(curl) as { weight: number }).weight, 13, 'la charge réglée du curl ne bouge pas');
  for (const name of Object.keys(LEGACY_ISOLATION_NOTES)) {
    assert.match((db.prepare('SELECT notes FROM exercises WHERE name = ?').get(name) as { notes: string }).notes, /Dernière série jusqu’à l’échec/, name);
  }
  assert.equal((db.prepare("SELECT warmup FROM workouts WHERE name = 'Séance C'").get() as { warmup: string }).warmup.length > 0, true);
  // the classic plank stays in the library and the history still points to it
  const set = db.prepare('SELECT exercise_id, exercise_name, seconds FROM session_sets WHERE session_id = ?').get(sid) as Row;
  assert.deepEqual({ ...set }, { exercise_id: plank, exercise_name: 'Gainage', seconds: 75 });

  openDb(db); // a second restart replays nothing
  assert.deepEqual(spec(itemsOf(db, 'Séance A')), A_REINFORCED);
  assert.deepEqual(spec(itemsOf(db, 'Séance B')), B_REINFORCED);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM workouts WHERE name = 'Séance C'").get()!.n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM exercises').get()!.n, CATALOG.length);
});

test('the reinforcement respects personal settings: sets, ranges, notes, days already taken', () => {
  const db = openDb(':memory:');
  rewindBeforeReinforced(db);
  const aId = (db.prepare("SELECT id FROM workouts WHERE name = 'Séance A'").get() as { id: number }).id;
  db.prepare('UPDATE workout_items SET sets = 5 WHERE exercise_id = ?').run(idOf(db, 'Rowing inversé'));
  db.prepare('UPDATE workout_items SET target_min = 60, target_max = 90 WHERE exercise_id = ?').run(idOf(db, 'Gainage'));
  db.prepare('DELETE FROM workout_items WHERE exercise_id = ?').run(idOf(db, 'Curl haltères debout')); // curl removed by hand
  const raiseId = idOf(db, 'Élévations latérales');
  db.prepare("UPDATE exercises SET notes = 'Mes élévations' WHERE id = ?").run(raiseId);
  db.prepare('UPDATE schedule SET workout_id = ? WHERE weekday = 2').run(aId); // Wednesday already taken by a workout A

  openDb(db);

  const a = spec(itemsOf(db, 'Séance A'));
  assert.equal(a.includes('Rowing inversé 5×8-12'), true);
  assert.equal(a.some((x) => x.startsWith('Curl marteau')), false, 'sans le curl dans la séance, pas de curl marteau imposé');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE name = 'Curl marteau' AND builtin = 1").get()!.n, 1, 'il entre quand même dans la bibliothèque');
  const b = spec(itemsOf(db, 'Séance B'));
  // the edited raise became the member's own exercise before the reinforcement ran (catalogue
  // migration first), so it is no longer the built-in anchor: nothing is inserted after it
  assert.deepEqual(b.slice(3), ['Élévations latérales 4×12-20', 'Gainage 3×60-90']);
  assert.deepEqual({ ...db.prepare('SELECT notes, builtin, user_id FROM exercises WHERE id = ?').get(raiseId) }, { notes: 'Mes élévations', builtin: 0, user_id: 1 });
  assert.deepEqual(weekOf(db), ['Séance A', 'Séance B', 'Séance A', 'Séance A', 'Séance B', 'Séance C', null]);
});

test('a hand-made workout C is neither replaced, nor duplicated, nor scheduled by default', () => {
  const db = openDb(':memory:');
  rewindBeforeReinforced(db);
  db.prepare("INSERT INTO workouts (name, subtitle, warmup, position, created_at) VALUES ('Séance C', 'Cardio', '', 2, 1)").run();
  openDb(db);
  const rows = db.prepare("SELECT subtitle FROM workouts WHERE name = 'Séance C'").all() as { subtitle: string }[];
  assert.deepEqual(rows.map((r) => r.subtitle), ['Cardio']);
  assert.deepEqual(itemsOf(db, 'Séance C'), []);
  assert.deepEqual(weekOf(db), ['Séance A', 'Séance B', null, 'Séance A', 'Séance B', null, null]);
});

test('the seeding runs only once', async () => {
  const { db, json, cleanup } = setup();
  await json('/api/bootstrap?date=2026-11-06');
  createApp({ db, mediaDir: tmpdir() });
  const { body } = await json('/api/bootstrap?date=2026-11-06');
  assert.equal(body.exercises.length, CATALOG.length);
  assert.equal(body.workouts.length, 3);
  cleanup();
});

test('a Sunday with no scheduled workout returns a null workoutId', async () => {
  const { json, cleanup } = setup();
  const { body } = await json('/api/bootstrap?date=2026-11-08');
  assert.equal(body.today.weekday, 6);
  assert.equal(body.today.workoutId, null);
  cleanup();
});

test('finishing a workout saves the sets, credits the XP and marks the day done', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const b = boot.workouts[1];
  const sets = [
    { exerciseId: b.items[0].exerciseId, setIndex: 0, reps: 8, seconds: null, weight: null },
    { exerciseId: b.items[0].exerciseId, setIndex: 1, reps: 7, seconds: null, weight: null },
    { exerciseId: b.items[1].exerciseId, setIndex: 0, reps: 10, seconds: null, weight: 12 },
  ];
  const { status, body } = await json('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ workoutId: b.id, date: '2026-11-06', startedAt: 1, finishedAt: 600001, sets }),
  });
  assert.equal(status, 201);
  assert.equal(body.xp, 80);
  assert.equal(body.profile.totalXp, 80);
  assert.equal(body.profile.sessions, 1);

  const after = (await json('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(after.today.sessionId, body.id);
  assert.equal(after.recentSessions.length, 1);
  assert.equal(after.recentSessions[0].workoutName, 'Séance B');
  assert.equal(after.recentSessions[0].setsDone, 3);
  assert.equal(after.recentSessions[0].durationSeconds, 600);
  assert.deepEqual(after.lastPerformance[String(b.items[1].exerciseId)].sets, [{ reps: 10, seconds: null, weight: 12, springs: null }]);

  const detail = (await json(`/api/sessions/${body.id}`)).body;
  assert.equal(detail.sets.length, 3);
  assert.equal(detail.sets[0].exerciseName, boot.exercises.find((e: { id: number }) => e.id === b.items[0].exerciseId).name);
  cleanup();
});

test('a session without sets or with an unknown workout is refused', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  let r = await json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: boot.workouts[0].id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [] }) });
  assert.equal(r.status, 400);
  r = await json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: 999, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [{ exerciseId: 1, setIndex: 0, reps: 1 }] }) });
  assert.equal(r.status, 404);
  cleanup();
});

test('an exercise can be created, edited and deleted', async () => {
  const { json, cleanup } = setup();
  let r = await json('/api/exercises', { method: 'POST', body: JSON.stringify({ name: 'Squat gobelet', muscles: 'Quadriceps', mode: 'reps', weighted: true, unilateral: false, notes: 'Haltère contre la poitrine.' }) });
  assert.equal(r.status, 201);
  const id = r.body.id;
  assert.equal(r.body.builtin, false);
  assert.equal(r.body.anim, null);
  r = await json(`/api/exercises/${id}`, { method: 'PUT', body: JSON.stringify({ name: 'Squat goblet', mediaUrl: 'https://example.com/squat.gif', anim: 'shoulder-press' }) });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Squat goblet');
  assert.equal(r.body.media, 'https://example.com/squat.gif');
  assert.equal(r.body.anim, 'shoulder-press');
  r = await json(`/api/exercises/${id}`, { method: 'PUT', body: JSON.stringify({ anim: 'DROP TABLE' }) });
  assert.equal(r.status, 400);
  r = await json(`/api/exercises/${id}`, { method: 'PUT', body: JSON.stringify({ anim: null }) });
  assert.equal(r.body.anim, null);
  assert.equal(r.body.weighted, true, 'les champs non envoyés sont conservés');
  r = await json('/api/exercises', { method: 'POST', body: JSON.stringify({ name: '   ' }) });
  assert.equal(r.status, 400);
  r = await json(`/api/exercises/${id}`, { method: 'DELETE' });
  assert.equal(r.status, 200);
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(boot.exercises.some((e: { id: number }) => e.id === id), false);
  cleanup();
});

test('deleting an exercise used in a workout removes it from the workout', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const w = boot.workouts[0];
  const exId = (await json('/api/exercises', { method: 'POST', body: JSON.stringify({ name: 'Tirage maison' }) })).body.id;
  const items = [...w.items, { exerciseId: exId, sets: 3, targetMin: 8, targetMax: 12, weight: null }];
  assert.equal((await json(`/api/workouts/${w.id}`, { method: 'PUT', body: JSON.stringify({ ...w, items }) })).status, 200);
  assert.equal((await json('/api/bootstrap?date=2026-11-06')).body.workouts[0].items.length, w.items.length + 1);
  await json(`/api/exercises/${exId}`, { method: 'DELETE' });
  const after = (await json('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(after.workouts[0].items.length, w.items.length);
  assert.equal(after.workouts[0].items.some((it: { exerciseId: number }) => it.exerciseId === exId), false);
  cleanup();
});

test('a photo uploaded for an exercise is stored and served under /media', async () => {
  const { app, json, req, cleanup } = setup();
  const id = (await json('/api/exercises', { method: 'POST', body: JSON.stringify({ name: 'Tirage maison' }) })).body.id;
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], { type: 'image/png' }), 'photo.png');
  const res = await app.request(`/api/exercises/${id}/media`, { method: 'POST', body: form, headers: { host: 'trainerr.test' } });
  assert.equal(res.status, 200);
  const ex = await res.json();
  assert.match(ex.media, /^\/media\/.+\.png$/);
  const served = await req(ex.media);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');
  const bad = await req('/media/../etc/passwd');
  assert.notEqual(bad.status, 200);
  const del = await json(`/api/exercises/${id}/media`, { method: 'DELETE' });
  assert.equal(del.body.media, null);
  assert.equal((await req(ex.media)).status, 404, 'the file is removed with the photo');
  cleanup();
});

/** Gives a built-in exercise a local photo file; returns its id, row and the file path. */
function builtinWithMedia(db: ReturnType<typeof openDb>, mediaDir: string) {
  const { id } = db.prepare('SELECT id FROM exercises WHERE builtin = 1 ORDER BY id LIMIT 1').get() as { id: number };
  const file = join(mediaDir, `${id}-catalogue.png`);
  writeFileSync(file, new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
  db.prepare('UPDATE exercises SET media = ? WHERE id = ?').run(`/media/${id}-catalogue.png`, id);
  return { id, file, row: db.prepare('SELECT * FROM exercises WHERE id = ?').get(id) };
}

async function assertCatalogueLocked(
  call: (path: string, init?: RequestInit) => Promise<{ status: number; body: unknown }>,
  upload: (path: string, form: FormData) => Promise<{ status: number; body: unknown }>,
  db: ReturnType<typeof openDb>,
  mediaDir: string,
) {
  const { id, file, row } = builtinWithMedia(db, mediaDir);
  const locked = { error: 'exercice du catalogue : non modifiable' };
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])], { type: 'image/png' }), 'photo.png');
  for (const [what, r] of [
    ['PUT', await call(`/api/exercises/${id}`, { method: 'PUT', body: JSON.stringify({ name: 'Renommé', mediaUrl: 'https://example.com/x.gif' }) })],
    ['DELETE', await call(`/api/exercises/${id}`, { method: 'DELETE' })],
    ['POST media', await upload(`/api/exercises/${id}/media`, form)],
    ['DELETE media', await call(`/api/exercises/${id}/media`, { method: 'DELETE' })],
  ] as const) {
    assert.equal(r.status, 403, what);
    assert.deepEqual(r.body, locked, what);
  }
  assert.deepEqual(db.prepare('SELECT * FROM exercises WHERE id = ?').get(id), row, 'the row is unchanged');
  assert.equal(existsSync(file), true, 'the photo file of the catalogue exercise is kept');
  assert.deepEqual(readdirSync(mediaDir), [`${id}-catalogue.png`], 'no file was written');
}

test('a catalogue exercise cannot be edited, deleted or get a photo (AUTH_MODE=none)', async () => {
  const { db, app, json, mediaDir, cleanup } = setup();
  const upload = async (path: string, form: FormData) => {
    const res = await app.request(path, { method: 'POST', body: form, headers: { host: 'trainerr.test' } });
    return { status: res.status, body: await res.json() };
  };
  await assertCatalogueLocked(json, upload, db, mediaDir);
  cleanup();
});

test('a workout can be created, have its exercises replaced and be deleted', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const ex = boot.exercises;
  let r = await json('/api/workouts', { method: 'POST', body: JSON.stringify({ name: 'Séance D', subtitle: 'cardio', items: [] }) });
  assert.equal(r.status, 201);
  const id = r.body.id;
  r = await json(`/api/workouts/${id}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: 'Séance D',
      items: [
        { exerciseId: ex[0].id, sets: 3, targetMin: 8, targetMax: 12, weight: 10 },
        { exerciseId: ex[1].id, sets: 4, targetMin: null, targetMax: null, weight: null },
      ],
    }),
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.items.length, 2);
  assert.equal(r.body.items[1].position, 1);
  r = await json(`/api/workouts/${id}`, { method: 'PUT', body: JSON.stringify({ items: [{ exerciseId: 12345, sets: 3 }] }) });
  assert.equal(r.status, 400);
  r = await json(`/api/workouts/${id}`, { method: 'DELETE' });
  assert.equal(r.status, 200);
  const after = (await json('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(after.workouts.length, 3);
  cleanup();
});

test('each exercise of a workout keeps its own rest time, note and implement', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const a = boot.workouts[0];
  // nothing set: the general rest, no note, the automatic implement
  assert.deepEqual([a.items[0].restSeconds, a.items[0].note, a.items[0].implement], [null, '', null]);
  const base = { exerciseId: a.items[0].exerciseId, sets: 3, targetMin: 3, targetMax: 5, weight: null };
  let r = await json(`/api/workouts/${a.id}`, put({ items: [{ ...base, restSeconds: 150, note: '  pieds surélevés  ', implement: 'barbell' }, base, { ...base, restSeconds: null, note: '', implement: null }] }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items.map((i: Body) => [i.restSeconds, i.note, i.implement]), [[150, 'pieds surélevés', 'barbell'], [null, '', null], [null, '', null]]);
  const again = (await json('/api/bootstrap?date=2026-11-06')).body.workouts[0];
  assert.deepEqual(again.items, r.body.items);
  // a workout created with them
  r = await json('/api/workouts', post({ name: 'Séance D', items: [{ ...base, restSeconds: 45, note: 'avec un sac lesté', implement: 'dumbbell' }] }));
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.items[0].restSeconds, r.body.items[0].note, r.body.items[0].implement], [45, 'avec un sac lesté', 'dumbbell']);
  // refused, and nothing changes
  for (const bad of [{ restSeconds: 5 }, { restSeconds: 601 }, { restSeconds: 90.5 }, { restSeconds: '90' }, { note: 'x'.repeat(201) }, { note: 12 }, { implement: 'kettlebell' }, { implement: 3 }]) {
    r = await json(`/api/workouts/${a.id}`, put({ items: [{ ...base, ...bad }] }));
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.equal((await json(`/api/workouts/${a.id}`, put({ items: [{ ...base, note: ` ${'x'.repeat(200)} ` }] }))).status, 200, '200 characters after trimming');
  cleanup();
});

test('two exercises of a workout can be linked as a superset: pairs only, never the last one, kept by a programme copy', async () => {
  const { json, db, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const a = boot.workouts[0];
  assert.ok(a.items.every((i: Body) => i.superset === false), 'nothing linked by default');
  const item = (n: number, superset?: unknown) => ({ exerciseId: a.items[n].exerciseId, sets: 3, targetMin: 8, targetMax: 12, weight: null, ...(superset === undefined ? {} : { superset }) });
  let r = await json(`/api/workouts/${a.id}`, put({ items: [item(0), item(1, true), item(2), item(3, false)] }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items.map((i: Body) => i.superset), [false, true, false, false]);
  assert.deepEqual((await json('/api/bootstrap?date=2026-11-06')).body.workouts[0].items.map((i: Body) => i.superset), [false, true, false, false]);
  // three in a row: the first two make the pair; a link on the last exercise has nothing to link to
  r = await json(`/api/workouts/${a.id}`, put({ items: [item(0, true), item(1, true), item(2, true), item(3, true)] }));
  assert.deepEqual(r.body.items.map((i: Body) => i.superset), [true, false, true, false]);
  r = await json(`/api/workouts/${a.id}`, put({ items: [item(0), item(1, true)] }));
  assert.deepEqual(r.body.items.map((i: Body) => i.superset), [false, false]);
  assert.equal((await json(`/api/workouts/${a.id}`, put({ items: [item(0, 'yes'), item(1)] }))).status, 400);
  // a database from before supersets gets the column, nothing linked
  assert.ok((db.prepare('PRAGMA table_info(workout_items)').all() as { name: string }[]).some((c) => c.name === 'superset'));
  cleanup();
});

test('bars and discs are a personal setting, checked by the server', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('demo-a', { name: 'Ada' });
  const bob = as('demo-b', { name: 'Bob' });
  const none = { barbell: null, ezBar: null, dumbbell: null, plates: [] };
  assert.deepEqual((await ada('/api/bootstrap?date=2026-11-06')).body.settings.gear, none);
  let r = await ada('/api/settings', put({ gear: { barbell: 7, dumbbell: 1.5, plates: [{ kg: 2, count: 4 }, { kg: 10, count: 2 }] } }));
  assert.equal(r.status, 200);
  const saved = { barbell: 7, ezBar: null, dumbbell: 1.5, plates: [{ kg: 10, count: 2 }, { kg: 2, count: 4 }] };
  assert.deepEqual(r.body.gear, saved);
  assert.deepEqual((await ada('/api/bootstrap?date=2026-11-06')).body.settings.gear, saved);
  assert.deepEqual((await bob('/api/bootstrap?date=2026-11-06')).body.settings.gear, none);
  r = await ada('/api/settings', put({ gear: { barbell: 7, plates: [{ kg: 100, count: 2 }] } }));
  assert.equal(r.status, 400);
  r = await ada('/api/settings', put({ restSeconds: 120, gear: 'none' }));
  assert.equal(r.status, 400);
  const after = (await ada('/api/bootstrap?date=2026-11-06')).body.settings;
  assert.deepEqual([after.gear, after.restSeconds], [saved, 90], 'a refused request changes nothing');
  cleanup();
});

test('deleting a workout frees the schedule days that reference it', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const bId = boot.workouts[1].id;
  await json(`/api/workouts/${bId}`, { method: 'DELETE' });
  const after = (await json('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(after.schedule.includes(bId), false);
  assert.equal(after.today.workoutId, null);
  cleanup();
});

test('schedule and rest time can be changed', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const a = boot.workouts[0].id;
  let r = await json('/api/schedule', { method: 'PUT', body: JSON.stringify({ days: [a, a, a, a, a, a, a] }) });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.schedule, [a, a, a, a, a, a, a]);
  r = await json('/api/schedule', { method: 'PUT', body: JSON.stringify({ days: [a, a] }) });
  assert.equal(r.status, 400);
  r = await json('/api/settings', { method: 'PUT', body: JSON.stringify({ restSeconds: 120 }) });
  assert.equal(r.body.restSeconds, 120);
  r = await json('/api/settings', { method: 'PUT', body: JSON.stringify({ restSeconds: 2 }) });
  assert.equal(r.status, 400);
  for (const body of ['null', '[]', '"x"', '7']) {
    r = await json('/api/settings', { method: 'PUT', body });
    assert.equal(r.status, 400, body);
    assert.equal(r.body.error, 'réglage manquant');
  }
  cleanup();
});

test('writes coming from another origin are refused', async () => {
  const { json, cleanup } = setup();
  const r = await json('/api/settings', { method: 'PUT', body: JSON.stringify({ restSeconds: 120 }), headers: { origin: 'https://evil.example' } });
  assert.equal(r.status, 403);
  const ok = await json('/api/settings', { method: 'PUT', body: JSON.stringify({ restSeconds: 120 }), headers: { origin: 'https://trainerr.test' } });
  assert.equal(ok.status, 200);
  // behind a dev proxy, Host and Origin differ: Sec-Fetch-Site is authoritative when present
  const proxied = await json('/api/settings', { method: 'PUT', body: JSON.stringify({ restSeconds: 120 }), headers: { origin: 'http://localhost:5175', 'sec-fetch-site': 'same-origin' } });
  assert.equal(proxied.status, 200);
  const cross = await json('/api/settings', { method: 'PUT', body: JSON.stringify({ restSeconds: 120 }), headers: { origin: 'https://trainerr.test', 'sec-fetch-site': 'cross-site' } });
  assert.equal(cross.status, 403);
  cleanup();
});

test('deleting a session from the history removes its XP', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const b = boot.workouts[1];
  const r = await json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: b.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [{ exerciseId: b.items[0].exerciseId, setIndex: 0, reps: 5 }] }) });
  const del = await json(`/api/sessions/${r.body.id}`, { method: 'DELETE' });
  assert.equal(del.status, 200);
  assert.equal(del.body.profile.totalXp, 0);
  cleanup();
});

test('the same session sent twice is saved once', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const b = boot.workouts[1];
  const send = (finishedAt: number) =>
    json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: b.id, date: '2026-11-06', startedAt: 1000, finishedAt, sets: [{ exerciseId: b.items[0].exerciseId, setIndex: 0, reps: 5 }] }) });
  const first = await send(2000);
  assert.equal(first.status, 201);
  // a double tap or a retry after a lost answer: same start, a slightly later end
  const again = await send(3000);
  assert.equal(again.status, 200);
  assert.equal(again.body.id, first.body.id);
  assert.equal(again.body.xp, first.body.xp);
  assert.equal(again.body.profile.totalXp, first.body.profile.totalXp);
  const after = (await json('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(after.recentSessions.length, 1);
  // another session started at another time is still saved
  const other = await json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: b.id, date: '2026-11-06', startedAt: 5000, finishedAt: 6000, sets: [{ exerciseId: b.items[0].exerciseId, setIndex: 0, reps: 5 }] }) });
  assert.equal(other.status, 201);
  assert.notEqual(other.body.id, first.body.id);
  cleanup();
});

test('a session ending in the future (wrong device clock) is saved ending at most 5 minutes from now', async () => {
  const MIN = 60_000;
  let clock = TEST_NOW;
  const { json, db, cleanup } = setup({ now: () => clock });
  const b = (await json('/api/bootstrap?date=2026-11-06')).body.workouts[1];
  const send = (startedAt: number, finishedAt: number, reps = 5) =>
    json('/api/sessions', post({ workoutId: b.id, date: '2026-11-06', startedAt, finishedAt, sets: [{ exerciseId: b.items[0].exerciseId, setIndex: 0, reps, doneAt: startedAt + 1000 }] }));
  const row = (id: number) => ({ ...(db.prepare('SELECT started_at, finished_at FROM sessions WHERE id = ?').get(id) as object) });
  // a normal save is untouched
  const normal = await send(TEST_NOW - 40 * MIN, TEST_NOW - MIN);
  assert.deepEqual(row(normal.body.id), { started_at: TEST_NOW - 40 * MIN, finished_at: TEST_NOW - MIN });
  // the end is clamped, the start (in the past) is kept, so a resend still matches
  const late = await send(TEST_NOW - 10 * MIN, TEST_NOW + 3 * 86_400_000);
  assert.equal(late.status, 201);
  assert.deepEqual(row(late.body.id), { started_at: TEST_NOW - 10 * MIN, finished_at: TEST_NOW + 5 * MIN });
  clock += 20 * MIN;
  const lateAgain = await send(TEST_NOW - 10 * MIN, TEST_NOW + 3 * 86_400_000);
  assert.deepEqual([lateAgain.status, lateAgain.body.id], [200, late.body.id]);
  cleanup();
});

test('a session starting in the future keeps the start as sent, so any resend is a replay', async () => {
  const MIN = 60_000;
  let clock = TEST_NOW;
  const { json, db, cleanup } = setup({ now: () => clock });
  const b = (await json('/api/bootstrap?date=2026-11-06')).body.workouts[1];
  const S = TEST_NOW + 2 * 3_600_000;
  const body = (startedAt: number, finishedAt?: number, reps = 5) =>
    post({ workoutId: b.id, date: '2026-11-06', startedAt, ...(finishedAt === undefined ? {} : { finishedAt }), sets: [{ exerciseId: b.items[0].exerciseId, setIndex: 0, reps, doneAt: startedAt + 1000 }] });
  const rows = () => (db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n;
  const first = await json('/api/sessions', body(S, S + 30 * MIN));
  assert.equal(first.status, 201);
  assert.deepEqual({ ...(db.prepare('SELECT started_at, finished_at FROM sessions WHERE id = ?').get(first.body.id) as object) }, { started_at: S, finished_at: TEST_NOW + 5 * MIN });
  // a day later, real time has passed the device's start: the resend still matches the stored row
  clock += 24 * 3_600_000;
  const again = await json('/api/sessions', body(S, S + 30 * MIN));
  assert.deepEqual([again.status, again.body.id, rows()], [200, first.body.id, 1]);
  // a resend without finishedAt
  const bare = await json('/api/sessions', body(S));
  assert.deepEqual([bare.status, bare.body.id, rows()], [200, first.body.id, 1]);
  // another session of the same workout from the same wrong clock, with another start
  const other = await json('/api/sessions', body(S + 3 * 3_600_000, S + 4 * 3_600_000, 7));
  assert.equal(other.status, 201);
  assert.notEqual(other.body.id, first.body.id);
  assert.equal(rows(), 2);
  cleanup();
});

test('the seeded workouts A/B have a short warm-up that can be edited and removed', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  for (const w of boot.workouts) assert.equal(w.warmup.split('\n').length, 3, w.name);
  assert.match(boot.workouts[0].warmup, /tractions faciles/);
  assert.match(boot.workouts[1].warmup, /dips faciles/);
  const id = boot.workouts[0].id;
  let r = await json(`/api/workouts/${id}`, { method: 'PUT', body: JSON.stringify({ subtitle: 'Tirage' }) });
  assert.equal(r.body.warmup, boot.workouts[0].warmup, 'un PUT sans warmup le conserve');
  r = await json(`/api/workouts/${id}`, { method: 'PUT', body: JSON.stringify({ warmup: '' }) });
  assert.equal(r.body.warmup, '');
  r = await json('/api/workouts', { method: 'POST', body: JSON.stringify({ name: 'Séance C', warmup: ' Corde à sauter ' }) });
  assert.equal(r.body.warmup, 'Corde à sauter');
  cleanup();
});

test('a database from before the warm-up gets it once, without overwriting a personal warm-up or coming back after removal', () => {
  const db = openDb(':memory:');
  db.exec("DELETE FROM settings WHERE key = 'migrated:2026-11-11-echauffement'; ALTER TABLE workouts DROP COLUMN warmup;");
  db.exec("INSERT INTO workouts (name, subtitle, position, created_at) VALUES ('Séance C', '', 2, 0)");
  openDb(db);
  const warm = (name: string) => (db.prepare('SELECT warmup FROM workouts WHERE name = ?').get(name) as { warmup: string }).warmup;
  assert.match(warm('Séance A'), /tractions faciles/);
  assert.match(warm('Séance B'), /dips faciles/);
  assert.equal(warm('Séance C'), '');
  db.exec("UPDATE workouts SET warmup = '' WHERE name = 'Séance A'");
  openDb(db);
  assert.equal(warm('Séance A'), '');
});

test('a database with workout A on the bench moves to the inverted row and the standing curl, only once, without touching workout B; the row sets follow without a weight', () => {
  const db = openDb(':memory:');
  const id = (name: string) => (db.prepare('SELECT id FROM exercises WHERE name = ?').get(name) as { id: number }).id;
  const wid = (name: string) => (db.prepare('SELECT id FROM workouts WHERE name = ?').get(name) as { id: number }).id;
  const [bench, incline, inverted, standing] = [id(NEW_ROW_NAME), id('Curl incliné sur banc'), id('Rowing inversé'), id('Curl haltères debout')];
  // state before: workout A on the bench with weights set, new exercises absent
  db.prepare('UPDATE workout_items SET exercise_id = ?, weight = 16 WHERE exercise_id = ?').run(bench, inverted);
  db.prepare('UPDATE workout_items SET exercise_id = ?, weight = 8 WHERE exercise_id = ?').run(incline, standing);
  db.prepare('DELETE FROM exercises WHERE id IN (?, ?)').run(inverted, standing);
  db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (?, ?, 9, 3, 8, 12, 10)').run(wid('Séance B'), incline);
  const sid = Number(db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, 'Séance A', '2026-11-10', 1, 2, 60)").run(wid('Séance A')).lastInsertRowid);
  db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, ?, ?, 0, 12, NULL, 10)').run(sid, bench, NEW_ROW_NAME);
  db.prepare("INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight) VALUES (?, ?, 'Curl incliné sur banc', 0, 9, NULL, 8)").run(sid, incline);
  db.prepare("DELETE FROM settings WHERE key = 'migrated:2026-11-12-seance-a-sans-banc'").run();

  openDb(db);

  const items = db.prepare(
    `SELECT e.name, e.builtin, e.weighted, i.weight FROM workout_items i JOIN exercises e ON e.id = i.exercise_id
     WHERE i.workout_id = ? ORDER BY i.position`,
  ).all(wid('Séance A')) as Row[];
  assert.deepEqual({ ...items[2] }, { name: 'Rowing inversé', builtin: 1, weighted: 0, weight: null });
  assert.deepEqual({ ...items[4] }, { name: 'Curl haltères debout', builtin: 1, weighted: 1, weight: 8 });
  assert.equal(itemsOf(db, 'Séance B').at(-1)!.name, 'Curl incliné sur banc');
  const sets = db.prepare('SELECT exercise_id, exercise_name, reps, weight FROM session_sets WHERE session_id = ? ORDER BY id').all(sid) as Row[];
  assert.deepEqual({ ...sets[0] }, { exercise_id: id('Rowing inversé'), exercise_name: 'Rowing inversé', reps: 12, weight: null });
  assert.deepEqual({ ...sets[1] }, { exercise_id: incline, exercise_name: 'Curl incliné sur banc', reps: 9, weight: 8 });

  // the user puts the bench row back in workout A: a restart no longer touches it
  db.prepare('UPDATE workout_items SET exercise_id = ? WHERE exercise_id = ?').run(bench, id('Rowing inversé'));
  openDb(db);
  assert.equal(itemsOf(db, 'Séance A')[2].name, NEW_ROW_NAME);
});

test('the end time of each set is saved and read back', async () => {
  const { json, cleanup } = setup();
  const b = (await json('/api/bootstrap?date=2026-11-06')).body.workouts[1];
  const sets = [
    { exerciseId: b.items[0].exerciseId, setIndex: 0, reps: 8, seconds: null, weight: null, doneAt: 60_000 },
    { exerciseId: b.items[0].exerciseId, setIndex: 1, reps: 7, seconds: null, weight: null },
  ];
  const { body } = await json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: b.id, date: '2026-11-06', startedAt: 1, finishedAt: 600_001, sets }) });
  const detail = (await json(`/api/sessions/${body.id}`)).body;
  assert.deepEqual(detail.sets.map((s: { doneAt: number | null }) => s.doneAt), [60_000, null]);
  cleanup();
});

test('a database from before Garmin gets the link columns without losing its sessions', () => {
  const db = openDb(':memory:');
  const w = db.prepare('SELECT id FROM workouts ORDER BY position LIMIT 1').get() as { id: number };
  db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, 'Séance A', '2026-11-09', 1, 2, 60)").run(w.id);
  db.exec('DROP INDEX IF EXISTS sessions_by_garmin; ALTER TABLE sessions DROP COLUMN garmin_activity_id; ALTER TABLE sessions DROP COLUMN garmin_sets_ok; ALTER TABLE sessions DROP COLUMN garmin_error; ALTER TABLE session_sets DROP COLUMN done_at');
  openDb(db);
  const row = db.prepare('SELECT garmin_activity_id, garmin_sets_ok, garmin_error FROM sessions').get() as Row;
  assert.deepEqual({ ...row }, { garmin_activity_id: null, garmin_sets_ok: 0, garmin_error: null });
  assert.equal((db.prepare('PRAGMA table_info(session_sets)').all() as { name: string }[]).some((c) => c.name === 'done_at'), true);
  // two sessions cannot point to the same Garmin activity
  db.prepare("UPDATE sessions SET garmin_activity_id = '42'").run();
  assert.throws(() => db.prepare("INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, garmin_activity_id) VALUES (?, 'Séance A', '2026-11-10', 3, 4, 60, '42')").run(w.id));
});

test('the weekly review compares the requested week with the previous one', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const b = boot.workouts[1];
  const dips = b.items[0].exerciseId;
  const press = b.items[1].exerciseId;
  // each session starts at its own time, as real ones do (25 minutes long)
  const send = (date: string, sets: unknown[]) => {
    const startedAt = Date.parse(`${date}T18:00:00Z`);
    return json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: b.id, date, startedAt, finishedAt: startedAt + 1_500_000, sets }) });
  };
  await send('2026-10-27', [{ exerciseId: dips, setIndex: 0, reps: 6 }, { exerciseId: press, setIndex: 0, reps: 10, weight: 12 }]);
  await send('2026-11-03', [{ exerciseId: dips, setIndex: 0, reps: 8 }, { exerciseId: dips, setIndex: 1, reps: 7 }, { exerciseId: press, setIndex: 0, reps: 8, weight: 12 }]);

  // Friday 6 November → week from Monday 2 to Sunday 8
  const { status, body } = await json('/api/stats/weekly?date=2026-11-06');
  assert.equal(status, 200);
  assert.deepEqual([body.week.start, body.week.end, body.previous.start, body.previous.end], ['2026-11-02', '2026-11-08', '2026-10-26', '2026-11-01']);
  assert.equal(body.week.sessionsDone, 1);
  assert.equal(body.week.sessionsPlanned, 6);
  assert.deepEqual(body.week.sessions, [{ id: 2, workoutId: b.id, workoutName: 'Séance B', date: '2026-11-03', durationSeconds: 1500, xp: 80, setsDone: 3 }]);
  assert.deepEqual(body.week.totals, { sets: 3, reps: 23, seconds: 0, volumeKg: 96, durationSeconds: 1500 });
  assert.deepEqual(body.delta.volumeKg, { abs: -24, pct: -20 });
  assert.deepEqual(body.delta.xp, { abs: 10, pct: 14.3 });
  assert.deepEqual(body.exercises.map((e: { name: string; tendance: string }) => [e.name, e.tendance]), [['Dips', 'progression'], ['Développé incliné', 'recul']]);
  assert.deepEqual(body.records, [{ exerciseId: dips, name: 'Dips', date: '2026-11-03', best: { weight: null, reps: 8, seconds: null }, previousBest: { weight: null, reps: 6, seconds: null } }]);

  // without a date: the server's (2026-11-06 in these tests); invalid date: 400
  assert.equal((await json('/api/stats/weekly')).body.week.start, '2026-11-02');
  assert.equal((await json('/api/stats/weekly?date=2026-11-31')).status, 400);
  assert.equal((await json('/api/stats/weekly?date=demain')).status, 400);
  cleanup();
});

test('stats over a period: defaults, everything, and invalid dates', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  const b = boot.workouts[1];
  const dips = b.items[0].exerciseId;
  const press = b.items[1].exerciseId;
  // each session starts at its own time, as real ones do (25 minutes long)
  const send = (date: string, sets: unknown[]) => {
    const startedAt = Date.parse(`${date}T18:00:00Z`);
    return json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: b.id, date, startedAt, finishedAt: startedAt + 1_500_000, sets }) });
  };
  await send('2026-10-20', [{ exerciseId: dips, setIndex: 0, reps: 6 }, { exerciseId: press, setIndex: 0, reps: 10, weight: 12 }]);
  await send('2026-11-03', [{ exerciseId: dips, setIndex: 0, reps: 8 }, { exerciseId: dips, setIndex: 1, reps: 7 }, { exerciseId: press, setIndex: 0, reps: 8, weight: 12 }]);

  // two weeks up to Friday 6 November, compared with the two weeks before
  const { status, body } = await json('/api/stats?from=2026-10-26&to=2026-11-06&date=2026-11-06');
  assert.equal(status, 200);
  assert.deepEqual([body.from, body.to, body.days, body.all, body.granularity], ['2026-10-26', '2026-11-06', 12, false, 'week']);
  assert.deepEqual(body.totals, { sessions: 1, sets: 3, reps: 23, seconds: 0, volumeKg: 96, durationSeconds: 1500, xp: 80 });
  assert.deepEqual([body.previous.from, body.previous.to, body.previous.totals.sessions], ['2026-10-14', '2026-10-25', 1]);
  assert.deepEqual(body.delta.volumeKg, { abs: -24, pct: -20 });
  assert.deepEqual(body.workouts.map((w: { name: string; sessions: number }) => [w.name, w.sessions]), [['Séance B', 1]]);
  assert.deepEqual(body.exercises.map((e: { name: string; kind: string; points: unknown[] }) => [e.name, e.kind, e.points.length]), [['Dips', 'reps', 1], ['Développé incliné', 'charge', 1]]);

  // without from: everything since the first session; without to or date: the server's day (2026-11-06 in these tests)
  const all = (await json('/api/stats')).body;
  assert.deepEqual([all.from, all.to, all.date, all.all, all.previous, all.totals.sessions], ['2026-10-20', '2026-11-06', '2026-11-06', true, null, 2]);

  assert.equal((await json('/api/stats?from=2026-11-31')).status, 400);
  assert.equal((await json('/api/stats?from=2026-11-07&to=2026-11-06')).status, 400);
  assert.equal((await json('/api/stats?to=demain')).status, 400);
  cleanup();
});

// ---- members (AUTH_MODE=oidc) ----

test('signed out: the API answers 401 with the login URL, health stays open', async () => {
  const { as, cleanup } = setupMembers();
  const anon = as(null);
  for (const [path, init] of [['/api/bootstrap', {}], ['/api/members', {}], ['/api/workouts', post({ name: 'X' })], ['/api/me', put({ name: 'X' })]] as const) {
    const r = await anon(path, init);
    assert.equal(r.status, 401, path);
    assert.deepEqual(r.body, { error: 'signed_out', loginUrl: '/auth/login' }, path);
  }
  assert.deepEqual(await anon('/api/health'), { status: 200, body: { ok: true } });
  cleanup();
});

test('without sign-in (AUTH_MODE=none) the bootstrap names the local member and the member list holds only it', async () => {
  const { json, cleanup } = setup();
  const boot = (await json('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(boot.authMode, 'none');
  assert.deepEqual(boot.me, { id: 1, name: 'Membre', isAdmin: false });
  const members = await json('/api/members');
  assert.deepEqual(members.body, [{ id: 1, name: 'Membre', level: 1, sessions: 0, weekSessions: 0, weekXp: 0, weekRecords: 0, streakWeeks: 0 }]);
  cleanup();
});

test('the bootstrap carries the account link only with sign-in, and only when the provider has an account page', async () => {
  const local = setup();
  assert.equal((await local.json('/api/bootstrap?date=2026-11-06')).body.accountHref, null);
  local.cleanup();
  const plain = setupMembers();
  assert.equal((await plain.as('a')('/api/bootstrap?date=2026-11-06')).body.accountHref, null);
  plain.cleanup();
  const none = setupMembers({ accountHref: () => null });
  assert.equal((await none.as('a')('/api/bootstrap?date=2026-11-06')).body.accountHref, null);
  none.cleanup();
  const linked = setupMembers({ accountHref: () => '/auth/account' });
  assert.equal((await linked.as('a')('/api/bootstrap?date=2026-11-06')).body.accountHref, '/auth/account');
  linked.cleanup();
});

test('the bootstrap carries the home address set for the instance, with or without sign-in, and null without one', async () => {
  const bare = setup();
  assert.equal((await bare.json('/api/bootstrap?date=2026-11-06')).body.homeHref, null);
  bare.cleanup();
  const local = setup({ homeHref: 'https://start.example.com' });
  assert.equal((await local.json('/api/bootstrap?date=2026-11-06')).body.homeHref, 'https://start.example.com');
  local.cleanup();
  const members = setupMembers({ homeHref: 'https://start.example.com' });
  assert.equal((await members.as('a')('/api/bootstrap?date=2026-11-06')).body.homeHref, 'https://start.example.com');
  members.cleanup();
});

test('the admin sees the existing programme, a newcomer starts empty', async () => {
  const { as, cleanup } = setupMembers();
  const admin = (await as('a', { name: 'Ada', admin: true })('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(admin.authMode, 'oidc');
  assert.deepEqual(admin.me, { id: 1, name: 'Ada', isAdmin: true });
  assert.equal(admin.workouts.length, 3);
  assert.equal(admin.today.workoutId, admin.workouts[1].id);
  const bob = (await as('b', { name: 'Bob' })('/api/bootstrap?date=2026-11-06')).body;
  assert.deepEqual(bob.me, { id: 2, name: 'Bob', isAdmin: false });
  assert.equal(bob.workouts.length, 0);
  assert.deepEqual(bob.schedule, [null, null, null, null, null, null, null]);
  assert.equal(bob.today.workoutId, null);
  assert.equal(bob.exercises.length, CATALOG.length, 'the built-in exercises are everyone’s');
  assert.deepEqual(bob.recentSessions, []);
  assert.equal(bob.settings.restSeconds, 90);
  assert.deepEqual(bob.profile, { totalXp: 0, level: 1, levelXp: 0, levelNeeded: 100, sessions: 0 });
  cleanup();
});

test('a member cannot read, change or delete another member’s workout', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { admin: true });
  const bob = as('b');
  const before = (await ada('/api/bootstrap?date=2026-11-06')).body.workouts[0];
  assert.equal((await bob(`/api/workouts/${before.id}`, put({ name: 'Volée', items: [] }))).status, 404);
  assert.equal((await bob(`/api/workouts/${before.id}`, DEL)).status, 404);
  assert.equal((await bob('/api/bootstrap?date=2026-11-06')).body.workouts.length, 0);
  const after = (await ada('/api/bootstrap?date=2026-11-06')).body.workouts[0];
  assert.deepEqual(after, before);
  // same for a custom exercise and its media
  const ex = (await ada('/api/exercises', post({ name: 'Tirage maison', weighted: true }))).body;
  assert.equal((await bob(`/api/exercises/${ex.id}`, put({ name: 'Volé' }))).status, 404);
  assert.equal((await bob(`/api/exercises/${ex.id}`, DEL)).status, 404);
  assert.equal((await bob(`/api/exercises/${ex.id}/media`, DEL)).status, 404);
  assert.equal((await bob('/api/bootstrap?date=2026-11-06')).body.exercises.some((e: { id: number }) => e.id === ex.id), false);
  const mine = (await ada('/api/bootstrap?date=2026-11-06')).body.exercises.find((e: { id: number }) => e.id === ex.id);
  assert.equal(mine.name, 'Tirage maison');
  cleanup();
});

test('a member cannot schedule or train with another member’s workout or custom exercise', async () => {
  const { db, as, cleanup } = setupMembers();
  const ada = as('a', { admin: true });
  const bob = as('b');
  const adaBoot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const adaWorkout = adaBoot.workouts[0].id;
  const custom = (await ada('/api/exercises', post({ name: 'Tirage maison' }))).body.id;
  const builtin = adaBoot.exercises[0].id;
  await bob('/api/bootstrap');
  const count = (sql: string) => (db.prepare(sql).get(2) as { n: number }).n;

  let r = await bob('/api/schedule', put({ days: [adaWorkout, null, null, null, null, null, null] }));
  assert.deepEqual(r, { status: 400, body: { error: 'séance inconnue' } });
  assert.equal(count('SELECT COUNT(*) AS n FROM schedule WHERE user_id = ? AND workout_id IS NOT NULL'), 0);

  r = await bob('/api/workouts', post({ name: 'Ma séance', items: [{ exerciseId: custom, sets: 3 }] }));
  assert.deepEqual(r, { status: 400, body: { error: 'exercice inconnu' } });
  assert.equal(count('SELECT COUNT(*) AS n FROM workouts WHERE user_id = ?'), 0);

  const own = (await bob('/api/workouts', post({ name: 'Ma séance', items: [{ exerciseId: builtin, sets: 3 }] }))).body;
  r = await bob(`/api/workouts/${own.id}`, put({ items: [{ exerciseId: custom, sets: 3 }] }));
  assert.equal(r.status, 400);
  assert.equal((await bob('/api/bootstrap')).body.workouts[0].items[0].exerciseId, builtin);

  r = await bob('/api/sessions', post({ workoutId: adaWorkout, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [{ exerciseId: builtin, setIndex: 0, reps: 5 }] }));
  assert.equal(r.status, 404);
  r = await bob('/api/sessions', post({ workoutId: own.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [{ exerciseId: custom, setIndex: 0, reps: 5 }] }));
  assert.deepEqual(r, { status: 400, body: { error: 'exercice inconnu dans les séries' } });
  assert.equal(count('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?'), 0);
  cleanup();
});

test('two members finishing at the same start time both get a session; the same member sending twice gets one', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { admin: true });
  const bob = as('b');
  const adaBoot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const ex = adaBoot.exercises[0].id;
  const bobWorkout = (await bob('/api/workouts', post({ name: 'Ma séance', items: [{ exerciseId: ex, sets: 1 }] }))).body.id;
  const session = (workoutId: number) => post({ workoutId, date: '2026-11-06', startedAt: 1000, finishedAt: 2000, sets: [{ exerciseId: ex, setIndex: 0, reps: 5 }] });
  const first = await ada('/api/sessions', session(adaBoot.workouts[1].id));
  assert.equal(first.status, 201);
  const other = await bob('/api/sessions', session(bobWorkout));
  assert.equal(other.status, 201);
  assert.notEqual(other.body.id, first.body.id);
  const again = await ada('/api/sessions', session(adaBoot.workouts[1].id));
  assert.equal(again.status, 200);
  assert.equal(again.body.id, first.body.id);
  assert.deepEqual((await ada('/api/bootstrap')).body.recentSessions.map((s: { id: number }) => s.id), [first.body.id]);
  assert.deepEqual((await bob('/api/bootstrap')).body.recentSessions.map((s: { id: number }) => s.id), [other.body.id]);
  cleanup();
});

test('XP and level are per member', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { name: 'Ada', admin: true });
  const bob = as('b', { name: 'Bob' });
  const b = (await ada('/api/bootstrap?date=2026-11-06')).body.workouts[1];
  const sets = Array.from({ length: 6 }, (_, i) => ({ exerciseId: b.items[0].exerciseId, setIndex: i, reps: 5 }));
  const r = await ada('/api/sessions', post({ workoutId: b.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets }));
  assert.equal(r.body.profile.totalXp, 110);
  assert.equal(r.body.profile.level, 2);
  assert.deepEqual((await bob('/api/bootstrap')).body.profile, { totalXp: 0, level: 1, levelXp: 0, levelNeeded: 100, sessions: 0 });
  assert.equal((await ada('/api/bootstrap')).body.profile.totalXp, 110);
  assert.equal((await bob('/api/stats')).body.totals.sessions, 0);
  assert.equal((await ada('/api/stats')).body.totals.sessions, 1);
  assert.equal((await bob('/api/stats/weekly?date=2026-11-06')).body.week.sessionsDone, 0);
  assert.deepEqual((await bob('/api/members')).body, [
    { id: 1, name: 'Ada', level: 2, sessions: 1, weekSessions: 1, weekXp: 110, weekRecords: 0, streakWeeks: 1 },
    { id: 2, name: 'Bob', level: 1, sessions: 0, weekSessions: 0, weekXp: 0, weekRecords: 0, streakWeeks: 0 },
  ]);
  // rest time is personal too
  await bob('/api/settings', put({ restSeconds: 150 }));
  assert.equal((await ada('/api/bootstrap')).body.settings.restSeconds, 90);
  assert.equal((await bob('/api/bootstrap')).body.settings.restSeconds, 150);
  cleanup();
});

test('any member can open another member’s session, only its owner deletes it', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { admin: true });
  const bob = as('b');
  const b = (await ada('/api/bootstrap?date=2026-11-06')).body.workouts[1];
  const id = (await ada('/api/sessions', post({ workoutId: b.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [{ exerciseId: b.items[0].exerciseId, setIndex: 0, reps: 5 }] }))).body.id;
  const seen = await bob(`/api/sessions/${id}`);
  assert.equal(seen.status, 200);
  assert.equal(seen.body.sets.length, 1);
  assert.equal((await bob(`/api/sessions/${id}`, DEL)).status, 404);
  assert.equal((await ada(`/api/sessions/${id}`)).status, 200);
  assert.equal((await ada(`/api/sessions/${id}`, DEL)).status, 200);
  assert.equal((await bob(`/api/sessions/${id}`)).status, 404);
  cleanup();
});

test('copying a programme brings workouts, schedule and custom exercises, without weights, and leaves the source untouched', async () => {
  const { db, as, cleanup } = setupMembers();
  const ada = as('a', { admin: true });
  const bob = as('b');
  const adaBoot = (await ada('/api/bootstrap?date=2026-11-06')).body;
  const custom = (await ada('/api/exercises', post({ name: 'Tirage maison', muscles: 'Dos', weighted: true, notes: 'Lent.' }))).body;
  const a = adaBoot.workouts[0];
  const items = [...a.items.map((i: Body, n: number) => ({ ...i, weight: 20, superset: n === 0 })), { exerciseId: custom.id, sets: 2, targetMin: 8, targetMax: 10, weight: 30, restSeconds: 120, note: 'tirage lent', implement: 'barbell' }];
  await ada(`/api/workouts/${a.id}`, put({ items }));
  const source = (await ada('/api/bootstrap?date=2026-11-06')).body;

  // read-only view of the programme
  const view = await bob('/api/members/1/program');
  assert.equal(view.status, 200);
  assert.deepEqual(view.body.workouts, source.workouts);
  assert.deepEqual(view.body.schedule, source.schedule);
  assert.equal(view.body.exercises.some((e: { id: number }) => e.id === custom.id), true);
  assert.equal((await bob('/api/members/99/program')).status, 404);

  // bob already has a workout and a Sunday
  const builtin = adaBoot.exercises[0].id;
  const own = (await bob('/api/workouts', post({ name: 'Ma séance', items: [{ exerciseId: builtin, sets: 1 }] }))).body.id;
  await bob('/api/schedule', put({ days: [null, null, null, null, null, null, own] }));

  const r = await bob('/api/members/1/program/copy', { method: 'POST' });
  assert.equal(r.status, 200);
  const boot = (await bob('/api/bootstrap?date=2026-11-06')).body;
  assert.deepEqual(boot.workouts.map((w: { name: string }) => w.name), ['Ma séance', 'Séance A', 'Séance B', 'Séance C']);
  assert.deepEqual(boot.workouts[1].items.slice(0, 2).map((i: Body) => i.superset), [true, false], 'the superset comes with the workout');
  const copies = boot.workouts.slice(1);
  assert.equal(copies.every((w: { id: number }) => !source.workouts.some((s: { id: number }) => s.id === w.id)), true, 'new rows');
  assert.equal(copies[0].warmup, source.workouts[0].warmup);
  assert.equal(copies.flatMap((w: Body) => w.items).every((i: { weight: number | null }) => i.weight === null), true, 'weights are not copied');
  const idMap = new Map(source.workouts.map((w: { id: number }, i: number) => [w.id, copies[i].id]));
  assert.deepEqual(boot.schedule, [...source.schedule.slice(0, 6).map((d: number | null) => (d === null ? null : idMap.get(d))), own]);
  const mine = boot.exercises.filter((e: { builtin: boolean }) => !e.builtin);
  assert.equal(mine.length, 1);
  assert.notEqual(mine[0].id, custom.id);
  assert.deepEqual({ ...mine[0], id: 0 }, { ...custom, id: 0 });
  assert.equal(copies[0].items.at(-1).exerciseId, mine[0].id);
  assert.deepEqual(copies[0].items.map((i: Body) => [i.sets, i.targetMin, i.targetMax]), source.workouts[0].items.map((i: Body) => [i.sets, i.targetMin, i.targetMax]));
  // the rest time, the note and the implement of each exercise come along
  assert.deepEqual([copies[0].items.at(-1).restSeconds, copies[0].items.at(-1).note, copies[0].items.at(-1).implement], [120, 'tirage lent', 'barbell']);
  assert.deepEqual([copies[0].items[0].restSeconds, copies[0].items[0].note, copies[0].items[0].implement], [null, '', null]);

  // the source is untouched
  const after = (await ada('/api/bootstrap?date=2026-11-06')).body;
  assert.deepEqual([after.workouts, after.schedule, after.exercises], [source.workouts, source.schedule, source.exercises]);
  assert.equal((db.prepare('SELECT user_id FROM exercises WHERE id = ?').get(custom.id) as { user_id: number }).user_id, 1);

  assert.equal((await ada('/api/members/1/program/copy', { method: 'POST' })).status, 400, 'not from oneself');
  assert.equal((await bob('/api/members/99/program/copy', { method: 'POST' })).status, 404);
  cleanup();
});

test('copying twice does not duplicate the custom exercise', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { admin: true });
  const bob = as('b');
  const a = (await ada('/api/bootstrap?date=2026-11-06')).body.workouts[0];
  const custom = (await ada('/api/exercises', post({ name: 'Tirage maison' }))).body.id;
  await ada(`/api/workouts/${a.id}`, put({ items: [...a.items, { exerciseId: custom, sets: 2 }] }));
  await bob('/api/members/1/program/copy', { method: 'POST' });
  const once = (await bob('/api/bootstrap?date=2026-11-06')).body;
  await bob('/api/members/1/program/copy', { method: 'POST' });
  const twice = (await bob('/api/bootstrap?date=2026-11-06')).body;
  assert.equal(twice.workouts.length, 6);
  assert.deepEqual(twice.schedule, once.schedule, 'days already filled stay as they are');
  const mine = twice.exercises.filter((e: { builtin: boolean }) => !e.builtin);
  assert.equal(mine.length, 1);
  assert.equal(twice.workouts[3].items.at(-1).exerciseId, mine[0].id);
  cleanup();
});

test('renaming: PUT /api/me trims and limits the name', async () => {
  const { as, cleanup } = setupMembers();
  const bob = as('b', { name: 'Bob' });
  let r = await bob('/api/me', put({ name: `  ${'x'.repeat(60)}  ` }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { id: 2, name: 'x'.repeat(40), isAdmin: false });
  r = await bob('/api/me', put({ name: '   ' }));
  assert.equal(r.body.name, 'Membre');
  r = await bob('/api/me', put({ name: ' Robert ' }));
  assert.equal(r.body.name, 'Robert');
  assert.equal((await bob('/api/bootstrap')).body.me.name, 'Robert', 'kept at the next sign-in');
  cleanup();
});

test('each member has their own Garmin link, and a finished session is sent on its owner\'s sync only', async () => {
  const mediaDir = mkdtempSync(join(tmpdir(), 'trainerr-media-'));
  const db = openDb(':memory:');
  const auth: AuthLayer = { mode: 'oidc', identify: (c) => ({ sub: c.req.header('x-sub')!, name: c.req.header('x-sub')!, isAdmin: c.req.header('x-admin') === '1' }) };
  const started: [number, number[] | undefined][] = [];
  const syncs = new Map<number, GarminSync>();
  const fake = (userId: number, name: string | null) => {
    const sync = {
      status: () => ({ available: true, connected: name !== null, name, needsMfa: false, total: 0, sent: 0, pending: 0, running: false, progress: null, error: null }),
      start: (ids?: number[]) => (started.push([userId, ids]), true),
    } as unknown as GarminSync;
    syncs.set(userId, sync);
  };
  fake(1, 'Alex');
  fake(2, null);
  const app = createApp({ db, mediaDir, auth, garmin: (id) => syncs.get(id)!, now: () => Date.parse('2026-11-06T18:00:00Z') });
  const as = (sub: string, admin = false) => async (path: string, init: RequestInit = {}) => {
    const res = await app.request(path, { ...init, headers: { 'content-type': 'application/json', host: 'trainerr.test', 'x-sub': sub, 'x-admin': admin ? '1' : '0', ...(init.headers ?? {}) } });
    return { status: res.status, body: await res.json() };
  };
  const ada = as('a', true);
  const bea = as('b');
  assert.equal((await ada('/api/garmin')).body.name, 'Alex');
  assert.equal((await bea('/api/garmin')).body.name, null);
  assert.equal((await bea('/api/garmin')).body.connected, false);
  // Bea finishes a session: only her sync is asked
  const w = await bea('/api/workouts', post({ name: 'Mine' }));
  const ex = await bea('/api/exercises', post({ name: 'Pompes', mode: 'reps' }));
  const done = await bea('/api/sessions', post({ workoutId: w.body.id, startedAt: Date.parse('2026-11-06T17:00:00Z'), sets: [{ exerciseId: ex.body.id, setIndex: 0, reps: 6 }] }));
  assert.ok(done.status < 300, JSON.stringify(done.body));
  assert.equal(started.length, 1);
  assert.equal(started[0][0], 2);
  assert.deepEqual(started[0][1], [done.body.id]);
  rmSync(mediaDir, { recursive: true, force: true });
});

test('MCP tokens: the secret is shown once, the list is per member, only the owner deletes', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { name: 'Ada', admin: true });
  const bob = as('b', { name: 'Bob' });
  await ada('/api/bootstrap');
  await bob('/api/bootstrap');
  const made = await bob('/api/mcp-tokens', post({ label: '  Laptop  ' }));
  assert.equal(made.status, 201);
  assert.match(made.body.token, /^trn_/);
  const listed = (await bob('/api/mcp-tokens')).body;
  assert.equal(listed.length, 1);
  assert.equal(listed[0].label, 'Laptop');
  assert.equal(JSON.stringify(listed).includes(made.body.token), false);
  assert.deepEqual((await ada('/api/mcp-tokens')).body, []);
  assert.equal((await ada(`/api/mcp-tokens/${made.body.id}`, DEL)).status, 404);
  assert.equal((await bob(`/api/mcp-tokens/${made.body.id}`, DEL)).status, 200);
  assert.equal((await bob(`/api/mcp-tokens/${made.body.id}`, DEL)).status, 404);
  await bob('/api/mcp-tokens', post({}));
  assert.equal((await bob('/api/mcp-tokens')).body[0].label, 'MCP');
  cleanup();
});

test('MCP tokens: the eleventh token is refused', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { name: 'Ada', admin: true });
  for (let i = 0; i < 10; i++) assert.equal((await ada('/api/mcp-tokens', post({ label: `t${i}` }))).status, 201);
  assert.equal((await ada('/api/mcp-tokens', post({ label: 'one too many' }))).status, 400);
  cleanup();
});

test('a catalogue exercise cannot be edited, deleted or get a photo, even by the admin', async () => {
  for (const admin of [true, false]) {
    const { db, app, as, mediaDir, cleanup } = setupMembers();
    const who = as('a', { admin });
    const headers = { host: 'trainerr.test', 'x-sub': 'a', 'x-name': 'a', 'x-admin': admin ? '1' : '0' };
    const upload = async (path: string, form: FormData) => {
      const res = await app.request(path, { method: 'POST', body: form, headers });
      return { status: res.status, body: await res.json() };
    };
    await assertCatalogueLocked(who, upload, db, mediaDir);
    cleanup();
  }
});

test('a photo cannot be uploaded to another member’s custom exercise', async () => {
  const { app, as, mediaDir, cleanup } = setupMembers();
  const ex = (await as('a', { admin: true })('/api/exercises', post({ name: 'Tirage maison' }))).body;
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])], { type: 'image/png' }), 'photo.png');
  const res = await app.request(`/api/exercises/${ex.id}/media`, { method: 'POST', body: form, headers: { host: 'trainerr.test', 'x-sub': 'b', 'x-name': 'b' } });
  assert.equal(res.status, 404);
  assert.deepEqual(readdirSync(mediaDir), []);
  cleanup();
});

test('the equipment profile is saved per member, validated, and restSeconds alone still works', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { name: 'Ada' });
  const bob = as('b', { name: 'Bob' });
  assert.equal((await ada('/api/bootstrap?date=2026-11-06')).body.settings.equipment, null);
  let r = await ada('/api/settings', put({ equipment: { mode: 'home', items: ['dumbbells', 'bodyweight', 'dumbbells'] } }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { restSeconds: 90, equipment: { mode: 'home', items: ['dumbbells'] }, gear: { barbell: null, ezBar: null, dumbbell: null, plates: [] }, notifications: { sessions: 'all', likes: true, review: true } });
  assert.deepEqual((await ada('/api/bootstrap?date=2026-11-06')).body.settings.equipment, { mode: 'home', items: ['dumbbells'] });
  assert.equal((await bob('/api/bootstrap?date=2026-11-06')).body.settings.equipment, null);
  r = await bob('/api/settings', put({ equipment: { mode: 'gym' } }));
  assert.deepEqual(r.body.equipment, { mode: 'gym' });
  assert.deepEqual((await ada('/api/bootstrap?date=2026-11-06')).body.settings.equipment, { mode: 'home', items: ['dumbbells'] });
  r = await ada('/api/settings', put({ equipment: { mode: 'home', items: ['trampoline'] } }));
  assert.deepEqual(r, { status: 400, body: { error: 'matériel invalide' } });
  assert.equal((await ada('/api/settings', put({}))).status, 400);
  r = await ada('/api/settings', put({ restSeconds: 120 }));
  assert.deepEqual(r.body, { restSeconds: 120, equipment: { mode: 'home', items: ['dumbbells'] }, gear: { barbell: null, ezBar: null, dumbbell: null, plates: [] }, notifications: { sessions: 'all', likes: true, review: true } });
  r = await ada('/api/settings', put({ restSeconds: 2, equipment: { mode: 'gym' } }));
  assert.equal(r.status, 400);
  assert.deepEqual((await ada('/api/bootstrap?date=2026-11-06')).body.settings.equipment, { mode: 'home', items: ['dumbbells'] }, 'a refused request changes nothing');
  cleanup();
});

test('PUT /api/settings keeps gym extras and refuses others', async () => {
  const { as, cleanup } = setupMembers();
  const ada = as('a', { name: 'Ada' });
  let r = await ada('/api/settings', put({ equipment: { mode: 'gym', extras: ['exercise-bike', 'reformer'] } }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.equipment, { mode: 'gym', extras: ['reformer', 'exercise-bike'] });
  assert.deepEqual((await ada('/api/bootstrap?date=2026-11-06')).body.settings.equipment, { mode: 'gym', extras: ['reformer', 'exercise-bike'] });
  r = await ada('/api/settings', put({ equipment: { mode: 'gym', extras: ['bench'] } }));
  assert.deepEqual(r, { status: 400, body: { error: 'matériel invalide' } });
  assert.deepEqual((await ada('/api/bootstrap?date=2026-11-06')).body.settings.equipment, { mode: 'gym', extras: ['reformer', 'exercise-bike'] }, 'a refused request changes nothing');
  cleanup();
});

test('workout ids are never reused: delete the newest one, create another, the id is higher', async () => {
  const { json, db, cleanup } = setup();
  const a = (await json('/api/workouts', post({ name: 'Z1' }))).body.id as number;
  const b = (await json('/api/workouts', post({ name: 'Z2' }))).body.id as number;
  assert.ok(b > a);
  assert.equal((await json(`/api/workouts/${b}`, { method: 'DELETE' })).status, 200);
  const c = (await json('/api/workouts', post({ name: 'Z3' }))).body.id as number;
  assert.ok(c > b, `${c} must be above ${b}`);
  assert.equal((db.prepare("SELECT value FROM settings WHERE key = 'workout_id_seq'").get() as { value: string }).value, String(c));
  // a mark behind the table (older data, restored backup) never lowers ids
  db.prepare("DELETE FROM settings WHERE key = 'workout_id_seq'").run();
  const d = (await json('/api/workouts', post({ name: 'Z4' }))).body.id as number;
  assert.ok(d > c);
  cleanup();
});

test('the sets of a finished session can be corrected: values only, records recounted, Garmin sets sent again', async () => {
  const { json, db, cleanup } = setup();
  const b = (await json('/api/bootstrap?date=2026-11-06')).body.workouts[1];
  const ex = b.items[1].exerciseId;
  const save = (startedAt: number, weight: number) =>
    json('/api/sessions', { method: 'POST', body: JSON.stringify({ workoutId: b.id, date: '2026-11-06', startedAt, finishedAt: startedAt + 1000, sets: [{ exerciseId: ex, setIndex: 0, reps: 10, weight }, { exerciseId: ex, setIndex: 1, reps: 9, weight }] }) });
  const first = (await save(1000, 10)).body.id;
  const second = (await save(5000, 12)).body.id;
  const records = (id: number) => (db.prepare('SELECT records FROM sessions WHERE id = ?').get(id) as { records: number }).records;
  assert.equal(records(second), 1);
  db.prepare("UPDATE sessions SET garmin_activity_id = 'a1', garmin_sets_ok = 1 WHERE id = ?").run(first);

  const sets = (await json(`/api/sessions/${first}`)).body.sets;
  assert.equal(typeof sets[0].id, 'number');
  const put = (id: number, body: unknown) => json(`/api/sessions/${id}/sets`, { method: 'PUT', body: JSON.stringify(body) });
  // the weight typed was wrong: 20 kg, not 10
  const r = await put(first, { sets: [{ id: sets[0].id, reps: 10, weight: 20 }, { id: sets[1].id, reps: 8, weight: 20 }] });
  assert.equal(r.status, 200);
  const after = (await json(`/api/sessions/${first}`)).body.sets;
  assert.deepEqual(after.map((s: { reps: number; weight: number }) => [s.reps, s.weight]), [[10, 20], [8, 20]]);
  assert.equal(after[0].exerciseId, ex);
  // the later session no longer beats it
  assert.equal(records(second), 0);
  assert.equal((db.prepare('SELECT garmin_sets_ok FROM sessions WHERE id = ?').get(first) as { garmin_sets_ok: number }).garmin_sets_ok, 0);

  // refused: unknown session, a set of another session, a bad value, nothing to change
  assert.equal((await put(9999, { sets: [{ id: sets[0].id, reps: 1 }] })).status, 404);
  const other = (await json(`/api/sessions/${second}`)).body.sets;
  assert.equal((await put(first, { sets: [{ id: other[0].id, reps: 1 }] })).status, 400);
  assert.equal((await put(first, { sets: [{ id: sets[0].id, reps: -1 }] })).status, 400);
  assert.equal((await put(first, { sets: [{ id: sets[0].id, reps: 5, weight: 5000 }] })).status, 400);
  assert.equal((await put(first, { sets: [] })).status, 400);
  // weight 0 or null clears the load
  assert.equal((await put(first, { sets: [{ id: sets[0].id, reps: 10, weight: 0 }] })).status, 200);
  assert.equal((await json(`/api/sessions/${first}`)).body.sets[0].weight, null);
  cleanup();
});

test('GET /api/body is the member\'s own', async () => {
  const { as, db, cleanup } = setupMembers();
  const ada = as('demo-a', { name: 'Ada' });
  const bob = as('demo-b', { name: 'Bob' });
  await ada('/api/bootstrap?date=2026-11-06');
  await bob('/api/bootstrap?date=2026-11-06');
  const [adaId, bobId] = (db.prepare('SELECT id FROM users ORDER BY id').all() as { id: number }[]).slice(-2).map((u) => u.id);
  for (const d of ['2026-11-01', '2026-11-02', '2026-11-03']) {
    db.prepare("INSERT INTO body_weights (user_id, local_date, kg, source, created_at) VALUES (?, ?, 71, 'manual', 0)").run(adaId, d);
    db.prepare("INSERT INTO body_weights (user_id, local_date, kg, source, created_at) VALUES (?, ?, 90, 'manual', 0)").run(bobId, d);
  }
  let r = await ada('/api/body?from=2026-11-01&to=2026-11-06');
  assert.equal(r.status, 200);
  assert.equal(r.body.metrics.weight.latest, 71);
  assert.deepEqual(r.body.zones, []);
  assert.equal((await bob('/api/body?to=2026-11-06')).body.metrics.weight.latest, 90);
  // without `to`, the period ends today (the app's clock)
  assert.equal((await ada('/api/body')).body.to, '2026-11-06');
  assert.equal((await as(null)('/api/body')).status, 401);
  cleanup();
});

test('GET /api/body: 400 on a bad date', async () => {
  const { json, cleanup } = setup();
  for (const q of ['from=2026-13-01', 'to=nope', 'from=', 'from=2026-11-07&to=2026-11-06']) assert.equal((await json(`/api/body?${q}`)).status, 400, q);
  cleanup();
});

// ---- Pilates: springs on items and sets, a rest of 0 ----
/** A seeded built-in turned into an exercise loaded in springs, for these tests only. */
const springsExercise = (db: ReturnType<typeof openDb>) => {
  const id = (db.prepare("SELECT id FROM exercises WHERE slug = 'pullup'").get() as { id: number }).id;
  db.prepare("UPDATE exercises SET load_kind = 'springs', discipline = 'pilates' WHERE id = ?").run(id);
  return id;
};
const kgExercise = (db: ReturnType<typeof openDb>) => {
  const slug = CATALOG.find((e) => e.weighted && e.mode === 'reps')!.slug;
  return (db.prepare('SELECT id FROM exercises WHERE slug = ?').get(slug) as { id: number }).id;
};

test('springs range on an item', async () => {
  const { json, db, cleanup } = setup();
  const SPRINGS_ID = springsExercise(db);
  const item = (springs: unknown) => ({ exerciseId: SPRINGS_ID, sets: 1, targetMin: 6, targetMax: 10, weight: null, springs });
  let r = await json('/api/workouts', post({ name: 'Reformer', items: [item(0), item(5), item(null)] }));
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.items.map((i: Body) => i.springs), [0, 5, null]);
  const again = (await json('/api/bootstrap?date=2026-11-06')).body.workouts.find((w: Body) => w.id === r.body.id);
  assert.deepEqual(again.items.map((i: Body) => i.springs), [0, 5, null]);
  for (const bad of [6, -1, 2.5, '3']) {
    r = await json('/api/workouts', post({ name: 'Reformer', items: [item(bad)] }));
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(r.body.error, 'ressorts entre 0 et 5');
  }
  cleanup();
});

test('springs on a kilogram exercise are dropped, a weight on a springs exercise is dropped', async () => {
  const { json, db, cleanup } = setup();
  const SPRINGS_ID = springsExercise(db);
  const r = await json('/api/workouts', post({ name: 'Mixte', items: [
    { exerciseId: kgExercise(db), sets: 3, targetMin: 8, targetMax: 12, weight: 20, springs: 3, implement: 'barbell' },
    { exerciseId: SPRINGS_ID, sets: 1, targetMin: 6, targetMax: 10, weight: 20, springs: 2, implement: 'barbell' },
  ] }));
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.items.map((i: Body) => [i.weight, i.springs, i.implement]), [[20, null, 'barbell'], [null, 2, null]]);
  cleanup();
});

test('off strength, repetitions are never saved to failure; a strength item still is', async () => {
  const { json, db, cleanup } = setup();
  const SPRINGS_ID = springsExercise(db);
  const dips = (db.prepare("SELECT id FROM exercises WHERE slug = 'dip'").get() as { id: number }).id;
  const r = await json('/api/workouts', post({ name: 'Mixte', items: [
    { exerciseId: SPRINGS_ID, sets: 1, targetMin: null, targetMax: null, weight: null },
    { exerciseId: SPRINGS_ID, sets: 1, targetMin: 8, targetMax: 12, weight: null },
    { exerciseId: dips, sets: 3, targetMin: null, targetMax: null, weight: null },
  ] }));
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.items.map((i: Body) => [i.targetMin, i.targetMax]), [[6, 10], [8, 12], [null, null]]);
  cleanup();
});

test('a rest of 0 is accepted on an item', async () => {
  const { json, db, cleanup } = setup();
  const base = { exerciseId: springsExercise(db), sets: 1, targetMin: 6, targetMax: 10, weight: null };
  let r = await json('/api/workouts', post({ name: 'Reformer', items: [{ ...base, restSeconds: 0 }, { ...base, restSeconds: 10 }] }));
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.items.map((i: Body) => i.restSeconds), [0, 10]);
  assert.deepEqual((await json('/api/bootstrap?date=2026-11-06')).body.workouts.find((w: Body) => w.id === r.body.id).items[0].restSeconds, 0);
  r = await json('/api/workouts', post({ name: 'Reformer', items: [{ ...base, restSeconds: 5 }] }));
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'repos entre 10 et 600 s, ou 0 pour enchaîner');
  cleanup();
});

test('the general rest refuses 0', async () => {
  const { json, cleanup } = setup();
  const r = await json('/api/settings', put({ restSeconds: 0 }));
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'repos entre 10 et 600 s');
  cleanup();
});

/** A workout with one springs exercise and one kilogram exercise, and a session of it. */
async function springsSession(json: ReturnType<typeof setup>['json'], db: ReturnType<typeof openDb>, sets?: Body[]) {
  const SPRINGS_ID = springsExercise(db);
  const KG_ID = kgExercise(db);
  const w = (await json('/api/workouts', post({ name: 'Reformer', items: [
    { exerciseId: SPRINGS_ID, sets: 1, targetMin: 6, targetMax: 10, weight: null, springs: 3 },
    { exerciseId: KG_ID, sets: 1, targetMin: 8, targetMax: 12, weight: 20 },
  ] }))).body;
  const r = await json('/api/sessions', post({ workoutId: w.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: sets ?? [
    { exerciseId: SPRINGS_ID, setIndex: 0, reps: 8, weight: 12, springs: 3 },
    { exerciseId: KG_ID, setIndex: 0, reps: 10, weight: 20, springs: 4 },
  ] }));
  return { SPRINGS_ID, KG_ID, r };
}

test('springs are saved on the set and come back as the last performance', async () => {
  const { json, db, cleanup } = setup();
  const { SPRINGS_ID, KG_ID, r } = await springsSession(json, db);
  assert.equal(r.status, 201);
  const sets = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  assert.deepEqual(sets.map((s: Body) => [s.springs, s.weight]), [[3, null], [null, 20]]);
  const last = (await json('/api/bootstrap?date=2026-11-06')).body.lastPerformance;
  assert.equal(last[SPRINGS_ID].sets[0].springs, 3);
  assert.equal(last[SPRINGS_ID].sets[0].weight, null);
  assert.deepEqual(last[KG_ID].sets[0], { reps: 10, seconds: null, weight: 20, springs: null });
  cleanup();
});

test('a set posted without springs by an older client is saved', async () => {
  const { json, db, cleanup } = setup();
  const SPRINGS_ID = springsExercise(db);
  const { r } = await springsSession(json, db, [{ exerciseId: SPRINGS_ID, setIndex: 0, reps: 8 }, { exerciseId: SPRINGS_ID, setIndex: 1, reps: 8, springs: 9 }]);
  assert.equal(r.status, 201);
  const sets = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  assert.deepEqual(sets.map((s: Body) => [s.springs, s.weight]), [[null, null], [null, null]]);
  cleanup();
});

test('correcting a session can change the springs', async () => {
  const { json, db, cleanup } = setup();
  const { r } = await springsSession(json, db);
  const sets = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  const fix = (body: unknown) => json(`/api/sessions/${r.body.id}/sets`, put(body));
  // springs on the springs set; springs on the kilogram set are ignored
  let res = await fix({ sets: [{ id: sets[0].id, reps: 8, springs: 1 }, { id: sets[1].id, reps: 10, weight: 20, springs: 5 }] });
  assert.equal(res.status, 200);
  let after = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  assert.deepEqual(after.map((s: Body) => [s.springs, s.weight]), [[1, null], [null, 20]]);
  // absent: unchanged; 0 is a value
  assert.equal((await fix({ sets: [{ id: sets[0].id, reps: 9 }] })).status, 200);
  assert.equal((await json(`/api/sessions/${r.body.id}`)).body.sets[0].springs, 1);
  assert.equal((await fix({ sets: [{ id: sets[0].id, reps: 9, springs: 0 }] })).status, 200);
  after = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  assert.equal(after[0].springs, 0);
  for (const bad of [6, -1, 2.5]) {
    res = await fix({ sets: [{ id: sets[0].id, reps: 8, springs: bad }] });
    assert.equal(res.status, 400, String(bad));
    assert.equal(res.body.error, 'ressorts entre 0 et 5');
  }
  cleanup();
});

test('a session detail tells the discipline of each set', async () => {
  const { json, db, cleanup } = setup();
  const slug = (sl: string) => (db.prepare('SELECT id FROM exercises WHERE slug = ?').get(sl) as { id: number }).id;
  const footwork = slug('reformer-footwork-heels');
  const bike = slug('exercise-bike');
  const KG_ID = kgExercise(db);
  const w = (await json('/api/workouts', post({ name: 'Mixte', items: [
    { exerciseId: KG_ID, sets: 1, targetMin: 8, targetMax: 12, weight: 20 },
    { exerciseId: footwork, sets: 1, targetMin: 6, targetMax: 10, weight: null, springs: 3 },
    { exerciseId: bike, sets: 1, targetMin: 1200, targetMax: 1200, weight: null },
  ] }))).body;
  const r = await json('/api/sessions', post({ workoutId: w.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [
    { exerciseId: KG_ID, setIndex: 0, reps: 10, weight: 20 },
    { exerciseId: footwork, setIndex: 0, reps: 8, springs: 3 },
    { exerciseId: bike, setIndex: 0, seconds: 1200 },
  ] }));
  let sets = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  assert.deepEqual(sets.map((s: Body) => s.discipline), ['strength', 'pilates', 'cardio']);
  // the exercise deleted since: strength
  db.prepare('UPDATE session_sets SET exercise_id = NULL WHERE exercise_id = ?').run(footwork);
  sets = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  assert.deepEqual(sets.map((s: Body) => s.discipline), ['strength', 'strength', 'cardio']);
  cleanup();
});

test('a copied programme keeps springs and a rest of 0', async () => {
  const { db, as, cleanup } = setupMembers();
  const ada = as('a', { admin: true });
  const bob = as('b');
  await ada('/api/bootstrap?date=2026-11-06');
  await bob('/api/bootstrap?date=2026-11-06');
  const SPRINGS_ID = springsExercise(db);
  await ada('/api/workouts', post({ name: 'Reformer', items: [{ exerciseId: SPRINGS_ID, sets: 1, targetMin: 6, targetMax: 10, weight: null, springs: 2, restSeconds: 0 }] }));
  assert.equal((await bob('/api/members/1/program/copy', { method: 'POST' })).status, 200);
  const copy = (await bob('/api/bootstrap?date=2026-11-06')).body.workouts.find((w: Body) => w.name === 'Reformer');
  assert.deepEqual([copy.items[0].springs, copy.items[0].restSeconds], [2, 0]);
  cleanup();
});

test('a Pilates session of 8 sets earns 130 XP', async () => {
  const { json, db, cleanup } = setup();
  const footwork = (db.prepare("SELECT id FROM exercises WHERE slug = 'reformer-footwork-heels'").get() as { id: number }).id;
  const w = (await json('/api/workouts', post({ name: 'Reformer', items: [{ exerciseId: footwork, sets: 8, targetMin: 6, targetMax: 10, weight: null, springs: 3, restSeconds: 0 }] }))).body;
  const sets = Array.from({ length: 8 }, (_, i) => ({ exerciseId: footwork, setIndex: i, reps: 8, springs: 3 }));
  const r = await json('/api/sessions', post({ workoutId: w.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets }));
  assert.equal(r.status, 201);
  assert.equal((db.prepare('SELECT xp FROM sessions WHERE id = ?').get(r.body.id) as { xp: number }).xp, 130);
  cleanup();
});

// ---- durations: at most 10 h, the bound of the correction route ----
const bikeId = (db: ReturnType<typeof openDb>) => (db.prepare("SELECT id FROM exercises WHERE slug = 'exercise-bike'").get() as { id: number }).id;

test('a timed target is at most 36000 s; repetitions and shorter durations are unchanged', async () => {
  const { json, db, cleanup } = setup();
  const BIKE = bikeId(db);
  const ride = (seconds: number) => ({ exerciseId: BIKE, sets: 1, targetMin: seconds, targetMax: seconds, weight: null });
  let r = await json('/api/workouts', post({ name: 'Vélo', items: [ride(36000)] }));
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.items[0].targetMin, r.body.items[0].targetMax], [36000, 36000]);
  for (const item of [ride(36001), { ...ride(1200), targetMax: 36060 }]) {
    r = await json('/api/workouts', post({ name: 'Vélo', items: [item] }));
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'durée visée de 36000 s au plus');
  }
  // a counted exercise keeps its own bounds: a big number of repetitions is not a duration
  r = await json('/api/workouts', post({ name: 'Force', items: [{ exerciseId: kgExercise(db), sets: 3, targetMin: 8, targetMax: 40000, weight: 20 }] }));
  assert.equal(r.status, 201);
  cleanup();
});

test('a set posted with more than 36000 s is saved at 36000 s, and can then be corrected', async () => {
  const { json, db, cleanup } = setup();
  const BIKE = bikeId(db);
  const w = (await json('/api/workouts', post({ name: 'Vélo', items: [{ exerciseId: BIKE, sets: 2, targetMin: 1200, targetMax: 1200, weight: null }] }))).body;
  const r = await json('/api/sessions', post({ workoutId: w.id, date: '2026-11-06', startedAt: 1, finishedAt: 2, sets: [
    { exerciseId: BIKE, setIndex: 0, seconds: 90000 },
    { exerciseId: BIKE, setIndex: 1, seconds: 1200 },
  ] }));
  assert.equal(r.status, 201);
  const sets = (await json(`/api/sessions/${r.body.id}`)).body.sets;
  assert.deepEqual(sets.map((s: Body) => s.seconds), [36000, 1200]);
  const fixed = await json(`/api/sessions/${r.body.id}/sets`, put({ sets: sets.map((s: Body) => ({ id: s.id, seconds: s.seconds, weight: null })) }));
  assert.equal(fixed.status, 200);
  cleanup();
});
