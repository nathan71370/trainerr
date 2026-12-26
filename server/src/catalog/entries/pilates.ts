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
  {
    slug: 'reformer-frog', name: 'Grenouille', group: 'glutes', muscles: 'Fessiers, adducteurs, ischio-jambiers', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-frog', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, tête sur l’appui-tête, une sangle à chaque pied, talons serrés, genoux pliés et ouverts, bras longs sur le chariot. Tends les jambes en diagonale en serrant l’intérieur des cuisses, puis replie les genoux lentement en résistant aux sangles. Le bas du dos reste posé : il ne se creuse pas quand les jambes s’allongent.',
  },
  {
    slug: 'reformer-leg-circles', name: 'Cercles de jambes dans les sangles', group: 'core', muscles: 'Abdominaux, adducteurs, fessiers, ischio-jambiers', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-leg-circles', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, tête sur l’appui-tête, une sangle à chaque pied, jambes tendues serrées vers le plafond. Ouvre les jambes, descends-les en cercle et ramène-les serrées au centre puis vers le haut ; change de sens à mi-série. Le bassin reste immobile : le cercle se fait aux hanches, il ne fait pas rouler le bassin.',
  },
  {
    slug: 'reformer-leg-lowers', name: 'Descentes de jambes dans les sangles', group: 'hamstrings', muscles: 'Ischio-jambiers, fessiers, abdominaux', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-leg-lowers', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, tête sur l’appui-tête, une sangle à chaque pied, jambes tendues serrées vers le plafond. Descends les jambes tendues aussi bas que le dos reste posé, puis remonte-les en appuyant dans les sangles avec l’arrière des cuisses. Ne va pas plus bas que ce que ton dos tolère : il ne doit jamais se décoller du chariot.',
  },
  {
    slug: 'reformer-short-spine', name: 'Short spine', group: 'core', muscles: 'Abdominaux, ischio-jambiers, dos', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-short-spine', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, tête sur l’appui-tête, une sangle à chaque pied, jambes tendues en diagonale. Passe les jambes au-dessus de la tête en enroulant le dos jusqu’à avoir les hanches au-dessus des épaules, plie les genoux, puis déroule le dos vertèbre par vertèbre avant de retendre les jambes. Le poids reste sur les épaules, jamais sur la nuque.',
  },
  {
    slug: 'reformer-hundred', name: 'Le hundred', group: 'core', muscles: 'Abdominaux, épaules, dos', equipment: ['reformer'],
    mode: 'time', weighted: false, unilateral: false, anim: 'reformer-hundred', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, une sangle dans chaque main, bras tendus le long des hanches, tête et épaules enroulées, jambes tendues en diagonale. Fais battre les bras tendus de quelques centimètres en inspirant sur cinq battements et en expirant sur cinq. La nuque ne force pas : le regard va vers le ventre et ce sont les abdominaux qui tiennent la tête.',
  },
  {
    slug: 'reformer-coordination', name: 'Coordination', group: 'core', muscles: 'Abdominaux, triceps, adducteurs', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-coordination', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, une sangle dans chaque main, coudes pliés posés sur le chariot, jambes en table. Enroule la tête et les épaules en tendant les bras le long des hanches et les jambes en diagonale, ouvre et ferme les jambes, puis replie les genoux, les coudes et repose la tête. Le haut du dos reste enroulé tant que les jambes sont tendues.',
  },
  {
    slug: 'reformer-supine-arm-pulls', name: 'Tirage des bras allongé', group: 'back', muscles: 'Dos, triceps, arrière d’épaule', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-supine-arm-pulls', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Allongé sur le dos sur le chariot, tête sur l’appui-tête, une sangle dans chaque main, bras tendus vers le plafond, jambes en table. Ramène les bras tendus jusqu’au chariot le long des hanches, puis laisse-les remonter lentement à la verticale en résistant aux sangles. Les côtes restent basses : le dos ne se cambre pas quand les bras remontent.',
  },
  {
    slug: 'reformer-supine-arm-circles', name: 'Cercles de bras allongé', group: 'shoulders', muscles: 'Épaules, dos, pectoraux', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-supine-arm-circles', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Allongé sur le dos sur le chariot, tête sur l’appui-tête, une sangle dans chaque main, bras tendus vers le plafond, jambes en table. Monte les bras tendus au-dessus de la tête, ouvre-les sur les côtés et ramène-les en cercle jusqu’aux hanches ; change de sens à mi-série. Les côtes ne s’ouvrent pas quand les bras passent derrière la tête.',
  },
];
