import type { CatalogEntry } from '../types.ts';

/** Chest movements (the dips, the dumbbell incline press and the push-ups on handles are in legacy.ts). */
export const CHEST_ENTRIES: CatalogEntry[] = [
  {
    slug: 'barbell-bench-press', name: 'Développé couché', group: 'chest', muscles: 'Pectoraux, triceps, épaules', equipment: ['barbell', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-bench-press', garmin: ['BENCH_PRESS', null],
    notes: 'Allongé sur le banc, yeux sous la barre, pieds à plat, omoplates serrées et basses. Descends la barre jusqu’au bas des pectoraux, coudes à environ 45° du corps, puis pousse jusqu’aux bras tendus sans décoller les fesses. Règle les sécurités du rack juste sous la poitrine, ou demande à quelqu’un de te parer dès que tu approches de l’échec.',
  },
  {
    slug: 'dumbbell-bench-press', name: 'Développé couché haltères', group: 'chest', muscles: 'Pectoraux, triceps, épaules', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-bench-press', garmin: ['BENCH_PRESS', null],
    notes: 'Allongé sur le banc plat, un haltère dans chaque main au-dessus de la poitrine, omoplates serrées. Descends les haltères sur les côtés de la poitrine jusqu’à sentir l’étirement des pecs, puis pousse en les rapprochant légèrement en haut. Pour finir la série, pose les haltères sur les cuisses avant de te redresser.',
  },
  {
    slug: 'barbell-incline-bench-press', name: 'Développé incliné barre', group: 'chest', muscles: 'Haut des pectoraux, épaules, triceps', equipment: ['barbell', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-incline-bench-press', garmin: ['BENCH_PRESS', null],
    notes: 'Banc incliné à 30-45°, omoplates serrées, pieds à plat. Descends la barre sur le haut de la poitrine, sous les clavicules, puis pousse à la verticale. Plus le banc est incliné, plus les épaules prennent le relais : reste vers 30° pour viser les pecs. Comme au couché, sécurités réglées ou pareur.',
  },
  {
    slug: 'smith-incline-press', name: 'Développé incliné à la Smith', group: 'chest', muscles: 'Haut des pectoraux, épaules, triceps', equipment: ['smith', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'smith-incline-press', garmin: ['BENCH_PRESS', null],
    notes: 'Banc incliné à 30° placé pour que la barre descende sur le haut de la poitrine. Déverrouille la barre en la tournant, descends sous les clavicules, puis pousse sans décoller les fesses. Règle les butées de sécurité à hauteur de la poitrine pour que la barre s’y arrête si tu cales : c’est ce qui te permet d’aller près de l’échec seul.',
  },
  {
    slug: 'machine-chest-press', name: 'Chest press à la machine', group: 'chest', muscles: 'Pectoraux, triceps, épaules', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-chest-press', garmin: ['BENCH_PRESS', null],
    notes: 'Règle le siège pour que les poignées arrivent à hauteur du milieu de la poitrine. Dos plaqué au dossier, omoplates serrées, pousse jusqu’aux bras presque tendus puis reviens lentement jusqu’à sentir l’étirement des pecs. Garde les épaules basses, loin des oreilles.',
  },
  {
    slug: 'pec-deck', name: 'Pec deck', group: 'chest', muscles: 'Pectoraux', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'pec-deck', garmin: null,
    notes: 'Assis, dos au dossier, siège réglé pour que les poignées soient à hauteur de poitrine, coudes légèrement fléchis. Ramène les bras devant toi en serrant les pecs, marque une seconde, puis ouvre lentement sans laisser les épaules partir en arrière. Les bras gardent le même angle tout du long : ce n’est pas une poussée.',
  },
  {
    slug: 'cable-crossover', name: 'Écartés à la poulie vis-à-vis', group: 'chest', muscles: 'Pectoraux', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'cable-crossover', garmin: null,
    notes: 'Poulies réglées en haut, une poignée dans chaque main, un pas en avant, buste légèrement penché. Ramène les mains l’une vers l’autre devant le bas de la poitrine, coudes un peu fléchis et fixes, puis laisse les bras s’ouvrir lentement jusqu’à l’étirement. Si les coudes se plient et se déplient, tu pousses au lieu de faire des écartés : allège.',
  },
  {
    slug: 'dumbbell-fly', name: 'Écartés couché haltères', group: 'chest', muscles: 'Pectoraux', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-fly', garmin: null,
    notes: 'Allongé sur le banc plat, haltères au-dessus de la poitrine, paumes face à face, coudes légèrement fléchis. Ouvre les bras en arc de cercle jusqu’à ce que les coudes arrivent à hauteur du banc, puis referme en serrant les pecs. Prends léger : l’étirement en bas suffit, descendre plus bas tire sur les épaules.',
  },
  {
    slug: 'push-up', name: 'Pompes', group: 'chest', muscles: 'Pectoraux, triceps, épaules', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'push-up', garmin: ['PUSH_UP', 'PUSH_UP'],
    notes: 'Mains au sol un peu plus larges que les épaules, corps gainé en planche des talons à la tête. Descends la poitrine jusqu’à frôler le sol, coudes à environ 45° du corps, puis repousse. Le bassin ne s’affaisse pas et ne monte pas : serre les fesses et les abdos.',
  },
  {
    slug: 'incline-push-up', name: 'Pompes mains surélevées', group: 'chest', muscles: 'Pectoraux, triceps, épaules', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'incline-push-up', garmin: ['PUSH_UP', null],
    notes: 'Mains sur un banc, une table ou un plan de travail stable, corps gainé en planche. Descends la poitrine jusqu’au bord, puis repousse. Plus l’appui est haut, plus c’est facile : c’est la version pour apprendre les pompes, baisse l’appui à mesure que tu progresses.',
  },
  {
    slug: 'decline-push-up', name: 'Pompes pieds surélevés', group: 'chest', muscles: 'Haut des pectoraux, épaules, triceps', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'decline-push-up', garmin: ['PUSH_UP', null],
    notes: 'Pieds posés sur une chaise ou un banc, mains au sol un peu plus larges que les épaules. Descends le visage et la poitrine vers le sol sans casser le bassin, puis repousse. Plus dur que les pompes classiques, avec davantage de travail pour le haut des pecs et les épaules.',
  },
  {
    slug: 'band-chest-press', name: 'Développé debout à l’élastique', group: 'chest', muscles: 'Pectoraux, triceps, épaules', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-chest-press', garmin: null,
    notes: 'Élastique accroché derrière toi à hauteur de poitrine (porte, poteau), une poignée dans chaque main, un pas en avant, pieds décalés. Pousse les mains devant toi jusqu’aux bras tendus, puis reviens lentement en résistant à l’élastique. Éloigne-toi du point d’accroche pour durcir.',
  },
  {
    slug: 'dumbbell-pullover', name: 'Pull-over haltère', group: 'chest', muscles: 'Pectoraux, grand dorsal', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-pullover', garmin: null,
    notes: 'Allongé sur le banc, un haltère tenu à deux mains au-dessus de la poitrine, coudes légèrement fléchis. Descends l’haltère derrière la tête en arc de cercle jusqu’à sentir l’étirement sous les bras, puis ramène-le au-dessus de la poitrine. Les coudes gardent le même angle et le bas du dos ne se cambre pas.',
  },
];
