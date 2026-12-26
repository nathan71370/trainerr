/**
 * Body weight: one value per member and per day. Private: only its member reads it
 * (never in the feed, the member pages or a copied programme).
 */
import type { DatabaseSync } from 'node:sqlite';
import { isValidDate } from './weekly.ts';

export const MIN_BODY_KG = 20;
export const MAX_BODY_KG = 400;
/** `source` of a value typed by the member; anything else is the name of an import. */
export const MANUAL = 'manual';
/** `source` of the weights imported from the Renpho scale cloud: they rank under `manual` and over any other import. */
export const RENPHO_SOURCE = 'renpho';

/** SQL rank of a source: typed by hand 3, Renpho 2, any other import 1. */
const rank = (col: string) => `CASE ${col} WHEN '${MANUAL}' THEN 3 WHEN '${RENPHO_SOURCE}' THEN 2 ELSE 1 END`;

export interface BodyWeight {
  /** local YYYY-MM-DD */
  date: string;
  kg: number;
  source: string;
}

/** One decimal kept; undefined when it is not a weight between 20 and 400 kg. */
export function cleanBodyKg(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const kg = Math.round(v * 10) / 10;
  return kg >= MIN_BODY_KG && kg <= MAX_BODY_KG ? kg : undefined;
}

/**
 * Stores the body weight of a day. Sources rank: typed by the member (`manual`), then `renpho`, then any other import;
 * a value replaces the stored one only when its source ranks at least as high. Returns true when the value was written.
 * Throws a RangeError on an invalid date, weight or source.
 */
export function recordBodyWeight(db: DatabaseSync, userId: number, date: string, kg: number, source: string, now: number = Date.now()): boolean {
  const clean = cleanBodyKg(kg);
  if (!isValidDate(date)) throw new RangeError('invalid date (YYYY-MM-DD expected)');
  if (clean === undefined) throw new RangeError(`body weight out of range (${MIN_BODY_KG} to ${MAX_BODY_KG} kg)`);
  const from = source.trim().slice(0, 40);
  if (!from) throw new RangeError('source required');
  const r = db
    .prepare(
      `INSERT INTO body_weights (user_id, local_date, kg, source, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, local_date) DO UPDATE SET kg = excluded.kg, source = excluded.source, created_at = excluded.created_at
       WHERE ${rank('excluded.source')} >= ${rank('body_weights.source')}`,
    )
    .run(userId, date, clean, from, now);
  return Number(r.changes) > 0;
}

type Row = { date: string; kg: number; source: string };
const entry = (r: Row): BodyWeight => ({ date: r.date, kg: r.kg, source: r.source });

/** The member's values, oldest first; `from` and `to` (both included) are optional. */
export function listBodyWeights(db: DatabaseSync, userId: number, range: { from?: string; to?: string } = {}): BodyWeight[] {
  const rows = db
    .prepare('SELECT local_date AS date, kg, source FROM body_weights WHERE user_id = ? AND local_date >= ? AND local_date <= ? ORDER BY local_date')
    .all(userId, range.from ?? '0000-00-00', range.to ?? '9999-99-99') as unknown as Row[];
  return rows.map(entry);
}

/** The newest values, newest first. */
export function latestBodyWeights(db: DatabaseSync, userId: number, limit: number): BodyWeight[] {
  const rows = db.prepare('SELECT local_date AS date, kg, source FROM body_weights WHERE user_id = ? ORDER BY local_date DESC LIMIT ?').all(userId, limit) as unknown as Row[];
  return rows.map(entry);
}

export function deleteBodyWeight(db: DatabaseSync, userId: number, date: string): boolean {
  return Number(db.prepare('DELETE FROM body_weights WHERE user_id = ? AND local_date = ?').run(userId, date).changes) > 0;
}

/**
 * The body weight to count on `date`, among values sorted oldest first: the latest one on or before that day,
 * otherwise the earliest one after it; null when there is none at all.
 */
export function bodyWeightAt(sorted: Pick<BodyWeight, 'date' | 'kg'>[], date: string): number | null {
  let found: number | null = null;
  for (const w of sorted) {
    if (w.date > date) return found ?? w.kg;
    found = w.kg;
  }
  return found;
}
