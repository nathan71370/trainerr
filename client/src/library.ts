import { available } from './equipment';
import { MUSCLE_GROUPS, type Equipment, type EquipmentProfile, type Exercise, type MuscleGroup } from './types';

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
};

export interface LibraryFilter {
  query: string;
  group: MuscleGroup | null;
  mineOnly: boolean;
}

/** Lower case, accents removed: "Développé" and "developpe" compare equal. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const groupRank = (g: MuscleGroup | null) => (g === null ? -1 : MUSCLE_GROUPS.indexOf(g));

/** Personal exercises first, then the catalogue by group order, then by name. */
export function sortExercises(list: Exercise[]): Exercise[] {
  return [...list].sort((a, b) => groupRank(a.group) - groupRank(b.group) || a.name.localeCompare(b.name, 'fr'));
}

/** Search (every word, no case or accents), one group (personal ones only without a group), my equipment. */
export function filterExercises(all: Exercise[], f: LibraryFilter, profile: EquipmentProfile | null): Exercise[] {
  const words = fold(f.query).split(/\s+/).filter(Boolean);
  return sortExercises(
    all.filter((ex) => {
      if (f.group !== null && ex.group !== f.group) return false;
      if (f.mineOnly && !available(ex.equipment, profile)) return false;
      if (words.length === 0) return true;
      const name = fold(ex.name);
      return words.every((w) => name.includes(w));
    }),
  );
}

/**
 * What can stand in for `current` during a session: the same muscle group, doable with the member's
 * equipment, not already part of the session. The ones counted the same way (reps or time) come first.
 * A personal exercise has no group: nothing is suggested, the whole library stays one tap away.
 */
export function substitutes(all: Exercise[], current: Exercise, profile: EquipmentProfile | null, inSession: ReadonlySet<number>): Exercise[] {
  if (current.group === null) return [];
  return all
    .filter((ex) => ex.id !== current.id && ex.group === current.group && !inSession.has(ex.id) && available(ex.equipment, profile))
    .sort((a, b) => Number(b.mode === current.mode) - Number(a.mode === current.mode) || a.name.localeCompare(b.name, 'fr'));
}
