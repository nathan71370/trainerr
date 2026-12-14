/** Shape of a catalogue exercise: the built-in exercises live in code and are synced into the database at start-up. */

export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'core', 'full-body'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = ['bodyweight', 'dumbbells', 'barbell', 'ez-bar', 'bench', 'pull-up-bar', 'dip-station', 'bands', 'kettlebell', 'ab-wheel', 'cable', 'machine', 'smith', 'leg-press'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export interface CatalogEntry {
  /** ^[a-z0-9-]{2,48}$, stable for ever: the database row is found by it */
  slug: string;
  /** French, unique in the catalogue */
  name: string;
  group: MuscleGroup;
  /** French free text, e.g. 'Dos, biceps' */
  muscles: string;
  /** at least one */
  equipment: Equipment[];
  mode: 'reps' | 'time';
  weighted: boolean;
  unilateral: boolean;
  /** instructions, in French */
  notes: string;
  /** a slug of KNOWN_ANIMS */
  anim: string | null;
  garmin: [category: string, name: string | null] | null;
}
