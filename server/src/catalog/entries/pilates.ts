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
  {
    slug: 'reformer-rowing-front', name: 'Rowing de face', group: 'shoulders', muscles: 'Épaules, triceps, haut du dos', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-rowing-front', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Assis en tailleur sur le chariot, dos aux sangles et face à la barre, une sangle dans chaque main, poings devant le sternum, coudes ouverts. Pousse les bras en avant et un peu vers le haut jusqu’à les tendre, puis ramène les poings au sternum en résistant aux sangles. Le buste reste droit : il ne part pas en avant avec les bras.',
  },
  {
    slug: 'reformer-rowing-back', name: 'Rowing de dos', group: 'back', muscles: 'Dos, abdominaux, arrière d’épaule', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-rowing-back', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Assis face aux sangles, jambes allongées vers les cale-épaules, une sangle dans chaque main, poings devant le sternum. Enroule le dos en arrière, nombril rentré, jusqu’à sentir les sangles se tendre, puis redresse-toi vertèbre par vertèbre. Les poings restent collés au sternum : ce sont le dos et le ventre qui tirent, pas les bras.',
  },
  {
    slug: 'reformer-chest-expansion', name: 'Chest expansion à genoux', group: 'back', muscles: 'Dos, arrière d’épaule, triceps', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-chest-expansion', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'À genoux sur le chariot face aux sangles, genoux près des cale-épaules, buste droit, une sangle dans chaque main, bras tendus devant toi vers le bas. Tire les bras tendus vers l’arrière jusqu’à passer derrière les hanches, tourne la tête d’un côté puis de l’autre, et reviens lentement. Le bassin ne bascule pas en avant : les fesses restent serrées et les cuisses verticales.',
  },
  {
    slug: 'reformer-biceps-curl', name: 'Curl biceps aux sangles', group: 'biceps', muscles: 'Biceps, avant-bras', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-biceps-curl', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Assis en tailleur sur le chariot face aux sangles, une sangle dans chaque main, bras tendus devant toi à hauteur d’épaules, paumes vers le haut. Plie les coudes pour amener les mains vers les tempes, puis tends les bras lentement en résistant aux sangles. Les coudes ne bougent pas : ils restent à hauteur d’épaules pendant toute la série.',
  },
  {
    slug: 'reformer-triceps-press', name: 'Extension triceps aux sangles', group: 'triceps', muscles: 'Triceps, épaules', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-triceps-press', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'À genoux sur le chariot, dos aux sangles, une sangle dans chaque main, coudes levés devant toi de part et d’autre de la tête, mains derrière la nuque. Tends les avant-bras vers le haut et l’avant jusqu’à avoir les bras tendus, puis replie lentement les mains derrière la tête. Les coudes restent fixes et serrés : ils ne s’écartent pas quand tu tends les bras.',
  },
  {
    slug: 'reformer-hug-a-tree', name: 'Hug a tree', group: 'chest', muscles: 'Pectoraux, avant d’épaule', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-hug-a-tree', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Assis sur le chariot, dos aux sangles, jambes allongées vers la barre, une sangle dans chaque main, bras ouverts sur les côtés à hauteur d’épaules, coudes légèrement fléchis. Referme les bras devant toi comme pour enlacer un tronc d’arbre, mains l’une vers l’autre, puis rouvre-les lentement. Les coudes gardent le même angle : les bras ne se plient pas davantage pour tirer.',
  },
  {
    slug: 'reformer-side-arm-pull', name: 'Tirage latéral d’un bras à genoux', group: 'shoulders', muscles: 'Épaules, obliques', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'reformer-side-arm-pull', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'À genoux sur le chariot, de profil par rapport aux sangles, buste droit, la sangle dans la main côté sangles, bras tendu vers le bas. Monte le bras tendu sur le côté jusqu’à un peu au-dessus de l’épaule, puis redescends lentement ; change de côté à la fin de la série. Le buste ne penche pas de l’autre côté pour aider le bras.',
  },
  {
    slug: 'reformer-stomach-massage-round', name: 'Stomach massage dos rond', group: 'core', muscles: 'Abdominaux, quadriceps, mollets', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-stomach-massage-round', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Assis au bord avant du chariot, face à la barre, l’avant des pieds sur la barre en V, mains posées sur le bord du chariot, dos arrondi et nombril rentré. Pousse la barre jusqu’à avoir les jambes tendues, descends puis remonte les talons, et laisse le chariot revenir en gardant le dos rond. Le dos ne se redresse pas quand les jambes se tendent.',
  },
  {
    slug: 'reformer-stomach-massage-flat', name: 'Stomach massage dos plat', group: 'core', muscles: 'Abdominaux, dos, quadriceps', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-stomach-massage-flat', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 3,
    notes: 'Assis au bord avant du chariot, face à la barre, l’avant des pieds sur la barre, mains posées derrière toi sur le chariot, dos long, poitrine ouverte. Pousse la barre jusqu’à avoir les jambes tendues, puis laisse le chariot revenir lentement en gardant le dos droit. Les épaules ne remontent pas vers les oreilles : elles restent basses et ouvertes.',
  },
  {
    slug: 'reformer-mermaid', name: 'Sirène', group: 'core', muscles: 'Obliques, dorsaux, épaules', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'reformer-mermaid', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Assis de côté sur le chariot, jambes repliées, la main côté barre posée sur la barre, l’autre bras le long du corps. Pousse le chariot en tendant le bras sur la barre et penche-toi vers elle, l’autre bras par-dessus la tête, puis reviens bien droit ; change de côté à la fin de la série. Les deux fesses restent posées sur le chariot.',
  },
  {
    slug: 'reformer-teaser', name: 'Teaser', group: 'core', muscles: 'Abdominaux, fléchisseurs de hanche, épaules', equipment: ['reformer'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-teaser', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Allongé sur le dos sur le chariot, une sangle dans chaque main, bras tendus vers le plafond, jambes tendues et serrées levées en diagonale. Enroule le buste jusqu’à t’asseoir en V, en équilibre sur les fesses, bras tendus parallèles aux jambes, puis redéroule lentement le dos. Les jambes ne descendent pas pendant que le buste monte.',
  },
  {
    slug: 'reformer-t-pull', name: 'Tirage en T', group: 'back', muscles: 'Haut du dos, arrière d’épaule, extenseurs du dos', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-t-pull', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Allongé sur le ventre sur le long box, poitrine au bord côté sangles, jambes tendues serrées, une sangle dans chaque main, bras tendus pendant vers le sol. Ouvre les bras tendus sur les côtés et vers l’arrière, en T, en levant un peu la poitrine, puis laisse-les redescendre lentement. Les bras restent tendus : les coudes ne se plient pas pour tirer.',
  },
  {
    slug: 'reformer-swan', name: 'Cygne sur le box', group: 'back', muscles: 'Extenseurs du dos, fessiers, triceps', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-swan', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Allongé sur le ventre sur le long box, face à la barre, le bas des côtes au bord du box, jambes tendues serrées, mains sur la barre, coudes pliés. Tends les bras pour éloigner le chariot en levant la poitrine et la tête, comme un cygne, puis replie les bras et redescends lentement. Le bas du dos ne se tasse pas : tu t’allonges vers l’avant en montant.',
  },
  {
    slug: 'reformer-backstroke', name: 'Backstroke', group: 'core', muscles: 'Abdominaux, épaules, fléchisseurs de hanche', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-backstroke', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 2,
    notes: 'Assis sur le long box, dos aux sangles, une sangle dans chaque main, dos arrondi, genoux ramenés vers la poitrine, mains devant le front. Tends en même temps bras et jambes vers le plafond, ouvre-les sur les côtés et ramène-les en cercle jusqu’à la position de départ. Le dos reste arrondi : la tête et les épaules ne retombent pas en arrière.',
  },
  {
    slug: 'reformer-short-box-round-back', name: 'Short box dos rond', group: 'core', muscles: 'Abdominaux, fléchisseurs de hanche', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-short-box-round-back', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 4,
    notes: 'Assis sur le short box posé en travers du chariot, face à la barre, pieds glissés sous la sangle, genoux légèrement fléchis, bras tendus devant toi. Enroule le bassin et descends vers l’arrière en arrondissant le dos en C, puis remonte en déroulant jusqu’à être assis droit. Le menton reste vers la poitrine : la tête ne part pas en arrière.',
  },
  {
    slug: 'reformer-short-box-flat-back', name: 'Short box dos plat', group: 'core', muscles: 'Abdominaux, dos, fléchisseurs de hanche', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-short-box-flat-back', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 4,
    notes: 'Assis sur le short box posé en travers du chariot, face à la barre, pieds glissés sous la sangle, mains derrière la tête, coudes ouverts, dos long. Bascule vers l’arrière d’un bloc, dos droit, jusqu’à environ 45 degrés, puis reviens assis droit. Le dos ne s’arrondit pas : de la tête au bassin, il reste une seule ligne droite.',
  },
  {
    slug: 'reformer-short-box-side-reach', name: 'Short box inclinaison latérale', group: 'core', muscles: 'Obliques, carré des lombes, dorsaux', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'reformer-short-box-side-reach', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 4,
    notes: 'Assis de côté sur le short box posé en travers du chariot, pieds glissés sous la sangle l’un devant l’autre, bras tendus au-dessus de la tête. Incline le buste sur le côté vers le sol en gardant les bras dans le prolongement, puis remonte et étire-toi de l’autre côté ; change de côté à la fin de la série. Le buste ne tourne pas : il reste de face.',
  },
  {
    slug: 'reformer-hamstring-curl', name: 'Leg curl sur le box', group: 'hamstrings', muscles: 'Ischio-jambiers, fessiers', equipment: ['reformer', 'reformer-box'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reformer-hamstring-curl', garmin: null,
    discipline: 'pilates', load: 'springs', defaultSprings: 1,
    notes: 'Allongé sur le ventre sur le long box, face à la barre, mains sur la barre, jambes allongées, une sangle autour de chaque pied. Plie les genoux pour ramener les talons vers les fesses contre la sangle, puis tends lentement les jambes. Les hanches restent collées au box : le bassin ne se soulève pas quand les genoux se plient.',
  },
];
