import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, validateCatalog } from './index.ts';
import { LEGACY_ENTRIES } from './entries/legacy.ts';
import { PILATES_ENTRIES } from './entries/pilates.ts';
import { CARDIO_ENTRIES } from './entries/cardio.ts';
import { disciplineOf, loadOf, MUSCLE_GROUPS, type CatalogEntry } from './types.ts';
import { SEED_EXERCISES } from '../seed.ts';
import { BY_ANIM } from '../garmin.ts';

const NOTES = 'Une consigne assez longue pour passer la validation du catalogue sans problème.';
const entry = (over: Partial<CatalogEntry> = {}): CatalogEntry => ({
  slug: 'test-entry',
  name: 'Exercice de test',
  group: 'back',
  muscles: 'Dos',
  equipment: ['bodyweight'],
  mode: 'reps',
  weighted: false,
  unilateral: false,
  notes: NOTES,
  anim: 'pullup',
  garmin: ['PULL_UP', 'PULL_UP'],
  ...over,
});
const problemsOf = (entries: CatalogEntry[]) => validateCatalog(entries);
const hasProblem = (entries: CatalogEntry[], re: RegExp) => assert.ok(problemsOf(entries).some((p) => re.test(p)), `${re} not in ${JSON.stringify(problemsOf(entries))}`);

test('the catalogue is valid', () => {
  assert.deepEqual(validateCatalog(CATALOG), []);
  assert.deepEqual(problemsOf([entry()]), [], 'the test entry itself is valid');
});

test('validateCatalog reports each kind of problem', () => {
  hasProblem([entry(), entry({ name: 'Autre nom' })], /slug/);
  hasProblem([entry(), entry({ slug: 'other-slug' })], /nom|name/i);
  for (const slug of ['A-b', 'x', 'with space', 'é-accent', 'a'.repeat(49)]) hasProblem([entry({ slug })], /slug/);
  hasProblem([entry({ group: 'neck' as never })], /group/i);
  hasProblem([entry({ equipment: [] })], /equipment/i);
  hasProblem([entry({ equipment: ['rope' as never] })], /equipment/i);
  hasProblem([entry({ anim: 'moonwalk' })], /anim/i);
  hasProblem([entry({ notes: 'Trop court.' })], /notes/i);
  hasProblem([entry({ garmin: ['PULL_UP', 'MADE_UP'] })], /garmin/i);
  hasProblem([entry({ garmin: ['NOT_A_CATEGORY', null] })], /garmin/i);
  // accepted: a known category with no name, no anim, no Garmin link
  assert.deepEqual(problemsOf([entry({ garmin: ['ROW', null], anim: null }), entry({ slug: 'no-garmin', name: 'Sans Garmin', garmin: null })]), []);
});

test('every entry outside the Pilates and cardio lists is strength, loaded in kg when weighted, else none', () => {
  for (const e of CATALOG.filter((x) => !PILATES_ENTRIES.includes(x) && !CARDIO_ENTRIES.includes(x))) {
    assert.equal(disciplineOf(e), 'strength', e.slug);
    assert.equal(loadOf(e), e.weighted ? 'kg' : 'none', e.slug);
  }
});

test('validateCatalog reports the discipline and load problems', () => {
  const pilates = (over: Partial<CatalogEntry> = {}) => entry({ discipline: 'pilates', load: 'springs', defaultSprings: 2, garmin: null, equipment: ['reformer'], ...over });
  const cardio = (over: Partial<CatalogEntry> = {}) => entry({ discipline: 'cardio', mode: 'time', load: 'none', garmin: null, ...over });
  // accepted: a Pilates entry with its springs, a cardio entry, a strength one with its load said
  assert.deepEqual(problemsOf([pilates({ defaultSprings: 0 }), cardio({ slug: 'bike', name: 'Vélo' }), entry({ slug: 'loaded', name: 'Chargé', weighted: true, load: 'kg' })]), []);
  hasProblem([entry({ discipline: 'yoga' as never })], /discipline/i);
  hasProblem([entry({ load: 'bricks' as never })], /load/i);
  hasProblem([entry({ weighted: true, load: 'none' })], /kg/i);
  hasProblem([entry({ weighted: false, load: 'kg' })], /kg/i);
  hasProblem([pilates({ defaultSprings: undefined })], /defaultSprings/i);
  hasProblem([pilates({ defaultSprings: 6 })], /defaultSprings/i);
  hasProblem([pilates({ defaultSprings: -1 })], /defaultSprings/i);
  hasProblem([pilates({ defaultSprings: 1.5 })], /defaultSprings/i);
  hasProblem([entry({ defaultSprings: 2 })], /defaultSprings/i);
  hasProblem([cardio({ defaultSprings: 2 })], /defaultSprings/i);
  hasProblem([pilates({ load: 'none', defaultSprings: undefined })], /pilates/i);
  hasProblem([cardio({ mode: 'reps' })], /cardio/i);
  hasProblem([cardio({ load: 'springs', defaultSprings: 2 })], /cardio/i);
  hasProblem([entry({ load: 'springs', defaultSprings: 2 })], /strength/i);
  hasProblem([pilates({ garmin: ['CORE', null] })], /garmin/i);
  hasProblem([cardio({ garmin: ['CORE', null] })], /garmin/i);
});

