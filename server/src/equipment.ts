import { EQUIPMENT, type Equipment } from './catalog/types.ts';

export type EquipmentProfile = { mode: 'gym' } | { mode: 'home'; items: Equipment[] };

const KNOWN = new Set<string>(EQUIPMENT);

/**
 * Validates an equipment profile coming from the client or from storage.
 * undefined = invalid. 'bodyweight' is always available so it is dropped from `items`; duplicates are dropped too.
 * A `home` profile with no items is valid (bodyweight only).
 */
export function parseProfile(v: unknown): EquipmentProfile | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const p = v as { mode?: unknown; items?: unknown };
  if (p.mode === 'gym') return { mode: 'gym' };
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

/** Can the member do an exercise needing these tags? No profile or the gym: yes. A personal exercise (no tags): yes. Same rule as the client. */
export function available(equipment: Equipment[], profile: EquipmentProfile | null): boolean {
  if (!profile || profile.mode === 'gym') return true;
  return equipment.every((t) => t === 'bodyweight' || profile.items.includes(t));
}
