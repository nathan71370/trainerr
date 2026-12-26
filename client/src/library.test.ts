import { describe, expect, test } from 'vitest';
import { DISCIPLINES as SERVER_DISCIPLINES, EQUIPMENT as SERVER_EQUIPMENT, MAX_SPRINGS as SERVER_MAX_SPRINGS, MUSCLE_GROUPS as SERVER_GROUPS } from '../../server/src/catalog/types.ts';
import { KNOWN_ANIMS } from '../../server/src/catalog/anims.ts';
import { DISCIPLINES, EQUIPMENT, MAX_SPRINGS, MUSCLE_GROUPS } from './types';
import { ANIM_LIST } from './anim/catalog';
import { DISCIPLINE_LABELS, EQUIPMENT_LABELS, GROUP_LABELS, disciplinesFor, filterExercises, groupsOf, startDiscipline, substitutes, type LibraryFilter } from './library';
import type { Equipment, EquipmentProfile, Exercise, MuscleGroup } from './types';

describe('exercise library', () => {
  test('the client and the server share the same muscle groups and equipment tags', () => {
    expect([...MUSCLE_GROUPS]).toEqual([...SERVER_GROUPS]);
    expect([...EQUIPMENT]).toEqual([...SERVER_EQUIPMENT]);
  });

  test('the client and the server share the same disciplines and the same spring count', () => {
    expect([...DISCIPLINES]).toEqual([...SERVER_DISCIPLINES]);
    expect(MAX_SPRINGS).toBe(SERVER_MAX_SPRINGS);
  });

  test('the server knows exactly the figures of the client', () => {
    expect([...KNOWN_ANIMS]).toEqual(ANIM_LIST.map((a) => a.slug));
  });
});

const ex = (id: number, name: string, group: MuscleGroup | null, equipment: Equipment[] = []): Exercise => ({
  id, name, muscles: '', mode: 'reps', weighted: false, unilateral: false, notes: '', media: null, anim: null,
  builtin: group !== null, slug: group ? `s${id}` : null, group, equipment, discipline: 'strength', load: 'none', defaultSprings: null,
});
const ALL: Exercise[] = [
  ex(1, 'Squat barre', 'quadriceps', ['barbell']),
  ex(2, 'Développé couché', 'chest', ['barbell', 'bench']),
  ex(3, 'Développé couché aux haltères', 'chest', ['dumbbells', 'bench']),
  ex(4, 'Pompes', 'chest', ['bodyweight']),
  ex(5, 'Mon gainage maison', null),
  ex(6, 'Rowing haltère', 'back', ['dumbbells', 'bench']),
  ex(7, 'Tractions', 'back', ['pull-up-bar']),
  ex(8, 'Abdos express', null),
];
const F = (f: Partial<LibraryFilter>): LibraryFilter => ({ query: '', group: null, mineOnly: false, discipline: 'strength', ...f });
const ids = (list: Exercise[]) => list.map((e) => e.id);

describe('filterExercises', () => {
  test('the query ignores case and accents', () => {
    expect(ids(filterExercises(ALL, F({ query: 'developpe' }), null))).toEqual([2, 3]);
    expect(ids(filterExercises(ALL, F({ query: 'DÉVELOPPÉ' }), null))).toEqual([2, 3]);
  });
  test('every word of the query must match, in any order', () => {
    expect(ids(filterExercises(ALL, F({ query: 'haltères couché' }), null))).toEqual([3]);
    expect(ids(filterExercises(ALL, F({ query: '  couche   developpe ' }), null))).toEqual([2, 3]);
  });
  test('a group keeps that group only and drops personal exercises', () => {
    expect(ids(filterExercises(ALL, F({ group: 'back' }), null))).toEqual([6, 7]);
  });
  test('mineOnly with a home profile keeps what can be done, bodyweight and personal ones included', () => {
    const home = { mode: 'home' as const, items: ['dumbbells', 'bench'] as Equipment[] };
    expect(ids(filterExercises(ALL, F({ mineOnly: true }), home))).toEqual([8, 5, 3, 4, 6]);
    expect(ids(filterExercises(ALL, F({ mineOnly: true }), { mode: 'home', items: [] }))).toEqual([8, 5, 4]);
    expect(filterExercises(ALL, F({ mineOnly: true }), null)).toHaveLength(ALL.length);
  });
  test('personal exercises first, then the catalogue by group order then name', () => {
    expect(ids(filterExercises(ALL, F({}), null))).toEqual([8, 5, 2, 3, 4, 6, 7, 1]);
  });
});

