import type { CatalogEntry } from '../types.ts';

/** Forearm and grip movements. */
export const FOREARMS_ENTRIES: CatalogEntry[] = [
  {
    slug: 'dumbbell-wrist-curl', name: 'Curl poignet', group: 'forearms', muscles: 'Avant-bras (fléchisseurs)', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-wrist-curl', garmin: null,
    notes: 'À genoux devant le banc, avant-bras posés dessus, paumes vers le haut, poignets qui dépassent du bord, un haltère dans chaque main. Laisse descendre les haltères en ouvrant légèrement les doigts, puis remonte en fléchissant seulement les poignets. Les avant-bras restent collés au banc. Fais des séries longues, 15 à 20 répétitions.',
  },
  {
    slug: 'dumbbell-reverse-wrist-curl', name: 'Curl poignet inversé', group: 'forearms', muscles: 'Avant-bras (extenseurs)', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-reverse-wrist-curl', garmin: null,
    notes: 'À genoux devant le banc, avant-bras posés dessus, paumes vers le bas, poignets qui dépassent du bord, un haltère léger dans chaque main. Monte le dos des mains vers le plafond, marque une seconde, puis redescends lentement. Prends nettement plus léger qu’au curl poignet : les extenseurs sont plus faibles.',
  },
  {
    slug: 'ez-bar-reverse-curl', name: 'Curl inversé', group: 'forearms', muscles: 'Avant-bras, biceps', equipment: ['ez-bar'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'ez-bar-reverse-curl', garmin: ['CURL', null],
    notes: 'Debout, barre EZ tenue en pronation (paumes vers le bas), mains largeur d’épaules, coudes collés au corps. Monte la barre vers les épaules sans casser les poignets, puis redescends lentement. Prends environ deux tiers de ta charge de curl : c’est le dessus de l’avant-bras qui travaille.',
  },
  {
    slug: 'farmer-walk', name: 'Marche du fermier', group: 'forearms', muscles: 'Avant-bras (prise), trapèzes, tronc', equipment: ['dumbbells'],
    mode: 'time', weighted: true, unilateral: false, anim: 'farmer-walk', garmin: null,
    notes: 'Un haltère lourd dans chaque main, bras le long du corps, épaules basses et en arrière, buste droit. Marche à petits pas rapides sans laisser les haltères se balancer ni le buste pencher. Ramasse et pose les haltères dos plat, en pliant les jambes. Arrête quand la prise commence à lâcher.',
  },
  {
    slug: 'dead-hang', name: 'Suspension à la barre', group: 'forearms', muscles: 'Avant-bras (prise), dos, épaules', equipment: ['pull-up-bar'],
    mode: 'time', weighted: false, unilateral: false, anim: 'dead-hang', garmin: null,
    notes: 'Suspendu à la barre en pronation, mains largeur d’épaules, bras tendus, pieds décollés du sol. Tiens en serrant fort la barre, épaules légèrement engagées plutôt que complètement relâchées sous les oreilles. Pose les pieds avant que les mains glissent, plutôt que de lâcher d’un coup.',
  },
];
