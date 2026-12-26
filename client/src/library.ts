import { available } from './equipment';
import { DISCIPLINES, MUSCLE_GROUPS, type Discipline, type Equipment, type EquipmentProfile, type Exercise, type MuscleGroup } from './types';

export const GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Pectoraux',
  back: 'Dos',
  shoulders: 'Épaules',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Avant-bras',
  quadriceps: 'Quadriceps',
  hamstrings: 'Ischio-jambiers',
  glutes: 'Fessiers',
  calves: 'Mollets',
  core: 'Abdos et tronc',
  'full-body': 'Corps entier',
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  bodyweight: 'Poids du corps',
  dumbbells: 'Haltères',
  barbell: 'Barre',
  'ez-bar': 'Barre EZ',
  bench: 'Banc',
  'pull-up-bar': 'Barre de traction',
  'dip-station': 'Barres de dips',
  bands: 'Élastiques',
  kettlebell: 'Kettlebell',
  'ab-wheel': 'Roue abdominale',
  cable: 'Poulie',
  machine: 'Machines guidées',
  smith: 'Smith machine',
  'leg-press': 'Presse à cuisses',
  reformer: 'Reformer Pilates',
  'reformer-box': 'Box de reformer',
  'exercise-bike': 'Vélo d’appartement',
};

export const DISCIPLINE_LABELS: Record<Discipline, string> = { strength: 'Musculation', pilates: 'Pilates', cardio: 'Cardio' };

export interface LibraryFilter {
  query: string;
  group: MuscleGroup | null;
  mineOnly: boolean;
  discipline: Discipline;
}

/** Lower case, accents removed: "Développé" and "developpe" compare equal. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const groupRank = (g: MuscleGroup | null) => (g === null ? -1 : MUSCLE_GROUPS.indexOf(g));

/** Personal exercises first, then the catalogue by group order, then by name. */
export function sortExercises(list: Exercise[]): Exercise[] {
  return [...list].sort((a, b) => groupRank(a.group) - groupRank(b.group) || a.name.localeCompare(b.name, 'fr'));
}

/**
 * The disciplines the member can pick from, in DISCIPLINES order: strength always, another one as soon as
 * one of its exercises can be done with their equipment. A member who ticks no new machine sees strength only.
 */
export function disciplinesFor(all: Exercise[], profile: EquipmentProfile | null): Discipline[] {
  return DISCIPLINES.filter((d) => d === 'strength' || all.some((ex) => ex.discipline === d && available(ex.equipment, profile)));
}

/** Where the discipline last chosen in the library or the picker is kept (per device). */
export const DISCIPLINE_KEY = 'trainerr.discipline';

/** The discipline to start on: the one stored while the member can still do it, strength otherwise. */
export function startDiscipline(stored: string | null, availableList: Discipline[]): Discipline {
  return availableList.find((d) => d === stored) ?? 'strength';
}

/**
 * The group chips of a discipline: strength keeps the 12, another one shows only the groups it has exercises in, and
 * with "Mon matériel" (`mineOnly`) only those holding an exercise the member can do: no chip opens an empty list.
 */
export function groupsOf(all: Exercise[], discipline: Discipline, profile: EquipmentProfile | null = null, mineOnly = false): MuscleGroup[] {
  if (discipline === 'strength') return [...MUSCLE_GROUPS];
  return MUSCLE_GROUPS.filter((g) => all.some((ex) => ex.discipline === discipline && ex.group === g && (!mineOnly || available(ex.equipment, profile))));
}

/** One discipline, search (every word, no case or accents), one group (personal ones only without a group), my equipment. */
export function filterExercises(all: Exercise[], f: LibraryFilter, profile: EquipmentProfile | null): Exercise[] {
  const words = fold(f.query).split(/\s+/).filter(Boolean);
  return sortExercises(
    all.filter((ex) => {
      if (ex.discipline !== f.discipline) return false;
      if (f.group !== null && ex.group !== f.group) return false;
      if (f.mineOnly && !available(ex.equipment, profile)) return false;
      if (words.length === 0) return true;
      const name = fold(ex.name);
      return words.every((w) => name.includes(w));
    }),
  );
}

/**
 * What can stand in for `current` during a session: the same discipline and muscle group, doable with the member's
 * equipment, not already part of the session. The ones counted the same way (reps or time) come first.
 * A personal exercise has no group: nothing is suggested, the whole library stays one tap away.
 */
export function substitutes(all: Exercise[], current: Exercise, profile: EquipmentProfile | null, inSession: ReadonlySet<number>): Exercise[] {
  if (current.group === null) return [];
  return all
    .filter((ex) => ex.id !== current.id && ex.discipline === current.discipline && ex.group === current.group && !inSession.has(ex.id) && available(ex.equipment, profile))
    .sort((a, b) => Number(b.mode === current.mode) - Number(a.mode === current.mode) || a.name.localeCompare(b.name, 'fr'));
}