describe('labels', () => {
  test('every muscle group and equipment tag has a French label', () => {
    for (const g of MUSCLE_GROUPS) expect(GROUP_LABELS[g]).toMatch(/\S/);
    for (const t of EQUIPMENT) expect(EQUIPMENT_LABELS[t]).toMatch(/\S/);
    expect(GROUP_LABELS['full-body']).toBe('Corps entier');
    expect(EQUIPMENT_LABELS['ez-bar']).toBe('Barre EZ');
  });
  test('the reformer, its box and the bike', () => {
    expect(EQUIPMENT_LABELS.reformer).toBe('Reformer Pilates');
    expect(EQUIPMENT_LABELS['reformer-box']).toBe('Box de reformer');
    expect(EQUIPMENT_LABELS['exercise-bike']).toBe('Vélo d’appartement');
    expect(DISCIPLINE_LABELS).toEqual({ strength: 'Musculation', pilates: 'Pilates', cardio: 'Cardio' });
  });
});

const PILATES: Exercise = { ...ex(9, 'Footwork', 'quadriceps', ['reformer']), discipline: 'pilates', load: 'springs', defaultSprings: 3 };
const WITH_PILATES = [...ALL, PILATES];

describe('disciplines', () => {
  test('filterExercises keeps one discipline', () => {
    expect(ids(filterExercises(WITH_PILATES, F({}), null))).not.toContain(9);
    expect(ids(filterExercises(WITH_PILATES, F({ discipline: 'strength' }), null))).toEqual(ids(filterExercises(ALL, F({}), null)));
    expect(ids(filterExercises(WITH_PILATES, F({ discipline: 'pilates' }), null))).toEqual([9]);
  });
  test('disciplinesFor: strength always, another one when one of its exercises can be done', () => {
    expect(disciplinesFor(WITH_PILATES, null)).toEqual(['strength']);
    expect(disciplinesFor(WITH_PILATES, { mode: 'gym' })).toEqual(['strength']);
    expect(disciplinesFor(WITH_PILATES, { mode: 'home', items: ['dumbbells'] })).toEqual(['strength']);
    expect(disciplinesFor(WITH_PILATES, { mode: 'gym', extras: ['reformer'] })).toEqual(['strength', 'pilates']);
    expect(disciplinesFor(WITH_PILATES, { mode: 'home', items: ['reformer'] })).toEqual(['strength', 'pilates']);
    expect(disciplinesFor(ALL, { mode: 'gym', extras: ['reformer'] })).toEqual(['strength']);
  });
  test('groupsOf: strength shows the 12 groups, another discipline only the groups it has', () => {
    const bike: Exercise = { ...ex(10, 'Vélo', 'quadriceps', ['exercise-bike']), discipline: 'cardio' };
    expect(groupsOf([...WITH_PILATES, bike], 'cardio')).toEqual(['quadriceps']);
    expect(groupsOf([...WITH_PILATES, bike], 'strength')).toEqual([...MUSCLE_GROUPS]);
    expect(groupsOf(WITH_PILATES, 'pilates')).toEqual(['quadriceps']);
  });
  test('groupsOf with "Mon matériel": off strength, only the groups that hold an exercise the member can do', () => {
    const pilates = (id: number, group: MuscleGroup, equipment: Equipment[]): Exercise => ({ ...ex(id, `P${id}`, group, equipment), discipline: 'pilates', load: 'springs' });
    const list = [...ALL, pilates(20, 'core', ['reformer']), pilates(21, 'back', ['reformer', 'reformer-box']), pilates(22, 'glutes', ['reformer'])];
    const noBox: EquipmentProfile = { mode: 'gym', extras: ['reformer'] };
    expect(groupsOf(list, 'pilates', noBox, true)).toEqual(['glutes', 'core']);
    expect(groupsOf(list, 'pilates', noBox, false)).toEqual(['back', 'glutes', 'core']);
    expect(groupsOf(list, 'pilates', { mode: 'gym', extras: ['reformer', 'reformer-box'] }, true)).toEqual(['back', 'glutes', 'core']);
    // strength keeps its 12 chips, whatever the equipment
    expect(groupsOf(list, 'strength', { mode: 'home', items: [] }, true)).toEqual([...MUSCLE_GROUPS]);
  });
  test('a stored discipline that is no longer available falls back to strength', () => {
    expect(startDiscipline('pilates', ['strength', 'pilates'])).toBe('pilates');
    expect(startDiscipline('pilates', ['strength'])).toBe('strength');
    expect(startDiscipline(null, ['strength', 'pilates'])).toBe('strength');
    expect(startDiscipline('yoga', ['strength', 'pilates'])).toBe('strength');
  });
  test("a member's own exercise (no tags) is strength", () => {
    expect(ids(filterExercises(WITH_PILATES, F({ discipline: 'pilates' }), null))).not.toContain(5);
    expect(ids(filterExercises(WITH_PILATES, F({ discipline: 'strength' }), null))).toContain(5);
  });
});

