import { GYM_EXTRAS, type Equipment, type EquipmentProfile } from './types';

/** Can the member do an exercise needing these tags? No profile or the gym: yes, except the GYM_EXTRAS not ticked. A personal exercise (no tags): yes. */
export function available(equipment: Equipment[], profile: EquipmentProfile | null): boolean {
  if (!profile || profile.mode === 'gym') {
    const extras = profile?.extras ?? [];
    return equipment.every((t) => !(GYM_EXTRAS as readonly Equipment[]).includes(t) || extras.includes(t));
  }
  return equipment.every((t) => t === 'bodyweight' || profile.items.includes(t));
}

const isExtra = (t: Equipment) => (GYM_EXTRAS as readonly Equipment[]).includes(t);
/** A gym profile with these extras, in GYM_EXTRAS order; no `extras` key when there is none (the profile of before the extras). */
const gym = (extras: readonly Equipment[]): EquipmentProfile => {
  const kept = GYM_EXTRAS.filter((t) => extras.includes(t));
  return kept.length > 0 ? { mode: 'gym', extras: kept } : { mode: 'gym' };
};

/** Tick or untick one of the GYM_EXTRAS in gym mode; a home profile is returned as it is. */
export function withExtra(profile: EquipmentProfile, tag: Equipment, on: boolean): EquipmentProfile {
  if (profile.mode !== 'gym' || !isExtra(tag)) return profile;
  const extras = profile.extras ?? [];
  return gym(on ? [...extras, tag] : extras.filter((t) => t !== tag));
}

/**
 * Gym or home, keeping what both have in common: the extras ticked at the gym become home items, and the
 * reformer, box or bike ticked at home become gym extras. The mode already chosen keeps the profile as it is.
 */
export function switchMode(profile: EquipmentProfile | null, mode: 'gym' | 'home'): EquipmentProfile {
  if (profile?.mode === mode) return profile;
  if (mode === 'home') return { mode: 'home', items: profile?.mode === 'gym' ? [...(profile.extras ?? [])] : [] };
  return gym(profile?.mode === 'home' ? profile.items.filter(isExtra) : []);
}
