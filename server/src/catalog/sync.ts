import type { DatabaseSync } from 'node:sqlite';
import { SEED_EXERCISES } from '../seed.ts';
import { LEGACY_ISOLATION_NOTES, LEGACY_LEG_RAISE_NOTES, LEGACY_PULLUP_NOTES, LEGACY_ROW_NAME } from '../migrations.ts';
import { LOCAL_USER_ID } from '../users.ts';
import { CATALOG } from './index.ts';
import { disciplineOf, loadOf, type CatalogEntry } from './types.ts';

const MARKER = 'migrated:catalogue-slugs';

/** Notes of earlier releases, rewritten by the older data migrations: such a row was not edited by its member. */
const EARLIER_NOTES: Record<string, string[]> = {
  Tractions: [LEGACY_PULLUP_NOTES],
  'Relevés de jambes': [LEGACY_LEG_RAISE_NOTES],
  ...Object.fromEntries(Object.entries(LEGACY_ISOLATION_NOTES).map(([name, notes]) => [name, [notes]])),
};

function inTransaction(db: DatabaseSync, run: () => void): void {
  db.exec('BEGIN');
  try {
    run();
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

interface BuiltinRow {
  id: number;
  name: string;
  muscles: string;
  notes: string;
  media: string | null;
  anim: string | null;
}

/**
 * The name each legacy built-in had in the databases from before the catalogue, with its slug.
 * Frozen on purpose: the one-time migration below must keep finding those old rows even if an
 * entry of entries/legacy.ts is renamed later. Renaming an entry is a conscious decision, so
 * the test of this file fails until this map is looked at (it keeps the OLD name).
 */
export const FROZEN_LEGACY_SLUGS: ReadonlyMap<string, string> = new Map([
  ['Tractions', 'pullup'],
  ['Chin-ups', 'chinup'],
  ['Rowing buste appuyé sur banc incliné', 'chest-row'],
  ['Oiseau buste penché', 'reverse-fly'],
  ['Curl incliné sur banc', 'incline-curl'],
  ['Relevés de jambes', 'leg-raise'],
  ['Dips', 'dip'],
  ['Développé incliné', 'incline-press'],
  ['Développé épaules assis', 'shoulder-press'],
  ['Élévations latérales', 'lateral-raise'],
  ['Gainage', 'plank'],
  ['Rowing inversé', 'inverted-row'],
  ['Curl haltères debout', 'standing-curl'],
  ['Tractions négatives', 'negative-pullup'],
  ['Roue abdominale', 'ab-wheel'],
  ['Curl marteau', 'hammer-curl'],
  ['Extension triceps au-dessus de la tête', 'triceps-extension'],
  ['Pompes sur poignées', 'deficit-pushup'],
  ['Gainage long levier', 'long-plank'],
  ['Fente bulgare', 'bulgarian-split-squat'],
  ['Soulevé de terre jambes tendues', 'rdl'],
  ['Squat goblet', 'goblet-squat'],
  ['Mollets sur une marche', 'calf-raise'],
  ['Rowing haltère à un bras', 'one-arm-row'],
]);

/** Slug of the legacy entry an untouched built-in row stands for, or null if the row was edited. */
function legacySlugOf(row: BuiltinRow): string | null {
  if (row.media !== null) return null;
  const slug = FROZEN_LEGACY_SLUGS.get(row.name);
  if (!slug) return null;
  // the one-arm row left the seed long ago: its name is enough
  if (row.name === LEGACY_ROW_NAME) return slug;
  const seed = SEED_EXERCISES.find((e) => e.name === row.name);
  if (!seed) return null;
  const notesOk = row.notes === seed.notes || (EARLIER_NOTES[row.name] ?? []).includes(row.notes);
  return notesOk && row.muscles === seed.muscles && row.anim === seed.anim ? slug : null;
}

/**
 * Once: each built-in row without a slug either gets the slug of its legacy entry (unedited,
 * no photo) or becomes member 1's own exercise, same id and content (it was edited by hand).
 */
export function migrateBuiltinsToCatalog(db: DatabaseSync): void {
  if (db.prepare('SELECT 1 FROM settings WHERE key = ?').get(MARKER)) return;
  inTransaction(db, () => {
    const rows = db.prepare('SELECT id, name, muscles, notes, media, anim FROM exercises WHERE builtin = 1 AND slug IS NULL ORDER BY id').all() as unknown as BuiltinRow[];
    const taken = new Set((db.prepare('SELECT slug FROM exercises WHERE slug IS NOT NULL').all() as { slug: string }[]).map((r) => r.slug));
    const setSlug = db.prepare('UPDATE exercises SET slug = ? WHERE id = ?');
    const toMember = db.prepare('UPDATE exercises SET builtin = 0, user_id = ? WHERE id = ?');
    for (const row of rows) {
      const slug = legacySlugOf(row);
      // a second untouched copy of the same exercise (never seen) is kept as the member's own
      if (slug !== null && !taken.has(slug)) {
        setSlug.run(slug, row.id);
        taken.add(slug);
      } else {
        toMember.run(LOCAL_USER_ID, row.id);
      }
    }
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(MARKER, String(Date.now()));
  });
}

interface CatalogRow {
  id: number;
  name: string;
  muscles: string;
  muscle_group: string | null;
  equipment: string | null;
  mode: string;
  weighted: number;
  unilateral: number;
  notes: string;
  anim: string | null;
  garmin_category: string | null;
  garmin_name: string | null;
  discipline: string;
  load_kind: string | null;
}

/** Column values of an entry, in the order of the UPDATE and INSERT below. */
function valuesOf(e: CatalogEntry) {
  return {
    name: e.name,
    muscles: e.muscles,
    muscle_group: e.group,
    equipment: JSON.stringify(e.equipment),
    mode: e.mode,
    weighted: e.weighted ? 1 : 0,
    unilateral: e.unilateral ? 1 : 0,
    notes: e.notes,
    anim: e.anim,
    garmin_category: e.garmin?.[0] ?? null,
    garmin_name: e.garmin?.[1] ?? null,
    discipline: disciplineOf(e),
    load_kind: loadOf(e),
  };
}

/**
 * Every start: each entry is upserted by slug, a row already there is updated in place
 * (same id), a missing one is inserted as a built-in. A row whose slug left the catalogue is left alone.
 */
export function syncCatalog(db: DatabaseSync, entries: CatalogEntry[] = CATALOG): void {
  inTransaction(db, () => {
    const find = db.prepare('SELECT id, name, muscles, muscle_group, equipment, mode, weighted, unilateral, notes, anim, garmin_category, garmin_name, discipline, load_kind FROM exercises WHERE slug = ?');
    const update = db.prepare(
      `UPDATE exercises SET name = ?, muscles = ?, muscle_group = ?, equipment = ?, mode = ?, weighted = ?, unilateral = ?, notes = ?, anim = ?,
       garmin_category = ?, garmin_name = ?, discipline = ?, load_kind = ? WHERE id = ?`,
    );
    const insert = db.prepare(
      `INSERT INTO exercises (slug, name, muscles, muscle_group, equipment, mode, weighted, unilateral, notes, anim, garmin_category, garmin_name, discipline, load_kind, media, builtin, created_at, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, NULL)`,
    );
    const now = Date.now();
    for (const e of entries) {
      const v = valuesOf(e);
      const row = find.get(e.slug) as CatalogRow | undefined;
      const values = Object.values(v);
      if (!row) insert.run(e.slug, ...values, now);
      else if ((Object.keys(v) as (keyof typeof v)[]).some((k) => row[k] !== v[k])) update.run(...values, row.id);
    }
  });
}
