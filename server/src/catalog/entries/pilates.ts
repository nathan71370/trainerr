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
  {
    slug: 'reformer-footwork-toes', name: 'Footwork pointes de pieds', group: 'quadriceps', muscles: 'Quadriceps, fessiers, mollets', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-footwork-toes', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, l’avant des pieds sur la barre, talons hauts, jambes parallèles et serrées. Pousse la barre jusqu’à avoir les jambes tendues, puis reviens lentement en gardant les talons à la même hauteur. Les talons ne tombent pas pendant le mouvement : la cheville reste fixe du début à la fin.',
  },
  {
    slug: 'reformer-footwork-v', name: 'Footwork en V Pilates', group: 'quadriceps', muscles: 'Quadriceps, adducteurs, fessiers', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-footwork-v', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, l’avant des pieds sur la barre, talons serrés et pointes écartées en V, genoux ouverts dans l’axe des pieds. Pousse la barre jusqu’à avoir les jambes tendues en serrant l’intérieur des cuisses, puis reviens lentement. Les talons restent collés : ils ne s’écartent pas quand les genoux se plient.',
  },
  {
    slug: 'reformer-footwork-wide', name: 'Footwork pieds écartés', group: 'glutes', muscles: 'Fessiers, adducteurs, quadriceps', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-footwork-wide', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, talons posés aux deux extrémités de la barre, pointes de pieds tournées vers l’extérieur. Pousse la barre jusqu’à avoir les jambes tendues, puis plie les genoux en les ouvrant dans l’axe des pieds en résistant aux ressorts. Les genoux ne rentrent pas vers l’intérieur : ils restent au-dessus des orteils.',
  },
  {
    slug: 'reformer-footwork-single-leg', name: 'Footwork sur une jambe', group: 'quadriceps', muscles: 'Quadriceps, fessiers, ischio-jambiers', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'reformer-footwork-single-leg', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, un talon sur la barre au milieu, l’autre jambe repliée en table au-dessus de la hanche. Pousse la barre avec la jambe posée jusqu’à la tendre, puis reviens lentement sans bouger la jambe en l’air. Le bassin reste droit : il ne bascule pas du côté de la jambe qui travaille.',
  },
  {
    slug: 'reformer-calf-raises', name: 'Montées de mollets au reformer', group: 'calves', muscles: 'Mollets', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-calf-raises', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, l’avant des pieds sur la barre, jambes tendues. Laisse descendre les talons sous la barre, puis monte sur la pointe des pieds le plus haut possible ; le chariot ne bouge que de quelques centimètres. Les genoux restent tendus sans se verrouiller : seules les chevilles travaillent.',
  },
  {
    slug: 'reformer-bridge', name: 'Pont sur la barre du reformer', group: 'glutes', muscles: 'Fessiers, ischio-jambiers, bas du dos', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-bridge', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, l’avant des pieds sur la barre écartés de la largeur des hanches, bras longs sur le chariot. Déroule le dos vertèbre par vertèbre pour monter le bassin jusqu’à la ligne épaules-genoux, puis redescends de la même façon en gardant le chariot immobile. Ne cambre pas en haut : ce sont les fessiers qui portent le bassin, pas le bas du dos.',
  },
  {
    slug: 'reformer-single-leg-bridge', name: 'Pont sur une jambe au reformer', group: 'glutes', muscles: 'Fessiers, ischio-jambiers, bas du dos', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'reformer-single-leg-bridge', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, épaules contre les cale-épaules, un pied sur la barre, l’autre jambe tendue vers le plafond. Monte le bassin en poussant sur le pied posé jusqu’à la ligne épaules-genou, puis redescends lentement en gardant la jambe en l’air immobile. Les hanches restent à la même hauteur : le bassin ne penche pas du côté de la jambe levée.',
  },
];
