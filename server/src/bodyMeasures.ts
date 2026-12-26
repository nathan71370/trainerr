/**
 * Body-composition measurements imported from a scale cloud. Private: only their member reads them
 * (never in the feed, the member pages or a copied programme). `raw` keeps the source row without its personal fields and never leaves the server.
 */
import type { DatabaseSync } from 'node:sqlite';
import { MAX_BODY_KG, MIN_BODY_KG, RENPHO_SOURCE } from './bodyWeight.ts';
import { isValidDate } from './weekly.ts';

/** `source` of the measurements imported from the Renpho cloud. */
export const RENPHO = RENPHO_SOURCE;

export interface BodyMeasure {
  /** the measurement id at the source, as text (ids have 19 digits) */
  sourceId: string;
  /** ms */
  measuredAt: number;
  /** local YYYY-MM-DD */
  date: string;
  weightKg: number | null;
  fatPct: number | null;
  muscleKg: number | null;
  skeletalMuscleKg: number | null;
  waterPct: number | null;
  boneKg: number | null;
  visceral: number | null;
  bmrKcal: number | null;
  bodyAge: number | null;
  laMuscleKg: number | null;
  raMuscleKg: number | null;
  trunkMuscleKg: number | null;
  llMuscleKg: number | null;
  rlMuscleKg: number | null;
  laFatKg: number | null;
  raFatKg: number | null;
  trunkFatKg: number | null;
  llFatKg: number | null;
  rlFatKg: number | null;
}

/** A number, or a numeric string; null for anything else. */
function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** The number when it lies in [min, max], else null. */
function within(v: unknown, min: number, max: number): number | null {
  const n = num(v);
  return n !== null && n >= min && n <= max ? n : null;
}

function idOf(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() !== '' && v.length <= 64 ? v.trim() : null;
  return typeof v === 'number' && Number.isSafeInteger(v) ? String(v) : null;
}

/** The local day: the date of `localCreatedAt`, else the day of the instant in `timeZone`, else its UTC day. */
function localDay(ms: number, timeZone: unknown, localCreatedAt: unknown): string {
  if (typeof localCreatedAt === 'string') {
    const m = /^(\d{4}-\d{2}-\d{2})[ T]\d{2}:\d{2}(?::\d{2})?/.exec(localCreatedAt.trim());
    if (m && isValidDate(m[1])) return m[1];
  }
  if (typeof timeZone === 'string' && timeZone.trim() !== '') {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone.trim(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
    } catch {
      // a zone Intl does not know: UTC below
    }
  }
  return new Date(ms).toISOString().slice(0, 10);
}

/** null when the row has no usable id, time or weight */
export function measureOf(raw: Record<string, unknown>): BodyMeasure | null {
  const sourceId = idOf(raw.id);
  const ts = num(raw.timeStamp);
  const weightKg = within(raw.weight, MIN_BODY_KG, MAX_BODY_KG);
  if (sourceId === null || ts === null || ts <= 0 || weightKg === null) return null;
  const measuredAt = Math.round(ts > 1e11 ? ts : ts * 1000);
  if (Number.isNaN(new Date(measuredAt).getTime())) return null;
  return {
    sourceId,
    measuredAt,
    date: localDay(measuredAt, raw.timeZone, raw.localCreatedAt),
    weightKg,
    fatPct: within(raw.bodyfat, 2, 75),
    // `sinew` is the muscle mass in kg; `muscle` is the skeletal muscle percentage (settled by the probe)
    muscleKg: within(raw.sinew, 15, 0.9 * weightKg),
    skeletalMuscleKg: within(raw.smmMass, 10, 0.7 * weightKg),
    waterPct: within(raw.water, 20, 85),
    boneKg: within(raw.bone, 0.5, 8),
    visceral: within(raw.visfat, 1, 60),
    bmrKcal: within(raw.bmr, 500, 6000),
    bodyAge: within(raw.bodyage, 5, 120),
    laMuscleKg: within(raw.laMuscleMass, 0.3, 40),
    raMuscleKg: within(raw.raMuscleMass, 0.3, 40),
    trunkMuscleKg: within(raw.tMuscleMass, 5, 80),
    llMuscleKg: within(raw.llMuscleMass, 0.3, 40),
    rlMuscleKg: within(raw.rlMuscleMass, 0.3, 40),
    laFatKg: within(raw.laBodyFatMass, 0, 40),
    raFatKg: within(raw.raBodyFatMass, 0, 40),
    trunkFatKg: within(raw.tBodyFatMass, 0, 80),
    llFatKg: within(raw.llBodyFatMass, 0, 40),
    rlFatKg: within(raw.rlBodyFatMass, 0, 40),
  };
}

