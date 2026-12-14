import type { CatalogEntry } from '../types.ts';

/** Quadriceps movements (the Bulgarian split squat and the goblet squat are in legacy.ts). */
export const QUADRICEPS_ENTRIES: CatalogEntry[] = [
  {
    slug: 'barbell-back-squat', name: 'Squat barre', group: 'quadriceps', muscles: 'Quadriceps, fessiers, adducteurs', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-back-squat', garmin: ['SQUAT', null],
    notes: 'Barre posée sur le haut du dos, pas sur la nuque, pieds largeur d’épaules, pointes légèrement ouvertes. Descends en poussant les genoux dans l’axe des pieds, dos plat et poitrine sortie, au moins jusqu’à la cuisse parallèle au sol, puis remonte en poussant dans tout le pied. Le point qui compte : règle les sécurités du rack juste sous ta position la plus basse, pour pouvoir lâcher la barre si une répétition ne passe pas.',
  },
  {
    slug: 'barbell-front-squat', name: 'Squat avant', group: 'quadriceps', muscles: 'Quadriceps, fessiers, tronc', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-front-squat', garmin: ['SQUAT', null],
    notes: 'Barre posée sur l’avant des épaules, contre le cou, coudes hauts devant toi, bout des doigts sous la barre. Descends le buste bien droit entre les genoux, puis remonte en gardant les coudes hauts : s’ils tombent, la barre roule vers l’avant. Prends nettement plus léger qu’au squat barre et règle les sécurités du rack sous ta position basse.',
  },
  {
    slug: 'leg-press', name: 'Presse à cuisses', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['leg-press'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'leg-press', garmin: null,
    notes: 'Dos et fesses bien plaqués au dossier, pieds largeur de hanches au milieu de la plateforme. Descends la plateforme en contrôlant jusqu’à ce que les genoux approchent de la poitrine, puis repousse sans verrouiller complètement les genoux en haut. Si le bas de tes fesses décolle du siège en bas, tu descends trop loin.',
  },
  {
    slug: 'hack-squat', name: 'Hack squat', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'hack-squat', garmin: ['SQUAT', null],
    notes: 'Dos contre le dossier, épaules sous les appuis, pieds largeur de hanches au milieu de la plateforme. Débloque la machine, descends le plus bas possible en gardant le dos collé au dossier, puis remonte en poussant dans les talons. Plus les pieds sont bas sur la plateforme, plus les quadriceps travaillent.',
  },
  {
    slug: 'leg-extension', name: 'Leg extension', group: 'quadriceps', muscles: 'Quadriceps', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'leg-extension', garmin: null,
    notes: 'Assis au fond du siège, genoux alignés avec l’axe de la machine, rouleau posé sur le bas des tibias. Tends les jambes jusqu’en haut, marque une seconde en serrant les cuisses, puis redescends lentement. Tiens les poignées et garde les fesses sur le siège : si tu dois donner un coup de reins, allège.',
  },
  {
    slug: 'smith-squat', name: 'Squat à la Smith', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['smith'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'smith-squat', garmin: ['SQUAT', null],
    notes: 'Barre sur le haut du dos, pieds légèrement en avant de la barre, largeur d’épaules. Descends jusqu’à la cuisse parallèle au sol en gardant le dos plat, puis remonte. Règle les butées juste sous ta position basse, et sache que tu peux verrouiller la barre d’un quart de tour des poignets à tout moment.',
  },
  {
    slug: 'bodyweight-squat', name: 'Squat au poids du corps', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'bodyweight-squat', garmin: ['SQUAT', null],
    notes: 'Debout, pieds largeur d’épaules, bras tendus devant toi pour l’équilibre. Descends les fesses entre les talons, genoux dans l’axe des pieds, talons au sol, aussi bas que tu peux en gardant le dos plat, puis remonte. Trop facile : descends en 3 secondes ou marque une pause en bas.',
  },
  {
    slug: 'jump-squat', name: 'Squat sauté', group: 'quadriceps', muscles: 'Quadriceps, fessiers, mollets', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'jump-squat', garmin: ['SQUAT', null],
    notes: 'Pieds largeur d’épaules, descends en squat jusqu’à mi-hauteur, puis saute le plus haut possible en tendant les jambes. Réceptionne-toi sur l’avant des pieds, genoux souples, et enchaîne directement la descente suivante. Les genoux ne rentrent pas vers l’intérieur à l’atterrissage : arrête la série quand ça arrive.',
  },
  {
    slug: 'wall-sit', name: 'Chaise contre le mur', group: 'quadriceps', muscles: 'Quadriceps', equipment: ['bodyweight'],
    mode: 'time', weighted: false, unilateral: false, anim: 'wall-sit', garmin: null,
    notes: 'Dos plaqué contre un mur, descends jusqu’à avoir les cuisses parallèles au sol, genoux au-dessus des chevilles. Tiens la position, mains sur la poitrine plutôt que sur les cuisses. Ça brûle dans les quadriceps : c’est normal, respire calmement.',
  },
  {
    slug: 'single-leg-box-squat', name: 'Squat sur une jambe vers un banc', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['bench'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'single-leg-box-squat', garmin: ['SQUAT', null],
    notes: 'Debout devant le banc, sur une jambe, l’autre tendue devant toi, bras tendus pour l’équilibre. Descends lentement jusqu’à effleurer le banc avec les fesses, sans t’y laisser tomber, puis remonte sur la même jambe. Le genou reste dans l’axe du pied. Toutes les répétitions d’une jambe, puis l’autre ; trop dur : pose un coussin sur le banc pour descendre moins bas.',
  },
  {
    slug: 'dumbbell-walking-lunge', name: 'Fentes marchées haltères', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'dumbbell-walking-lunge', garmin: ['LUNGE', null],
    notes: 'Un haltère dans chaque main, bras le long du corps. Fais un grand pas en avant, descends jusqu’à ce que le genou arrière frôle le sol, puis pousse dans le talon avant pour amener l’autre jambe devant, et ainsi de suite. Le buste reste droit et le genou avant ne part pas vers l’intérieur. Compte les répétitions par jambe.',
  },
  {
    slug: 'dumbbell-reverse-lunge', name: 'Fentes arrière', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'dumbbell-reverse-lunge', garmin: ['LUNGE', null],
    notes: 'Debout, un haltère dans chaque main. Recule une jambe d’un grand pas et descends jusqu’à ce que le genou arrière frôle le sol, puis reviens en poussant dans le talon de la jambe avant. Le buste reste droit et le genou avant dans l’axe du pied. Toutes les répétitions d’une jambe, puis l’autre.',
  },
  {
    slug: 'split-squat', name: 'Fentes statiques', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'split-squat', garmin: ['LUNGE', null],
    notes: 'Pieds écartés d’un grand pas, l’un devant l’autre, talon arrière décollé. Sans bouger les pieds, descends à la verticale jusqu’à ce que le genou arrière frôle le sol, puis remonte. Le poids reste sur la jambe avant. Toutes les répétitions d’une jambe, puis l’autre ; trop facile : passe à la fente bulgare.',
  },
  {
    slug: 'lateral-lunge', name: 'Fentes latérales', group: 'quadriceps', muscles: 'Quadriceps, fessiers, adducteurs', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'lateral-lunge', garmin: ['LUNGE', null],
    notes: 'Pieds très écartés, pointes vers l’avant. Pousse les fesses en arrière et plie une jambe en gardant l’autre tendue, talons au sol, jusqu’à sentir l’étirement à l’intérieur de la cuisse tendue, puis repousse pour revenir au centre. Le genou plié reste dans l’axe du pied. Toutes les répétitions d’un côté, puis l’autre.',
  },
];
