import type { CatalogEntry } from '../types.ts';

/** Shoulder movements (the seated dumbbell press, the lateral raise and the bent-over reverse fly are in legacy.ts). */
export const SHOULDERS_ENTRIES: CatalogEntry[] = [
  {
    slug: 'barbell-overhead-press', name: 'Développé militaire', group: 'shoulders', muscles: 'Épaules, triceps', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-overhead-press', garmin: ['SHOULDER_PRESS', null],
    notes: 'Debout, barre posée sur le haut de la poitrine, mains un peu plus larges que les épaules, fessiers et abdos serrés. Pousse la barre à la verticale en reculant légèrement la tête, puis passe la tête sous la barre en haut, bras tendus. Le point qui compte : ne cambre pas le bas du dos pour finir la répétition, si tu dois le faire, allège.',
  },
  {
    slug: 'arnold-press', name: 'Développé Arnold', group: 'shoulders', muscles: 'Épaules, triceps', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'arnold-press', garmin: ['SHOULDER_PRESS', null],
    notes: 'Assis, dos appuyé, haltères à hauteur du menton, paumes vers toi, coudes devant. En poussant, ouvre les coudes sur les côtés et tourne les poignets pour finir paumes vers l’avant, bras tendus au-dessus de la tête. Refais la rotation inverse en redescendant. Prends plus léger qu’au développé classique.',
  },
  {
    slug: 'machine-shoulder-press', name: 'Développé épaules à la machine', group: 'shoulders', muscles: 'Épaules, triceps', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-shoulder-press', garmin: ['SHOULDER_PRESS', null],
    notes: 'Règle le siège pour que les poignées partent à hauteur des épaules, dos plaqué au dossier. Pousse au-dessus de la tête jusqu’aux bras presque tendus, puis redescends lentement jusqu’au départ. Le dos ne décolle pas du dossier et les épaules ne montent pas vers les oreilles.',
  },
  {
    slug: 'band-overhead-press', name: 'Développé épaules à l’élastique', group: 'shoulders', muscles: 'Épaules, triceps', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-overhead-press', garmin: ['SHOULDER_PRESS', null],
    notes: 'Debout sur l’élastique, pieds largeur de hanches, une poignée dans chaque main à hauteur des épaules. Pousse au-dessus de la tête jusqu’aux bras tendus, puis redescends lentement en résistant. Serre les fessiers pour ne pas cambrer ; écarte les pieds ou prends un élastique plus épais pour durcir.',
  },
  {
    slug: 'pike-push-up', name: 'Pompes piquées', group: 'shoulders', muscles: 'Épaules, triceps', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'pike-push-up', garmin: ['PUSH_UP', null],
    notes: 'Position de pompe, puis monte les fesses pour former un V à l’envers, mains largeur d’épaules, jambes le plus tendues possible. Plie les coudes pour descendre le sommet de la tête vers le sol, un peu devant les mains, puis repousse. Trop facile : pieds surélevés sur une chaise.',
  },
  {
    slug: 'cable-lateral-raise', name: 'Élévations latérales à la poulie', group: 'shoulders', muscles: 'Épaules (deltoïde latéral)', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'cable-lateral-raise', garmin: ['LATERAL_RAISE', null],
    notes: 'De profil à la poulie basse, la poignée dans la main la plus éloignée, l’autre main sur la machine. Monte le bras sur le côté jusqu’à l’horizontale, coude un peu fléchi, puis redescends lentement en laissant la main passer devant toi. Toutes les répétitions d’un bras, puis l’autre.',
  },
  {
    slug: 'machine-lateral-raise', name: 'Élévations latérales à la machine', group: 'shoulders', muscles: 'Épaules (deltoïde latéral)', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-lateral-raise', garmin: ['LATERAL_RAISE', null],
    notes: 'Assis, siège réglé pour que les épaules soient alignées avec l’axe de la machine, bras contre les coussins. Monte les coudes sur les côtés jusqu’à hauteur des épaules, puis redescends lentement. Ne hausse pas les épaules : ce sont les coudes qui montent, pas les trapèzes.',
  },
  {
    slug: 'band-lateral-raise', name: 'Élévations latérales à l’élastique', group: 'shoulders', muscles: 'Épaules (deltoïde latéral)', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-lateral-raise', garmin: ['LATERAL_RAISE', null],
    notes: 'Debout sur le milieu de l’élastique, une extrémité dans chaque main, bras le long du corps. Monte les bras sur les côtés jusqu’à l’horizontale, coudes un peu fléchis, puis redescends lentement en résistant. L’élastique durcit en haut : garde un tempo lent plutôt que de donner de l’élan.',
  },
  {
    slug: 'front-raise', name: 'Élévations frontales', group: 'shoulders', muscles: 'Épaules (deltoïde antérieur)', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'front-raise', garmin: ['LATERAL_RAISE', null],
    notes: 'Debout, un haltère dans chaque main devant les cuisses. Monte les bras devant toi jusqu’à hauteur des épaules, coudes légèrement fléchis, puis redescends lentement. Sans balancer le buste : si tu dois te pencher en arrière pour monter, prends plus léger.',
  },
  {
    slug: 'face-pull', name: 'Face pull', group: 'shoulders', muscles: 'Arrière d’épaule, haut du dos', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'face-pull', garmin: ['ROW', null],
    notes: 'Corde accrochée à la poulie réglée à hauteur du visage, une extrémité dans chaque main, pouces vers toi. Tire la corde vers le front en écartant les mains et en montant les coudes, jusqu’à ce que les mains arrivent de part et d’autre de la tête, puis reviens lentement. Prends léger : c’est l’arrière des épaules qui doit travailler, pas le bas du dos.',
  },
  {
    slug: 'reverse-pec-deck', name: 'Oiseau à la machine', group: 'shoulders', muscles: 'Arrière d’épaule, haut du dos', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'reverse-pec-deck', garmin: ['LATERAL_RAISE', null],
    notes: 'Assis face au dossier du pec deck, poitrine contre l’appui, poignées à hauteur des épaules, bras tendus devant toi. Écarte les bras vers l’arrière jusqu’à ce qu’ils soient alignés avec le corps, puis reviens lentement. Garde les épaules basses et les coudes presque tendus : tu dois sentir l’arrière des épaules, pas le cou.',
  },
  {
    slug: 'band-pull-apart', name: 'Pull-apart à l’élastique', group: 'shoulders', muscles: 'Arrière d’épaule, haut du dos', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-pull-apart', garmin: ['LATERAL_RAISE', null],
    notes: 'Debout, élastique tenu à deux mains devant toi à hauteur des épaules, bras tendus, mains largeur d’épaules. Écarte les mains jusqu’à ce que l’élastique touche la poitrine, en gardant les bras tendus, puis reviens lentement. Les épaules restent basses ; rapproche les mains sur l’élastique pour durcir.',
  },
  {
    slug: 'upright-row', name: 'Rowing menton', group: 'shoulders', muscles: 'Épaules, trapèzes', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'upright-row', garmin: ['ROW', null],
    notes: 'Debout, barre tenue en pronation devant les cuisses, mains un peu plus larges que les épaules. Monte la barre le long du corps en menant avec les coudes, jusqu’à ce que les coudes arrivent à hauteur des épaules, puis redescends lentement. Inutile de monter plus haut ni de serrer les mains : l’erreur courante est de tirer trop lourd en se penchant en arrière.',
  },
];
