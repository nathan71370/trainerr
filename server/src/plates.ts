/**
 * Can a weight be made with the bars and discs a member owns? The same rule as the client's rest screen
 * (`client/src/plates.ts`), reduced to the yes/no the check of an AI suggestion needs. Pure.
 */
import type { Gear, Implement } from './gear.ts';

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
 * true when `target` kg (for dumbbells: the weight of ONE dumbbell) can be made exactly: the bar plus the same discs on each side.
 * A bar takes each disc twice (one per side), a pair of dumbbells four times; the counts owned are respected.
 * null = nothing to say: no implement, its bar or the discs not declared, or no weight to make.
 */
export function canLoad(target: number, implement: Implement, gear: Gear): boolean | null {
  const bar = barOf(implement, gear);
  if (bar === null || gear.plates.length === 0 || !Number.isFinite(target) || target <= 0) return null;
  const goal = cents(target) - cents(bar);
  if (goal < 0 || goal % 2 !== 0) return false;
  const side = goal / 2;
  const copies = implement === 'dumbbells' ? 4 : 2;
  // every weight one side can carry, up to the one asked
  let sums = new Set<number>([0]);
  for (const p of gear.plates) {
    const w = cents(p.kg);
    const max = Math.floor(p.count / copies);
    if (w <= 0 || max <= 0) continue;
    const next = new Set(sums);
    for (const sum of sums) {
      for (let k = 1; k <= max; k++) {
        const s = sum + k * w;
        if (s > side) break;
        next.add(s);
      }
    }
    sums = next;
  }
  return sums.has(side);
}
