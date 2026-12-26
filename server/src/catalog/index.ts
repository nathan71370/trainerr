import { BY_ANIM } from '../garmin.ts';
import { KNOWN_ANIMS } from './anims.ts';
import { BACK_ENTRIES } from './entries/back.ts';
import { BICEPS_ENTRIES } from './entries/biceps.ts';
import { CARDIO_ENTRIES } from './entries/cardio.ts';
import { CALVES_ENTRIES } from './entries/calves.ts';
import { CHEST_ENTRIES } from './entries/chest.ts';
import { CORE_ENTRIES } from './entries/core.ts';
import { FOREARMS_ENTRIES } from './entries/forearms.ts';
import { FULL_BODY_ENTRIES } from './entries/full-body.ts';
import { GLUTES_ENTRIES } from './entries/glutes.ts';
import { HAMSTRINGS_ENTRIES } from './entries/hamstrings.ts';
import { LEGACY_ENTRIES } from './entries/legacy.ts';
import { PILATES_ENTRIES } from './entries/pilates.ts';
import { QUADRICEPS_ENTRIES } from './entries/quadriceps.ts';
import { SHOULDERS_ENTRIES } from './entries/shoulders.ts';
import { TRICEPS_ENTRIES } from './entries/triceps.ts';
import { DISCIPLINES, disciplineOf, EQUIPMENT, LOAD_KINDS, loadOf, MAX_SPRINGS, MUSCLE_GROUPS, type CatalogEntry } from './types.ts';

export type { CatalogEntry } from './types.ts';

/** Every built-in exercise: all the entries files, concatenated (strength by muscle group, then Pilates, then cardio). */
export const CATALOG: CatalogEntry[] = [
  ...LEGACY_ENTRIES, ...CHEST_ENTRIES, ...BACK_ENTRIES, ...SHOULDERS_ENTRIES, ...BICEPS_ENTRIES, ...TRICEPS_ENTRIES, ...FOREARMS_ENTRIES, ...CORE_ENTRIES,
  ...QUADRICEPS_ENTRIES, ...HAMSTRINGS_ENTRIES, ...GLUTES_ENTRIES, ...CALVES_ENTRIES, ...FULL_BODY_ENTRIES, ...PILATES_ENTRIES, ...CARDIO_ENTRIES,
];

const SLUG = /^[a-z0-9-]{2,48}$/;
const MIN_NOTES = 60;
/** Garmin accepts only the pairs it knows: those of BY_ANIM, or one of their categories with no name. */
const GARMIN_PAIRS = new Set(Object.values(BY_ANIM).map(([c, n]) => `${c}/${n}`));
const GARMIN_CATEGORIES = new Set(Object.values(BY_ANIM).map(([c]) => c));

/** Discipline and load rules of one entry: springs only on Pilates, kilograms only when weighted, no Garmin outside strength. */
function disciplineProblems(e: CatalogEntry): string[] {
  const problems: string[] = [];
  if (e.discipline !== undefined && !(DISCIPLINES as readonly string[]).includes(e.discipline)) return [`unknown discipline ${e.discipline}`];
  if (e.load !== undefined && !(LOAD_KINDS as readonly string[]).includes(e.load)) return [`unknown load ${e.load}`];
  const discipline = disciplineOf(e);
  const load = loadOf(e);
  if ((load === 'kg') !== e.weighted) problems.push(`load 'kg' if and only if weighted (load ${load}, weighted ${e.weighted})`);
  if (load === 'springs') {
    const n = e.defaultSprings;
    if (n === undefined || !Number.isInteger(n) || n < 0 || n > MAX_SPRINGS) problems.push(`defaultSprings must be an integer from 0 to ${MAX_SPRINGS}`);
  } else if (e.defaultSprings !== undefined) problems.push(`defaultSprings only on a springs load`);
  if (discipline === 'pilates' && load !== 'springs') problems.push(`pilates needs load 'springs'`);
  if (discipline === 'pilates' && !e.equipment.includes('reformer')) problems.push(`pilates needs the reformer in its equipment`);
  if (discipline === 'cardio' && (e.mode !== 'time' || load !== 'none')) problems.push(`cardio needs mode 'time' and load 'none'`);
  if (discipline === 'strength' && load === 'springs') problems.push(`strength never has load 'springs'`);
  if (discipline !== 'strength' && e.garmin !== null) problems.push(`Garmin must be null outside strength`);
  return problems;
}

/** Problems of a list of entries; empty when it is valid. */
export function validateCatalog(entries: CatalogEntry[]): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const names = new Set<string>();
  for (const e of entries) {
    const at = `${e.slug} (${e.name})`;
    if (!SLUG.test(e.slug)) problems.push(`${at}: bad slug format`);
    if (slugs.has(e.slug)) problems.push(`${at}: duplicate slug`);
    slugs.add(e.slug);
    if (names.has(e.name)) problems.push(`${at}: duplicate name`);
    names.add(e.name);
    if (!(MUSCLE_GROUPS as readonly string[]).includes(e.group)) problems.push(`${at}: unknown group ${e.group}`);
    if (e.equipment.length === 0) problems.push(`${at}: no equipment`);
    for (const tag of e.equipment) if (!(EQUIPMENT as readonly string[]).includes(tag)) problems.push(`${at}: unknown equipment ${tag}`);
    if (e.anim !== null && !KNOWN_ANIMS.includes(e.anim)) problems.push(`${at}: unknown anim ${e.anim}`);
    if (e.notes.trim().length < MIN_NOTES) problems.push(`${at}: notes shorter than ${MIN_NOTES} characters`);
    if (e.garmin) {
      const [category, name] = e.garmin;
      const ok = name === null ? GARMIN_CATEGORIES.has(category) : GARMIN_PAIRS.has(`${category}/${name}`);
      if (!ok) problems.push(`${at}: Garmin ${category}/${name ?? 'null'} not accepted`);
    }
    problems.push(...disciplineProblems(e).map((p) => `${at}: ${p}`));
  }
  return problems;
}
