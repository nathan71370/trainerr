/**
 * Discs to load: from the weight to prepare, what the exercise is loaded on and the bars and discs the member
 * owns, the discs to put on each side. Pure: no state, nothing read from the app.
 */
import type { Exercise, Gear, Implement, Plate, WorkoutItem } from './types';

/** The implement of an exercise when the workout does not say: from its catalogue equipment tags (same rule as the server). */
export function autoImplement(equipment: readonly string[]): Implement {
  if (equipment.includes('barbell')) return 'barbell';
  if (equipment.includes('ez-bar')) return 'ez-bar';
  if (equipment.includes('dumbbells')) return 'dumbbells';
  return 'none';
}

/** What an exercise of a workout is loaded on: the choice made in the workout, otherwise the automatic one. */
export const implementOf = (item: Pick<WorkoutItem, 'implement'>, exercise: Pick<Exercise, 'equipment'>): Implement => item.implement ?? autoImplement(exercise.equipment);

export const IMPLEMENT_LABELS: Record<Implement, string> = {
  barbell: 'Barre',
  'ez-bar': 'Barre EZ',
  dumbbells: 'Deux haltères',
  dumbbell: 'Un haltère',
  none: 'Aucun',
};

export type Plates =
  /** the weight can be made: the discs of each side, heaviest first (none = the bar alone) */
  | { reachable: true; bar: number; perSide: Plate[] }
  /** the bar alone is already heavier than the weight asked */
  | { reachable: false; bar: number; tooLight: true }
  /** it cannot be made exactly: the nearest weights that can, under and over (null = none on that side) */
  | { reachable: false; bar: number; tooLight: false; below: number | null; above: number | null };

/** Weight of the empty bar (or of one empty dumbbell) for an implement; null = not declared, or no bar at all. */
export function barOf(implement: Implement, gear: Gear): number | null {
  if (implement === 'barbell') return gear.barbell;
  if (implement === 'ez-bar') return gear.ezBar;
  if (implement === 'dumbbells' || implement === 'dumbbell') return gear.dumbbell;
  return null;
}

/** Hundredths of a kilo, as an integer: sums of 1.25 and 0.5 stay exact. */
const cents = (kg: number) => Math.round(kg * 100);

/**
 * The discs to put on each side to make `target` kg (for dumbbells: the weight of ONE dumbbell).
 * A bar takes each disc twice (one per side), a pair of dumbbells four times; the counts owned are respected.
 * null = nothing to say: no implement, its bar or the discs not declared.
 * Exact search over the weights one side can carry (the sets are tiny): largest-first alone goes wrong with few discs.
 */
export function platesFor(target: number, implement: Implement, gear: Gear): Plates | null {
  const bar = barOf(implement, gear);
  if (bar === null || gear.plates.length === 0 || !Number.isFinite(target) || target <= 0) return null;
  const goal = cents(target) - cents(bar);
  if (goal < 0) return { reachable: false, bar, tooLight: true };
  // discs of one weight that fit on ONE side of ONE bar
  const copies = implement === 'dumbbells' ? 4 : 2;
  const discs = [...gear.plates]
    .sort((a, b) => b.kg - a.kg)
    .map((p) => ({ kg: p.kg, w: cents(p.kg), max: Math.floor(p.count / copies) }))
    .filter((d) => d.max > 0 && d.w > 0);
  const side = goal / 2;
  // a heavier side that can be made stays so while discs are taken off, down to within one disc of `side`: no need to look further
  const cap = Math.floor(side) + Math.max(0, ...discs.map((d) => d.w));

  type Way = { n: number; counts: number[] };
  let ways = new Map<number, Way>([[0, { n: 0, counts: discs.map(() => 0) }]]);
  discs.forEach((d, i) => {
    const next = new Map(ways);
    for (const [sum, way] of ways) {
      for (let k = 1; k <= d.max; k++) {
        const s = sum + k * d.w;
        if (s > cap) break;
        const known = next.get(s);
        // fewest discs; at equal count the first found stays, which uses the heavier discs
        if (!known || way.n + k < known.n) {
          const counts = [...way.counts];
          counts[i] = k;
          next.set(s, { n: way.n + k, counts });
        }
      }
    }
    ways = next;
  });

  const exact = Number.isInteger(side) ? ways.get(side) : undefined;
  if (exact) return { reachable: true, bar, perSide: discs.map((d, i) => ({ kg: d.kg, count: exact.counts[i] })).filter((p) => p.count > 0) };
  let below: number | null = null;
  let above: number | null = null;
  for (const s of ways.keys()) {
    if (s < side && (below === null || s > below)) below = s;
    if (s > side && (above === null || s < above)) above = s;
  }
  const total = (s: number | null) => (s === null ? null : (cents(bar) + 2 * s) / 100);
  return { reachable: false, bar, tooLight: false, below: total(below), above: total(above) };
}

/** « 1,25 », « 20 »: a weight the French way, two decimals at most, without its unit. */
export function kgText(kg: number): string {
  return String(Math.round(kg * 100) / 100).replace('.', ',');
}

const BAR_NAMES: Record<Exclude<Implement, 'none'>, { name: string; alone: string }> = {
  barbell: { name: 'Barre', alone: 'La barre seule' },
  'ez-bar': { name: 'Barre EZ', alone: 'La barre EZ seule' },
  dumbbells: { name: 'Poignée', alone: 'La poignée seule' },
  dumbbell: { name: 'Poignée', alone: 'La poignée seule' },
};

/** The line shown under « Prépare 60 kg »: « Barre 7 kg · par côté : 2 × 10 + 2,5 ». */
export function platesLine(p: Plates, implement: Implement): string {
  if (implement === 'none') return '';
  const { name, alone } = BAR_NAMES[implement];
  if (!p.reachable) {
    if (p.tooLight) return `${alone} fait déjà ${kgText(p.bar)} kg`;
    const near = [p.below, p.above].filter((v): v is number => v !== null).map(kgText);
    return near.length ? `Impossible avec tes disques : ${near.join(' ou ')} kg` : 'Impossible avec tes disques';
  }
  if (p.perSide.length === 0) return `${alone} (${kgText(p.bar)} kg), sans disque`;
  const discs = p.perSide.map((d) => (d.count > 1 ? `${d.count} × ${kgText(d.kg)}` : kgText(d.kg))).join(' + ');
  const where = implement === 'dumbbells' ? 'par haltère, de chaque côté' : implement === 'dumbbell' ? 'de chaque côté' : 'par côté';
  return `${name} ${kgText(p.bar)} kg · ${where} : ${discs}`;
}