describe('what can replace an exercise during a session', () => {
  const none = new Set<number>();

  test('same muscle group only, without the exercise itself', () => {
    expect(substitutes(ALL, ALL[1], null, none).map((e) => e.id)).toEqual([3, 4]);
  });

  test('at home, only what the equipment allows', () => {
    expect(substitutes(ALL, ALL[1], { mode: 'home', items: [] }, none).map((e) => e.id)).toEqual([4]);
    expect(substitutes(ALL, ALL[1], { mode: 'home', items: ['dumbbells', 'bench'] }, none).map((e) => e.id)).toEqual([3, 4]);
    expect(substitutes(ALL, ALL[1], { mode: 'gym' }, none).map((e) => e.id)).toEqual([3, 4]);
  });

  test('an exercise already in the session is not suggested again', () => {
    expect(substitutes(ALL, ALL[1], null, new Set([3])).map((e) => e.id)).toEqual([4]);
  });

  test('exercises counted the same way come first', () => {
    const timed = { ...ex(90, 'Aaa tenu', 'chest'), mode: 'time' as const };
    expect(substitutes([...ALL, timed], ALL[1], null, none).map((e) => e.id)).toEqual([3, 4, 90]);
  });

  test('substitutes stay in the discipline', () => {
    const plank = ex(20, 'Gainage', 'core', ['bodyweight']);
    const hundred: Exercise = { ...ex(21, 'Hundred', 'core', ['reformer']), discipline: 'pilates', load: 'springs', defaultSprings: 2 };
    const teaser: Exercise = { ...ex(22, 'Teaser', 'core', ['reformer']), discipline: 'pilates', load: 'springs', defaultSprings: 1 };
    const crunch = ex(23, 'Crunch', 'core', ['bodyweight']);
    const list = [plank, hundred, teaser, crunch];
    const reformer = { mode: 'gym' as const, extras: ['reformer'] as Equipment[] };
    expect(ids(substitutes(list, plank, reformer, none))).toEqual([23]);
    expect(ids(substitutes(list, hundred, reformer, none))).toEqual([22]);
  });

  test('a personal exercise has no group: no suggestion', () => {
    expect(substitutes(ALL, ALL[4], null, none)).toEqual([]);
  });
});
