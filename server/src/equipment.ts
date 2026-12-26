import { EQUIPMENT, type Equipment } from './catalog/types.ts';

/** Machines a gym may or may not have: not part of a plain gym, the member ticks the ones theirs has (same list as the client). */
export const GYM_EXTRAS = ['reformer', 'reformer-box', 'exercise-bike'] as const satisfies readonly Equipment[];

export type EquipmentProfile = { mode: 'gym'; extras?: Equipment[] } | { mode: 'home'; items: Equipment[] };

const KNOWN = new Set<string>(EQUIPMENT);
const EXTRAS = new Set<string>(GYM_EXTRAS);

/**
 * Validates an equipment profile coming from the client or from storage.
 * undefined = invalid. 'bodyweight' is always available so it is dropped from `items`; duplicates are dropped too.
 * A `home` profile with no items is valid (bodyweight only).
 * A `gym` profile may tick `extras` (GYM_EXTRAS only), kept in GYM_EXTRAS order; none ticked reads as a plain `{ mode: 'gym' }`.
 */
export function parseProfile(v: unknown): EquipmentProfile | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const p = v as { mode?: unknown; items?: unknown; extras?: unknown };
  if (p.mode === 'gym') {
    if (p.extras === undefined) return { mode: 'gym' };
    if (!Array.isArray(p.extras) || p.extras.some((t) => typeof t !== 'string' || !EXTRAS.has(t))) return undefined;
    const extras = GYM_EXTRAS.filter((t) => (p.extras as unknown[]).includes(t));
    return extras.length ? { mode: 'gym', extras } : { mode: 'gym' };
  }
  if (p.mode !== 'home' || !Array.isArray(p.items)) return undefined;
  const items: Equipment[] = [];
  for (const t of p.items) {
    if (typeof t !== 'string' || !KNOWN.has(t)) return undefined;
    if (t !== 'bodyweight' && !items.includes(t as Equipment)) items.push(t as Equipment);
  }
  return { mode: 'home', items };
}

/** Stored JSON back to a profile; anything that no longer parses reads as null (never chosen). */
export function readProfile(raw: string | undefined | null): EquipmentProfile | null {
  if (!raw) return null;
  try {
    return parseProfile(JSON.parse(raw)) ?? null;
  } catch {
    return null;
  }
}

/** Can the member do an exercise needing these tags? No profile or the gym: yes, except the GYM_EXTRAS not ticked. A personal exercise (no tags): yes. Same rule as the client. */
export function available(equipment: Equipment[], profile: EquipmentProfile | null): boolean {
  if (!profile || profile.mode === 'gym') {
    const extras = profile?.extras ?? [];
    return equipment.every((t) => !(GYM_EXTRAS as readonly Equipment[]).includes(t) || extras.includes(t));
  }
  return equipment.every((t) => t === 'bodyweight' || profile.items.includes(t));
}
