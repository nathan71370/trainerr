/** Bars and discs a member owns, and which implement an exercise of a workout is loaded on. */

/** What a weighted exercise is loaded on. `dumbbells`: a pair (the logged weight is one dumbbell's); `dumbbell`: a single one. */
export const IMPLEMENTS = ['barbell', 'ez-bar', 'dumbbells', 'dumbbell', 'none'] as const;
export type Implement = (typeof IMPLEMENTS)[number];

export const isImplement = (v: unknown): v is Implement => typeof v === 'string' && (IMPLEMENTS as readonly string[]).includes(v);

/** The implement of an exercise when the workout does not say: from its catalogue equipment tags (same rule as the client). */
export function autoImplement(equipment: readonly string[]): Implement {
  if (equipment.includes('barbell')) return 'barbell';
  if (equipment.includes('ez-bar')) return 'ez-bar';
  if (equipment.includes('dumbbells')) return 'dumbbells';
  return 'none';
}

/** Stored equipment tags (JSON array, NULL on a member's own exercise) to the automatic implement. */
export function autoImplementOf(equipmentJson: string | null): Implement {
  if (!equipmentJson) return 'none';
  try {
    const tags = JSON.parse(equipmentJson) as unknown;
    return Array.isArray(tags) ? autoImplement(tags.filter((t): t is string => typeof t === 'string')) : 'none';
  } catch {
    return 'none';
  }
}

export interface Plate {
  kg: number;
  /** how many discs of that weight the member owns in total */
  count: number;
}

/** Weights in kg; null = the member does not have that bar. `dumbbell`: one handle with its collars. */
export interface Gear {
  barbell: number | null;
  ezBar: number | null;
  dumbbell: number | null;
  plates: Plate[];
}

export const EMPTY_GEAR: Gear = { barbell: null, ezBar: null, dumbbell: null, plates: [] };

export const MAX_PLATE_LINES = 20;
const round2 = (n: number) => Math.round(n * 100) / 100;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** null/absent = none; a weight from 0 to 50 kg; undefined = invalid */
function barOf(v: unknown): number | null | undefined {
  if (v === null || v === undefined) return null;
  return isNum(v) && v >= 0 && v <= 50 ? round2(v) : undefined;
}

/**
 * Validates the gear coming from the client or from storage. undefined = invalid.
 * Discs: 0.25 to 50 kg, 1 to 40 of each, 20 lines at most; two lines of the same weight are added up; heaviest first.
 */
export function parseGear(v: unknown): Gear | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const g = v as { barbell?: unknown; ezBar?: unknown; dumbbell?: unknown; plates?: unknown };
  const barbell = barOf(g.barbell);
  const ezBar = barOf(g.ezBar);
  const dumbbell = barOf(g.dumbbell);
  if (barbell === undefined || ezBar === undefined || dumbbell === undefined) return undefined;
  const list = g.plates === undefined ? [] : g.plates;
  if (!Array.isArray(list) || list.length > MAX_PLATE_LINES) return undefined;
  const counts = new Map<number, number>();
  for (const raw of list) {
    if (typeof raw !== 'object' || raw === null) return undefined;
    const p = raw as { kg?: unknown; count?: unknown };
    if (!isNum(p.kg) || p.kg < 0.25 || p.kg > 50) return undefined;
    if (!isNum(p.count) || !Number.isInteger(p.count) || p.count < 1 || p.count > 40) return undefined;
    const kg = round2(p.kg);
    const count = (counts.get(kg) ?? 0) + p.count;
    if (count > 40) return undefined;
    counts.set(kg, count);
  }
  const plates = [...counts.entries()].map(([kg, count]) => ({ kg, count })).sort((a, b) => b.kg - a.kg);
  return { barbell, ezBar, dumbbell, plates };
}

/** Stored JSON back to the gear; missing or no longer valid reads as nothing declared. */
export function readGear(raw: string | undefined | null): Gear {
  if (!raw) return EMPTY_GEAR;
  try {
    return parseGear(JSON.parse(raw)) ?? EMPTY_GEAR;
  } catch {
    return EMPTY_GEAR;
  }
}
