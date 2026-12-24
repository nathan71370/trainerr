/**
 * Supersets: two exercises that follow each other in a workout and are done back to back, the rest coming
 * only after the pair. The link is carried by the first one (`superset: true` = "with the next one").
 * Pure helpers shared by the editor, the read-only views and the workout engine.
 */

type Linkable = { superset?: boolean };

/**
 * The links that really hold: pairs only. A link needs an exercise after it, and the second of a pair
 * cannot open another one. Same rule as the server (server/src/programme.ts).
 */
export function pairLinks(items: Linkable[]): boolean[] {
  const out: boolean[] = [];
  items.forEach((it, i) => out.push(it.superset === true && i < items.length - 1 && !out[i - 1]));
  return out;
}

/** Where each exercise stands: alone, or first / second of a superset. */
export type Place = 'alone' | 'first' | 'second';
export function places(items: Linkable[]): Place[] {
  const links = pairLinks(items);
  return items.map((_, i) => (links[i] ? 'first' : links[i - 1] ? 'second' : 'alone'));
}

/** Exercise `i` and the next one can be linked: both exist and neither is already in a superset. */
export function canLink(items: Linkable[], i: number): boolean {
  const p = places(items);
  return i >= 0 && i < items.length - 1 && p[i] === 'alone' && p[i + 1] === 'alone';
}

const clean = <T extends Linkable>(items: T[]): T[] => {
  const links = pairLinks(items);
  return items.map((it, i) => ((it.superset === true) === links[i] ? it : { ...it, superset: links[i] }));
};

/** Links exercise `i` with the next one (nothing changes when they cannot be). */
export function link<T extends Linkable>(items: T[], i: number): T[] {
  return canLink(items, i) ? items.map((it, n) => (n === i ? { ...it, superset: true } : it)) : items;
}

/** Undoes the superset exercise `i` belongs to. */
export function unlink<T extends Linkable>(items: T[], i: number): T[] {
  const p = places(items);
  const first = p[i] === 'first' ? i : p[i] === 'second' ? i - 1 : -1;
  return clean(items.map((it, n) => (n === first ? { ...it, superset: false } : it)));
}

/**
 * Moves exercise `i` one place up or down. The two exercises of a superset trade places and stay linked;
 * any other move that takes an exercise out of its superset, or puts one between the two, undoes that superset.
 */
export function move<T extends Linkable>(items: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (i < 0 || j < 0 || i >= items.length || j >= items.length) return items;
  const lo = Math.min(i, j);
  const p = places(items);
  const out = clean(items);
  if (p[lo] === 'first') {
    // the pair itself: the link stays on whichever comes first
    [out[lo], out[lo + 1]] = [{ ...out[lo + 1], superset: true }, { ...out[lo], superset: false }];
    return out;
  }
  // every superset one of the two belongs to is undone
  for (const n of [lo, lo + 1]) {
    const first = p[n] === 'first' ? n : p[n] === 'second' ? n - 1 : -1;
    if (first >= 0) out[first] = { ...out[first], superset: false };
  }
  [out[lo], out[lo + 1]] = [out[lo + 1], out[lo]];
  return out;
}

/** Removes exercise `i`; the superset it was in is undone. */
export function remove<T extends Linkable>(items: T[], i: number): T[] {
  return unlink(items, i).filter((_, n) => n !== i);
}

/** Class of a row in a read-only list of exercises: the two rows of a superset are tied by a bar on their left. */
export const ssClass = (place: Place): string | undefined => (place === 'alone' ? undefined : `ss ss-${place}`);
