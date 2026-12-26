import type { CatalogEntry } from '../types.ts';

/** Cardio: timed, loaded with nothing, no Garmin link. */
export const CARDIO_ENTRIES: CatalogEntry[] = [
  {
    slug: 'exercise-bike', name: 'Vélo d’appartement', group: 'quadriceps', muscles: 'Quadriceps, fessiers, mollets, cœur', equipment: ['exercise-bike'],
    mode: 'time', weighted: false, unilateral: false, anim: 'exercise-bike', garmin: null,
    discipline: 'cardio', load: 'none',
    notes: 'Règle la selle pour que la jambe soit presque tendue quand la pédale est en bas, mains posées sur le guidon, dos droit. Pédale à un rythme régulier où tu peux encore parler, en poussant et en tirant sur les pédales. Ne monte pas la résistance au point de te balancer sur la selle.',
  },
];
