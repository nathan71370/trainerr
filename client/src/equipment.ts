import type { Equipment, EquipmentProfile } from './types';

/** Can the member do an exercise needing these tags? No profile or the gym: yes. A personal exercise (no tags): yes. */
export function available(equipment: Equipment[], profile: EquipmentProfile | null): boolean {
  if (!profile || profile.mode === 'gym') return true;
  return equipment.every((t) => t === 'bodyweight' || profile.items.includes(t));
}
