import type { CatalogEntry } from '../types.ts';

/**
 * Pilates on a reformer, in the order of the repertoire of the plan (docs/superpowers/plans/2026-12-26-pilates-reformer.md).
 * Every entry: discipline 'pilates', load 'springs' with its defaultSprings, weighted false, no Garmin link, its own figure.
 * On a reformer fewer springs is often harder: the notes never say that more springs is better.
 */
export const PILATES_ENTRIES: CatalogEntry[] = [
  {
    slug: 'reformer-footwork-heels', name: 'Footwork talons', group: 'quadriceps', muscles: 'Quadriceps, fessiers, ischio-jambiers', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-footwork-heels', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, talons sur la barre, pieds écartés de la largeur des hanches, genoux pliés. Pousse la barre jusqu’à avoir les jambes tendues, puis laisse le chariot revenir lentement en résistant aux ressorts. Le bassin reste posé et immobile : il ne se soulève pas quand les genoux se plient.',
  },
  {
    slug: 'reformer-pulling-straps', name: 'Pulling straps', group: 'back', muscles: 'Dos, arrière d’épaule, triceps', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-pulling-straps', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Allongé sur le ventre sur le long box, poitrine au bord côté sangles, jambes tendues serrées, une sangle dans chaque main, bras tendus vers l’avant. Ramène les bras tendus le long du corps jusqu’aux hanches en levant légèrement la poitrine, puis laisse-les repartir lentement. Les épaules restent loin des oreilles : ne hausse pas les épaules pour tirer.',
  },
];
