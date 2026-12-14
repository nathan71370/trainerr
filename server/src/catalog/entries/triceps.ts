import type { CatalogEntry } from '../types.ts';

/** Triceps movements (the overhead dumbbell extension is in legacy.ts; dips are in chest). */
export const TRICEPS_ENTRIES: CatalogEntry[] = [
  {
    slug: 'close-grip-bench-press', name: 'Développé couché prise serrée', group: 'triceps', muscles: 'Triceps, pectoraux, épaules', equipment: ['barbell', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'close-grip-bench-press', garmin: ['BENCH_PRESS', null],
    notes: 'Allongé sur le banc, mains largeur d’épaules sur la barre, pas plus serrées. Descends la barre vers le bas de la poitrine en gardant les coudes près du corps, puis pousse jusqu’aux bras tendus. Les poignets restent droits au-dessus des coudes. Fais-le dans un rack avec les barres de sécurité réglées, ou avec un partenaire.',
  },
  {
    slug: 'ez-bar-skull-crusher', name: 'Barre au front', group: 'triceps', muscles: 'Triceps', equipment: ['ez-bar', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'ez-bar-skull-crusher', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Allongé sur le banc, barre EZ tenue bras tendus au-dessus de la poitrine, mains sur les parties coudées. Plie seulement les coudes pour descendre la barre vers le front ou juste derrière la tête, puis tends les bras. Les coudes restent pointés vers le plafond et ne s’écartent pas : s’ils partent, allège.',
  },
  {
    slug: 'cable-pushdown', name: 'Extension triceps à la poulie haute', group: 'triceps', muscles: 'Triceps', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'cable-pushdown', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Face à la poulie haute, une barre ou une corde en main, coudes collés aux côtes, buste légèrement penché vers l’avant. Pousse vers le bas jusqu’aux bras tendus, puis remonte lentement jusqu’à ce que les avant-bras dépassent l’horizontale. Les coudes ne bougent pas : si les épaules poussent, c’est trop lourd.',
  },
  {
    slug: 'overhead-cable-extension', name: 'Extension triceps à la poulie au-dessus de la tête', group: 'triceps', muscles: 'Triceps', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'overhead-cable-extension', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Dos à la poulie, corde accrochée en bas ou à mi-hauteur, une extrémité dans chaque main derrière la tête, un pied en avant, buste penché. Tends les bras vers l’avant et au-dessus de la tête, puis reviens lentement en laissant les mains passer derrière la nuque. Les coudes restent serrés et pointés vers l’avant, le bas du dos ne se creuse pas.',
  },
  {
    slug: 'lying-dumbbell-extension', name: 'Extension triceps couché haltères', group: 'triceps', muscles: 'Triceps', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'lying-dumbbell-extension', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Allongé sur le banc, un haltère dans chaque main bras tendus au-dessus des épaules, paumes face à face. Plie les coudes pour descendre les haltères de chaque côté de la tête, puis tends les bras. Seuls les avant-bras bougent ; descends lentement, les haltères passent près du visage.',
  },
  {
    slug: 'dumbbell-kickback', name: 'Kickback haltères', group: 'triceps', muscles: 'Triceps', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-kickback', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Buste penché vers l’avant, dos plat, genoux fléchis, un haltère léger dans chaque main, bras collés le long du corps et coudes pliés à 90°. Tends les bras vers l’arrière jusqu’à ce qu’ils soient alignés avec le buste, serre une seconde, puis reviens lentement. Le haut du bras ne bouge pas : s’il balance, prends plus léger.',
  },
  {
    slug: 'bench-dip', name: 'Dips sur banc', group: 'triceps', muscles: 'Triceps, pectoraux, épaules', equipment: ['bench'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'bench-dip', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Mains posées au bord du banc derrière toi, doigts vers l’avant, jambes devant, talons au sol, fesses près du banc. Plie les coudes vers l’arrière pour descendre jusqu’à ce que les bras soient à peu près à l’horizontale, puis repousse. Ne descends pas plus bas si l’avant des épaules tire. Trop facile : jambes tendues, puis pieds surélevés.',
  },
  {
    slug: 'diamond-push-up', name: 'Pompes diamant', group: 'triceps', muscles: 'Triceps, pectoraux', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'diamond-push-up', garmin: ['PUSH_UP', null],
    notes: 'Position de pompe, mains rapprochées sous la poitrine, pouces et index qui se touchent en formant un losange. Descends la poitrine vers les mains en gardant les coudes près du corps, puis repousse, corps gainé du début à la fin. Trop dur : genoux au sol.',
  },
  {
    slug: 'machine-triceps-extension', name: 'Extension triceps à la machine', group: 'triceps', muscles: 'Triceps', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-triceps-extension', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Règle le siège pour que les coudes soient alignés avec l’axe de la machine, l’arrière des bras posé sur le coussin. Tends les bras jusqu’à l’extension complète, puis reviens lentement jusqu’à ce que les avant-bras dépassent l’horizontale. Les coudes restent sur le coussin tout du long.',
  },
  {
    slug: 'machine-dip', name: 'Dips à la machine', group: 'triceps', muscles: 'Triceps, pectoraux', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-dip', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Assis, dos contre le dossier, mains sur les poignées de chaque côté du corps, coudes pliés vers l’arrière. Pousse vers le bas jusqu’aux bras tendus, puis remonte lentement jusqu’à ce que les mains arrivent sous la poitrine. Garde les épaules basses, loin des oreilles.',
  },
  {
    slug: 'band-pushdown', name: 'Extension triceps à l’élastique', group: 'triceps', muscles: 'Triceps', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-pushdown', garmin: ['TRICEPS_EXTENSION', null],
    notes: 'Élastique accroché en hauteur, en haut d’une porte ou à une barre, une extrémité dans chaque main, coudes collés aux côtes. Pousse vers le bas jusqu’aux bras tendus, puis remonte lentement jusqu’à ce que les avant-bras dépassent l’horizontale. Recule d’un pas ou prends un élastique plus épais pour durcir.',
  },
];