test('every seeded exercise has a legacy entry with the same text', () => {
  for (const s of SEED_EXERCISES) {
    const e = LEGACY_ENTRIES.find((x) => x.name === s.name);
    assert.ok(e, s.name);
    assert.deepEqual(
      { name: e.name, muscles: e.muscles, mode: e.mode, weighted: e.weighted, unilateral: e.unilateral, notes: e.notes, anim: e.anim },
      { name: s.name, muscles: s.muscles, mode: s.mode, weighted: s.weighted, unilateral: s.unilateral, notes: s.notes, anim: s.anim },
    );
    assert.equal(e.slug, s.anim, 'the slug of a legacy entry is its figure');
  }
  assert.equal(LEGACY_ENTRIES.length, SEED_EXERCISES.length + 1);
  const row = LEGACY_ENTRIES.find((x) => x.name === 'Rowing haltère à un bras');
  assert.equal(row?.slug, 'one-arm-row');
  assert.equal(row?.anim, 'row');
  for (const e of LEGACY_ENTRIES) assert.deepEqual(e.garmin, BY_ANIM[e.anim ?? ''], `${e.name}: the Garmin pair of today`);
  for (const e of LEGACY_ENTRIES) assert.ok(CATALOG.includes(e), `${e.name} is in the catalogue`);
});

const HOME_KIT = new Set(['bodyweight', 'dumbbells', 'bench', 'bands']);
const atHome = (e: CatalogEntry) => e.equipment.every((t) => HOME_KIT.has(t));
for (const [group, min, home] of [['chest', 16, 3], ['back', 20, 3], ['shoulders', 16, 3], ['biceps', 12, 3], ['triceps', 12, 3], ['forearms', 5, 2], ['core', 18, 3], ['quadriceps', 16, 3], ['hamstrings', 10, 3], ['glutes', 10, 3], ['calves', 6, 2], ['full-body', 9, 3]] as const) {
  test(`${group} has at least ${min} entries`, () => {
    assert.ok(CATALOG.filter((e) => e.group === group).length >= min, `${CATALOG.filter((e) => e.group === group).length} ${group} entries`);
  });
  test(`${group}: at least ${home} entries need nothing but bodyweight, dumbbells, bench or bands`, () => {
    assert.ok(CATALOG.filter((e) => e.group === group && atHome(e)).length >= home, `${CATALOG.filter((e) => e.group === group && atHome(e)).length} ${group} entries at home`);
  });
}

test('the whole catalogue: about 150 entries and every muscle group filled', () => {
  assert.ok(CATALOG.length >= 150, `${CATALOG.length} entries`);
  for (const group of MUSCLE_GROUPS) assert.ok(CATALOG.some((e) => e.group === group), `${group} is empty`);
});

test('every catalogue entry has an animated figure', () => {
  assert.deepEqual(CATALOG.filter((e) => !e.anim).map((e) => e.slug), []);
});

test('a Pilates entry without the reformer is a problem', () => {
  const pilates = (over: Partial<CatalogEntry> = {}) => entry({ discipline: 'pilates', load: 'springs', defaultSprings: 2, garmin: null, ...over });
  assert.deepEqual(problemsOf([pilates({ equipment: ['reformer', 'reformer-box'] })]), []);
  hasProblem([pilates({ equipment: ['bodyweight'] })], /reformer/i);
  hasProblem([pilates({ equipment: ['reformer-box'] })], /reformer/i);
});