const COLUMNS: [column: string, key: keyof BodyMeasure][] = [
  ['weight_kg', 'weightKg'], ['fat_pct', 'fatPct'], ['muscle_kg', 'muscleKg'], ['skeletal_muscle_kg', 'skeletalMuscleKg'],
  ['water_pct', 'waterPct'], ['bone_kg', 'boneKg'], ['visceral', 'visceral'], ['bmr_kcal', 'bmrKcal'], ['body_age', 'bodyAge'],
  ['la_muscle_kg', 'laMuscleKg'], ['ra_muscle_kg', 'raMuscleKg'], ['trunk_muscle_kg', 'trunkMuscleKg'],
  ['ll_muscle_kg', 'llMuscleKg'], ['rl_muscle_kg', 'rlMuscleKg'],
  ['la_fat_kg', 'laFatKg'], ['ra_fat_kg', 'raFatKg'], ['trunk_fat_kg', 'trunkFatKg'], ['ll_fat_kg', 'llFatKg'], ['rl_fat_kg', 'rlFatKg'],
];

const PERSONAL_KEYS = new Set(['birthday', 'height', 'gender', 'mac', 'measureAge']);

/** the row minus the personal fields the cloud sends along (date of birth, height, gender, the scale's address, names and contacts) */
export function withoutPersonal(raw: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !PERSONAL_KEYS.has(key) && !/name|email|phone/i.test(key)));
}

/** inserts what is new (same user, source, sourceId = already known); returns how many were new */
export function saveMeasures(db: DatabaseSync, userId: number, source: string, rows: { measure: BodyMeasure; raw: Record<string, unknown> }[]): number {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO body_measures (user_id, source, source_id, measured_at, local_date, ${COLUMNS.map((c) => c[0]).join(', ')}, raw)
     VALUES (?, ?, ?, ?, ?, ${COLUMNS.map(() => '?').join(', ')}, ?)`,
  );
  let added = 0;
  db.exec('BEGIN');
  try {
    for (const { measure: m, raw } of rows) {
      const r = insert.run(userId, source, m.sourceId, m.measuredAt, m.date, ...COLUMNS.map(([, key]) => m[key] as number | null), JSON.stringify(withoutPersonal(raw)));
      added += Number(r.changes);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return added;
}

/** Those of `ids` already stored for this member and source. */
export function knownIds(db: DatabaseSync, userId: number, source: string, ids: string[]): Set<string> {
  const known = new Set<string>();
  const stmt = db.prepare('SELECT 1 FROM body_measures WHERE user_id = ? AND source = ? AND source_id = ?');
  for (const id of ids) if (stmt.get(userId, source, id)) known.add(id);
  return known;
}

type Row = Record<string, number | string | null>;
const measureOfRow = (r: Row): BodyMeasure => {
  const m: Record<string, unknown> = { sourceId: r.source_id, measuredAt: r.measured_at, date: r.local_date };
  for (const [column, key] of COLUMNS) m[key] = r[column];
  return m as unknown as BodyMeasure;
};

/** the first measurement of each local day, oldest first; `from` and `to` (both included) are optional */
export function dayMeasures(db: DatabaseSync, userId: number, range: { from?: string; to?: string } = {}): BodyMeasure[] {
  const rows = db
    .prepare(
      `SELECT * FROM body_measures WHERE user_id = ? AND local_date >= ? AND local_date <= ?
       ORDER BY local_date, measured_at, source, source_id`,
    )
    .all(userId, range.from ?? '0000-00-00', range.to ?? '9999-99-99') as unknown as Row[];
  const days: BodyMeasure[] = [];
  for (const r of rows) if (days.length === 0 || days[days.length - 1].date !== r.local_date) days.push(measureOfRow(r));
  return days;
}

/** the local day of the member's newest measurement, null without any */
export function lastMeasureDate(db: DatabaseSync, userId: number): string | null {
  const r = db.prepare('SELECT local_date FROM body_measures WHERE user_id = ? ORDER BY measured_at DESC, source_id DESC LIMIT 1').get(userId) as { local_date: string } | undefined;
  return r?.local_date ?? null;
}

export function countMeasures(db: DatabaseSync, userId: number, source: string): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM body_measures WHERE user_id = ? AND source = ?').get(userId, source) as { n: number }).n;
}

/** removes the measures of a source and the body_weights rows of that source */
export function deleteMeasures(db: DatabaseSync, userId: number, source: string): void {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM body_measures WHERE user_id = ? AND source = ?').run(userId, source);
    db.prepare('DELETE FROM body_weights WHERE user_id = ? AND source = ?').run(userId, source);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
