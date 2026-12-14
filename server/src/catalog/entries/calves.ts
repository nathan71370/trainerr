import type { CatalogEntry } from '../types.ts';

/** Calf movements (the single-leg calf raise on a step is in legacy.ts). */
export const CALVES_ENTRIES: CatalogEntry[] = [
  {
    slug: 'machine-standing-calf-raise', name: 'Mollets debout à la machine', group: 'calves', muscles: 'Mollets (jumeaux)', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-standing-calf-raise', garmin: ['CALF_RAISE', null],
    notes: 'Épaules sous les appuis, avant des pieds sur la marche, talons dans le vide, jambes tendues. Descends les talons le plus bas possible, marque une seconde, puis monte sur la pointe des pieds le plus haut possible. Pas de rebond en bas : c’est l’amplitude qui fait travailler, pas la charge.',
  },
  {
    slug: 'machine-seated-calf-raise', name: 'Mollets assis à la machine', group: 'calves', muscles: 'Mollets (soléaire)', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-seated-calf-raise', garmin: ['CALF_RAISE', null],
    notes: 'Assis, appui bloqué sur le bas des cuisses, avant des pieds sur la marche, talons dans le vide. Débloque la machine, descends les talons le plus bas possible, puis monte sur la pointe des pieds et marque une seconde en haut. Genoux pliés, c’est surtout le muscle sous les jumeaux qui travaille : fais des séries longues.',
  },
  {
    slug: 'leg-press-calf-raise', name: 'Mollets à la presse', group: 'calves', muscles: 'Mollets (jumeaux)', equipment: ['leg-press'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'leg-press-calf-raise', garmin: ['CALF_RAISE', null],
    notes: 'Assis à la presse, seul l’avant des pieds sur le bas de la plateforme, jambes tendues mais genoux pas verrouillés. Laisse la plateforme ramener les orteils vers toi, puis pousse avec la pointe des pieds le plus loin possible. Le point qui compte : l’avant des pieds reste bien calé sur la plateforme, et si la presse a des butées réglables, règle-les juste sous ta position.',
  },
  {
    slug: 'dumbbell-standing-calf-raise', name: 'Mollets debout haltères', group: 'calves', muscles: 'Mollets (jumeaux)', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-standing-calf-raise', garmin: ['CALF_RAISE', null],
    notes: 'Debout, un haltère dans chaque main, pieds largeur de hanches, jambes tendues. Monte sur la pointe des pieds le plus haut possible, marque une seconde, puis redescends lentement les talons au sol. Pousse sur le gros orteil plutôt que de laisser les chevilles partir vers l’extérieur.',
  },
  {
    slug: 'dumbbell-seated-calf-raise', name: 'Mollets assis haltères', group: 'calves', muscles: 'Mollets (soléaire)', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-seated-calf-raise', garmin: ['CALF_RAISE', null],
    notes: 'Assis au bout du banc, pieds à plat, un haltère posé debout sur chaque cuisse, près des genoux. Monte les talons le plus haut possible, marque une seconde, puis redescends lentement. Pour plus d’amplitude, pose l’avant des pieds sur un livre épais ou une marche.',
  },
];