/** The repertoire of the plan, row by row: slug, group, needs the box, mode, default springs, unilateral. Each task appends its rows. */
const PILATES_EXPECTED: [slug: string, group: CatalogEntry['group'], box: boolean, mode: CatalogEntry['mode'], defaultSprings: number, unilateral: boolean][] = [
  ['reformer-footwork-heels', 'quadriceps', false, 'reps', 3, false],
  ['reformer-pulling-straps', 'back', true, 'reps', 1, false],
  ['reformer-footwork-toes', 'quadriceps', false, 'reps', 3, false],
  ['reformer-footwork-v', 'quadriceps', false, 'reps', 3, false],
  ['reformer-footwork-wide', 'glutes', false, 'reps', 3, false],
  ['reformer-footwork-single-leg', 'quadriceps', false, 'reps', 2, true],
  ['reformer-calf-raises', 'calves', false, 'reps', 3, false],
  ['reformer-bridge', 'glutes', false, 'reps', 3, false],
  ['reformer-single-leg-bridge', 'glutes', false, 'reps', 2, true],
  ['reformer-frog', 'glutes', false, 'reps', 2, false],
  ['reformer-leg-circles', 'core', false, 'reps', 2, false],
  ['reformer-leg-lowers', 'hamstrings', false, 'reps', 2, false],
  ['reformer-short-spine', 'core', false, 'reps', 2, false],
  ['reformer-hundred', 'core', false, 'time', 2, false],
  ['reformer-coordination', 'core', false, 'reps', 2, false],
  ['reformer-supine-arm-pulls', 'back', false, 'reps', 2, false],
  ['reformer-supine-arm-circles', 'shoulders', false, 'reps', 1, false],
  ['reformer-rowing-front', 'shoulders', false, 'reps', 1, false],
  ['reformer-rowing-back', 'back', false, 'reps', 1, false],
  ['reformer-chest-expansion', 'back', false, 'reps', 1, false],
  ['reformer-biceps-curl', 'biceps', false, 'reps', 1, false],
  ['reformer-triceps-press', 'triceps', false, 'reps', 1, false],
  ['reformer-hug-a-tree', 'chest', false, 'reps', 1, false],
  ['reformer-side-arm-pull', 'shoulders', false, 'reps', 1, true],
  ['reformer-stomach-massage-round', 'core', false, 'reps', 3, false],
  ['reformer-stomach-massage-flat', 'core', false, 'reps', 3, false],
  ['reformer-mermaid', 'core', false, 'reps', 1, true],
  ['reformer-teaser', 'core', false, 'reps', 1, false],
  ['reformer-t-pull', 'back', true, 'reps', 1, false],
  ['reformer-swan', 'back', true, 'reps', 1, false],
  ['reformer-backstroke', 'core', true, 'reps', 2, false],
  ['reformer-short-box-round-back', 'core', true, 'reps', 4, false],
  ['reformer-short-box-flat-back', 'core', true, 'reps', 4, false],
  ['reformer-short-box-side-reach', 'core', true, 'reps', 4, true],
  ['reformer-hamstring-curl', 'hamstrings', true, 'reps', 1, false],
  ['reformer-long-stretch', 'core', false, 'reps', 2, false],
  ['reformer-down-stretch', 'back', false, 'reps', 2, false],
  ['reformer-up-stretch', 'core', false, 'reps', 2, false],
  ['reformer-elephant', 'hamstrings', false, 'reps', 2, false],
  ['reformer-knee-stretches-round', 'core', false, 'reps', 2, false],
  ['reformer-knee-stretches-arched', 'core', false, 'reps', 2, false],
  ['reformer-scooter', 'glutes', false, 'reps', 2, true],
  ['reformer-side-splits', 'glutes', false, 'reps', 1, false],
  ['reformer-lunge', 'quadriceps', false, 'reps', 1, true],
  ['reformer-side-lying-leg-press', 'glutes', false, 'reps', 2, true],
];

test('every listed Pilates entry has its values', () => {
  for (const [slug, group, box, mode, defaultSprings, unilateral] of PILATES_EXPECTED) {
    const e = CATALOG.find((x) => x.slug === slug);
    assert.ok(e, `${slug} is in the catalogue`);
    assert.deepEqual(
      { group: e.group, equipment: e.equipment, mode: e.mode, defaultSprings: e.defaultSprings, unilateral: e.unilateral, discipline: e.discipline, load: e.load, weighted: e.weighted, garmin: e.garmin, anim: e.anim },
      { group, equipment: box ? ['reformer', 'reformer-box'] : ['reformer'], mode, defaultSprings, unilateral, discipline: 'pilates', load: 'springs', weighted: false, garmin: null, anim: slug },
      slug,
    );
  }
});

test('the Pilates entries are exactly the listed ones, in order', () => {
  assert.deepEqual(PILATES_ENTRIES.map((e) => e.slug), PILATES_EXPECTED.map(([slug]) => slug));
  assert.deepEqual(CATALOG.filter((e) => disciplineOf(e) === 'pilates'), PILATES_ENTRIES);
});

test('45 Pilates entries, 46 new entries in all', () => {
  assert.equal(PILATES_ENTRIES.length, 45);
  assert.equal(CATALOG.filter((e) => disciplineOf(e) !== 'strength').length, 46);
});

test('the Pilates entries needing the box are exactly the eight of the table', () => {
  assert.deepEqual(
    CATALOG.filter((e) => e.equipment.includes('reformer-box')).map((e) => e.slug),
    ['reformer-pulling-straps', 'reformer-t-pull', 'reformer-swan', 'reformer-backstroke', 'reformer-short-box-round-back', 'reformer-short-box-flat-back', 'reformer-short-box-side-reach', 'reformer-hamstring-curl'],
  );
});

test('the bike is the one cardio entry', () => {
  const cardio = CATALOG.filter((e) => disciplineOf(e) === 'cardio');
  assert.deepEqual(cardio, CARDIO_ENTRIES);
  assert.equal(cardio.length, 1);
  const [bike] = cardio;
  assert.deepEqual(
    { slug: bike.slug, name: bike.name, group: bike.group, equipment: bike.equipment, mode: bike.mode, load: bike.load, weighted: bike.weighted, unilateral: bike.unilateral, garmin: bike.garmin, anim: bike.anim },
    { slug: 'exercise-bike', name: 'Vélo d’appartement', group: 'quadriceps', equipment: ['exercise-bike'], mode: 'time', load: 'none', weighted: false, unilateral: false, garmin: null, anim: 'exercise-bike' },
  );
});
