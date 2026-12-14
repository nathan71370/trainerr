import type { CatalogEntry } from '../types.ts';

/** Biceps movements (the standing dumbbell curl, the incline curl and the hammer curl are in legacy.ts; chin-ups are in back). */
export const BICEPS_ENTRIES: CatalogEntry[] = [
  {
    slug: 'barbell-curl', name: 'Curl barre', group: 'biceps', muscles: 'Biceps, avant-bras', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-curl', garmin: ['CURL', null],
    notes: 'Debout, barre droite tenue en supination, mains largeur d’épaules, coudes collés au corps. Monte la barre jusqu’aux épaules sans avancer les coudes, puis redescends lentement jusqu’aux bras tendus. Si tu dois balancer le buste ou donner un coup de reins pour monter, allège.',
  },
  {
    slug: 'ez-bar-curl', name: 'Curl barre EZ', group: 'biceps', muscles: 'Biceps, avant-bras', equipment: ['ez-bar'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'ez-bar-curl', garmin: ['CURL', 'STANDING_EZ_BAR_BICEPS_CURL'],
    notes: 'Debout, mains sur les parties coudées de la barre EZ, paumes légèrement tournées l’une vers l’autre, coudes contre le corps. Monte la barre vers les épaules, serre les biceps une seconde en haut, puis redescends lentement jusqu’à l’extension complète. Plus confortable pour les poignets que la barre droite.',
  },
  {
    slug: 'machine-preacher-curl', name: 'Curl pupitre à la machine', group: 'biceps', muscles: 'Biceps', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-preacher-curl', garmin: ['CURL', null],
    notes: 'Règle le siège pour que l’arrière des bras repose entièrement sur le pupitre, aisselles calées en haut du coussin. Monte les poignées vers les épaules, puis redescends lentement jusqu’aux bras presque tendus. Ne décolle pas les coudes du coussin et ne laisse pas la charge retomber en bas.',
  },
  {
    slug: 'cable-curl', name: 'Curl à la poulie basse', group: 'biceps', muscles: 'Biceps', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'cable-curl', garmin: ['CURL', null],
    notes: 'Face à la poulie basse, une barre droite ou EZ accrochée, paumes vers le haut, un pas en arrière pour que le câble soit tendu. Monte la barre vers les épaules en gardant les coudes collés au corps, puis redescends lentement. La poulie garde la tension tout du long : ne te repose pas bras tendus.',
  },
  {
    slug: 'bayesian-cable-curl', name: 'Curl bayésien à la poulie', group: 'biceps', muscles: 'Biceps', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'bayesian-cable-curl', garmin: ['CURL', null],
    notes: 'Dos à la poulie basse, la poignée dans une main, un pas en avant pour que le bras parte tiré vers l’arrière du corps. Monte la main vers l’épaule sans laisser le coude avancer, puis redescends lentement jusqu’à sentir le biceps s’étirer. Toutes les répétitions d’un bras, puis l’autre.',
  },
  {
    slug: 'concentration-curl', name: 'Curl concentré', group: 'biceps', muscles: 'Biceps', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'concentration-curl', garmin: ['CURL', null],
    notes: 'Assis au bout du banc, jambes écartées, l’arrière du bras calé contre l’intérieur de la cuisse, un haltère dans la main. Monte l’haltère vers l’épaule, serre une seconde en haut, puis redescends lentement jusqu’au bras tendu. Le coude reste posé sur la cuisse : seul l’avant-bras bouge.',
  },
  {
    slug: 'spider-curl', name: 'Curl araignée', group: 'biceps', muscles: 'Biceps', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'spider-curl', garmin: ['CURL', null],
    notes: 'Allongé sur le ventre sur un banc incliné à 30-45°, bras pendants à la verticale, un haltère dans chaque main. Monte les haltères vers les épaules sans ramener les coudes vers l’arrière, serre en haut, puis redescends lentement. Prends plus léger qu’au curl debout : impossible de tricher avec le buste.',
  },
  {
    slug: 'band-curl', name: 'Curl à l’élastique', group: 'biceps', muscles: 'Biceps', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-curl', garmin: ['CURL', null],
    notes: 'Debout sur le milieu de l’élastique, une extrémité dans chaque main, paumes vers l’avant, coudes collés au corps. Monte les mains vers les épaules, puis redescends lentement en résistant. Pour durcir, écarte les pieds ou prends un élastique plus épais.',
  },
  {
    slug: 'zottman-curl', name: 'Curl Zottman', group: 'biceps', muscles: 'Biceps, avant-bras', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'zottman-curl', garmin: ['CURL', null],
    notes: 'Debout, un haltère dans chaque main, paumes vers l’avant. Monte comme un curl classique, tourne les poignets en haut pour avoir les paumes vers le bas, puis redescends lentement dans cette position. Retourne les paumes vers l’avant en bas avant la répétition suivante. La descente fait travailler les avant-bras : prends léger.',
  },
];
