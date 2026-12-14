import type { CatalogEntry } from '../types.ts';

/** Back movements (pull-ups, chin-ups, negatives, inverted row, chest-supported and one-arm rows are in legacy.ts). */
export const BACK_ENTRIES: CatalogEntry[] = [
  {
    slug: 'barbell-deadlift', name: 'Soulevé de terre', group: 'back', muscles: 'Dos, fessiers, ischio-jambiers', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-deadlift', garmin: ['DEADLIFT', null],
    notes: 'Pieds largeur de hanches, barre au-dessus du milieu du pied, mains juste à l’extérieur des jambes. Fléchis les genoux jusqu’à ce que les tibias touchent la barre, dos plat, poitrine sortie, puis pousse dans le sol en gardant la barre collée aux jambes jusqu’à être debout. Le point qui compte : le dos reste plat du début à la fin, s’il s’arrondit, la charge est trop lourde.',
  },
  {
    slug: 'barbell-row', name: 'Rowing barre buste penché', group: 'back', muscles: 'Dos, arrière d’épaule, biceps', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-row', garmin: ['ROW', null],
    notes: 'Debout, genoux fléchis, buste penché vers l’avant entre 45° et l’horizontale, dos plat, barre bras tendus en prise pronation. Tire la barre vers le nombril en serrant les omoplates, puis redescends bras tendus. Le buste ne remonte pas pour aider : si tu dois te redresser, allège.',
  },
  {
    slug: 'dumbbell-bent-over-row', name: 'Rowing haltères buste penché', group: 'back', muscles: 'Dos, arrière d’épaule, biceps', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-bent-over-row', garmin: ['ROW', null],
    notes: 'Debout, genoux fléchis, buste penché vers l’avant, dos plat, un haltère dans chaque main, paumes face à face. Tire les deux haltères vers les hanches, coudes le long du corps, en serrant les omoplates, puis redescends bras tendus. Le dos reste immobile tout du long.',
  },
  {
    slug: 't-bar-row', name: 'Rowing T-bar', group: 'back', muscles: 'Dos, arrière d’épaule, biceps', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 't-bar-row', garmin: ['ROW', null],
    notes: 'Un bout de la barre calé dans un coin ou un support, disques à l’autre bout, poignée en V sous la barre. Jambes de part et d’autre, genoux fléchis, buste penché, dos plat : tire les disques vers la poitrine en serrant les omoplates, puis redescends bras tendus. Garde la même inclinaison du buste à chaque répétition.',
  },
  {
    slug: 'lat-pulldown', name: 'Tirage vertical', group: 'back', muscles: 'Grand dorsal, biceps', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'lat-pulldown', garmin: ['PULL_UP', null],
    notes: 'Assis, cuisses calées sous les boudins, barre en prise pronation un peu plus large que les épaules. Tire la barre vers le haut de la poitrine en abaissant les coudes le long du corps, buste à peine incliné en arrière, puis remonte jusqu’aux bras tendus. Ne tire pas derrière la nuque et ne te balance pas.',
  },
  {
    slug: 'close-grip-pulldown', name: 'Tirage vertical prise serrée', group: 'back', muscles: 'Grand dorsal, biceps', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'close-grip-pulldown', garmin: ['PULL_UP', null],
    notes: 'Poignée triangle accrochée à la poulie haute, paumes face à face, cuisses calées. Tire la poignée vers le haut de la poitrine en gardant les coudes près du corps, poitrine sortie, puis remonte jusqu’à l’étirement complet.',
  },
  {
    slug: 'seated-cable-row', name: 'Tirage horizontal à la poulie', group: 'back', muscles: 'Dos, arrière d’épaule, biceps', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'seated-cable-row', garmin: ['ROW', null],
    notes: 'Assis face à la poulie basse, pieds sur les cales, genoux légèrement fléchis, poignée triangle en main. Tire la poignée vers le nombril en serrant les omoplates, buste droit, puis tends les bras en laissant les épaules s’avancer un peu. Le buste ne fait pas de va-et-vient : seuls les bras et les omoplates bougent.',
  },
  {
    slug: 'machine-row', name: 'Rowing à la machine', group: 'back', muscles: 'Dos, arrière d’épaule, biceps', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-row', garmin: ['ROW', null],
    notes: 'Règle le siège pour que les poignées arrivent à hauteur du bas de la poitrine, poitrine contre l’appui. Tire les poignées vers toi en serrant les omoplates, marque une seconde, puis tends les bras lentement. La poitrine reste collée à l’appui : si elle décolle, allège.',
  },
  {
    slug: 'straight-arm-pulldown', name: 'Tirage bras tendus à la poulie', group: 'back', muscles: 'Grand dorsal', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'straight-arm-pulldown', garmin: null,
    notes: 'Debout face à la poulie haute, barre droite ou corde en main, buste légèrement penché, bras tendus devant toi. Ramène la barre jusqu’aux cuisses en gardant les bras presque tendus, puis remonte lentement jusqu’à hauteur des yeux. Tu dois sentir le dos sous les aisselles, pas les triceps.',
  },
  {
    slug: 'band-assisted-pull-up', name: 'Tractions assistées à l’élastique', group: 'back', muscles: 'Dos, biceps', equipment: ['pull-up-bar', 'bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'pullup', garmin: ['PULL_UP', null],
    notes: 'Élastique bouclé autour de la barre, un genou ou un pied posé dedans. Même mouvement que les tractions : menton au-dessus de la barre, puis redescends bras tendus sans te balancer. Plus l’élastique est épais, plus il aide : passe à un plus fin quand tu enchaînes 10 répétitions propres.',
  },
  {
    slug: 'band-row', name: 'Rowing à l’élastique', group: 'back', muscles: 'Dos, arrière d’épaule, biceps', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-row', garmin: ['ROW', null],
    notes: 'Assis jambes tendues, élastique passé sous les pieds, ou debout face à un point d’accroche à hauteur de poitrine. Tire les poignées vers le nombril en serrant les omoplates, coudes le long du corps, puis reviens lentement en résistant. Recule ou raccourcis l’élastique pour durcir.',
  },
  {
    slug: 'band-pulldown', name: 'Tirage vertical à l’élastique', group: 'back', muscles: 'Grand dorsal, biceps', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-pulldown', garmin: ['PULL_UP', null],
    notes: 'Élastique accroché en hauteur (haut de porte, barre), à genoux ou assis dessous, une poignée dans chaque main, bras tendus. Tire les coudes vers les hanches en abaissant les épaules, jusqu’à ce que les mains arrivent à hauteur de poitrine, puis remonte lentement. Pense à tirer avec les coudes, pas avec les mains.',
  },
  {
    slug: 'superman', name: 'Superman', group: 'back', muscles: 'Lombaires, fessiers, haut du dos', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'superman', garmin: null,
    notes: 'Allongé sur le ventre, bras tendus devant toi, regard vers le sol. Décolle en même temps les bras, la poitrine et les jambes de quelques centimètres en serrant les fesses, tiens deux secondes, puis repose. Pas besoin de monter haut : cherche la contraction, pas la cambrure.',
  },
  {
    slug: 'dumbbell-shrug', name: 'Shrugs haltères', group: 'back', muscles: 'Trapèzes', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-shrug', garmin: null,
    notes: 'Debout, un haltère dans chaque main le long du corps, bras tendus. Monte les épaules droit vers les oreilles, marque une seconde en haut, puis redescends lentement. Ne fais pas rouler les épaules et ne plie pas les coudes : seul le haussement compte.',
  },
];
