import { GYM_EXTRAS, type Equipment, type EquipmentProfile } from './types';

/** Can the member do an exercise needing these tags? No profile or the gym: yes, except the GYM_EXTRAS not ticked. A personal exercise (no tags): yes. */
export function available(equipment: Equipment[], profile: EquipmentProfile | null): boolean {
  if (!profile || profile.mode === 'gym') {
    const extras = profile?.extras ?? [];
    return equipment.every((t) => !(GYM_EXTRAS as readonly Equipment[]).includes(t) || extras.includes(t));
  }
  return equipment.every((t) => t === 'bodyweight' || profile.items.includes(t));
}
