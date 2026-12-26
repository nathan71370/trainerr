/** Shape of a catalogue exercise: the built-in exercises live in code and are synced into the database at start-up. */

export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'core', 'full-body'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = ['bodyweight', 'dumbbells', 'barbell', 'ez-bar', 'bench', 'pull-up-bar', 'dip-station', 'bands', 'kettlebell', 'ab-wheel', 'cable', 'machine', 'smith', 'leg-press', 'reformer', 'reformer-box', 'exercise-bike'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** What an exercise belongs to: the strength catalogue, Pilates on a reformer, or cardio. */
export const DISCIPLINES = ['strength', 'pilates', 'cardio'] as const;
export type Discipline = (typeof DISCIPLINES)[number];

/** What a set is loaded with: kilograms, springs of a reformer, or nothing. Springs are never kilograms. */
export const LOAD_KINDS = ['kg', 'springs', 'none'] as const;
export type LoadKind = (typeof LOAD_KINDS)[number];

/** Springs of a reformer: a set uses 0 to MAX_SPRINGS of them (same constant in client/src/types.ts). */
export const MAX_SPRINGS = 5;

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
  /** absent = 'strength' */
  discipline?: Discipline;
  /** absent = from `weighted`: 'kg' or 'none' */
  load?: LoadKind;
  /** springs exercises only: the springs a new item starts with, 0 to MAX_SPRINGS */
  defaultSprings?: number;
}

export const disciplineOf = (e: Pick<CatalogEntry, 'discipline'>): Discipline => e.discipline ?? 'strength';
export const loadOf = (e: Pick<CatalogEntry, 'load' | 'weighted'>): LoadKind => e.load ?? (e.weighted ? 'kg' : 'none');
