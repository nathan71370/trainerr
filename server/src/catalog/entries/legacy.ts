import type { CatalogEntry } from '../types.ts';

/**
 * The built-in exercises from before the catalogue: the 23 of the seed (same texts as
 * SEED_EXERCISES) and the one-arm row, removed from the seed but still in the databases.
 * Their slug is their figure (except the one-arm row) and their Garmin pair is the one
 * BY_ANIM gave them.
 *
 * Careful: `seedIfEmpty` (server/src/db.ts) resolves the seeded workouts (SEED_WORKOUTS) by
 * catalogue NAME. Renaming an entry used there requires mapping the seed by slug first.
 */
export const LEGACY_ENTRIES: CatalogEntry[] = [
  {
    slug: 'pullup', name: 'Tractions', group: 'back', muscles: 'Dos, biceps', equipment: ['pull-up-bar'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'pullup', garmin: ['PULL_UP', 'PULL_UP'],
    notes: 'Prise pronation, mains un peu plus larges que les épaules. Monte le menton au-dessus de la barre, redescends bras tendus sans te balancer. Arrête chaque série avec 1 ou 2 répétitions en réserve, jamais à l’échec : c’est ce qui fait progresser. Si une répétition ne passe plus, finis la série en négatives.',
  },
  {
    slug: 'chinup', name: 'Chin-ups', group: 'back', muscles: 'Biceps, dos', equipment: ['pull-up-bar'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'chinup', garmin: ['PULL_UP', 'CHIN_UP'],
    notes: 'Prise supination (paumes vers toi), largeur d’épaules. Même mouvement que les tractions, les biceps travaillent davantage.',
  },
  {
    slug: 'chest-row', name: 'Rowing buste appuyé sur banc incliné', group: 'back', muscles: 'Dos, arrière d’épaule', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'chest-row', garmin: ['ROW', 'CHEST_SUPPORTED_DUMBBELL_ROW'],
    notes: 'Banc incliné à 30-45°, poitrine contre le dossier, un haltère dans chaque main, paumes face à face. Tire les coudes le long du corps vers les hanches en serrant les omoplates, puis redescends bras tendus. L’épaule reste basse, loin de l’oreille.',
  },
  {
    slug: 'reverse-fly', name: 'Oiseau buste penché', group: 'shoulders', muscles: 'Arrière d’épaule, haut du dos', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'reverse-fly', garmin: ['LATERAL_RAISE', 'BENT_OVER_LATERAL_RAISE'],
    notes: 'Buste penché vers l’avant, genoux légèrement fléchis. Écarte les haltères sur les côtés, coudes un peu pliés, sans monter les épaules. Dernière série jusqu’à l’échec. Quand toutes les séries touchent le haut de la fourchette, monte la charge.',
  },
  {
    slug: 'incline-curl', name: 'Curl incliné sur banc', group: 'biceps', muscles: 'Biceps', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'incline-curl', garmin: ['CURL', 'INCLINE_DUMBBELL_BICEPS_CURL'],
    notes: 'Assis sur le banc incliné, bras pendants. Monte les haltères en gardant les coudes fixes, redescends lentement jusqu’à l’extension complète.',
  },
  {
    slug: 'leg-raise', name: 'Relevés de jambes', group: 'core', muscles: 'Abdominaux', equipment: ['pull-up-bar'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'leg-raise', garmin: ['LEG_RAISE', 'HANGING_LEG_RAISE'],
    notes: 'Suspendu à la barre. Remonte les genoux vers la poitrine en enroulant le bassin : c’est le bas du dos qui s’arrondit qui fait travailler les abdos, lever seulement les cuisses fait travailler les fléchisseurs de hanche. Redescends en 3 secondes, sans balancier. Quand 15 répétitions passent proprement, fais-les jambes tendues.',
  },
  {
    slug: 'dip', name: 'Dips', group: 'chest', muscles: 'Pectoraux, triceps', equipment: ['dip-station'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'dip', garmin: ['TRICEPS_EXTENSION', 'BODY_WEIGHT_DIP'],
    notes: 'Buste légèrement penché vers l’avant pour viser les pecs. Descends jusqu’à ce que les épaules passent sous les coudes, puis repousse.',
  },
  {
    slug: 'incline-press', name: 'Développé incliné', group: 'chest', muscles: 'Haut des pectoraux, épaules', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'incline-press', garmin: ['BENCH_PRESS', 'INCLINE_DUMBBELL_BENCH_PRESS'],
    notes: 'Banc incliné à 30-45°. Pousse les haltères au-dessus du haut de la poitrine, redescends jusqu’au niveau des épaules.',
  },
  {
    slug: 'shoulder-press', name: 'Développé épaules assis', group: 'shoulders', muscles: 'Épaules, triceps', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'shoulder-press', garmin: ['SHOULDER_PRESS', 'SEATED_DUMBBELL_SHOULDER_PRESS'],
    notes: 'Assis, dos appuyé, haltères au niveau des oreilles. Pousse au-dessus de la tête sans cambrer, redescends en contrôlant.',
  },
  {
    slug: 'lateral-raise', name: 'Élévations latérales', group: 'shoulders', muscles: 'Épaules (deltoïde latéral)', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'lateral-raise', garmin: ['LATERAL_RAISE', 'DUMBBELL_LATERAL_RAISE'],
    notes: 'Debout, haltères légers. Monte les bras sur les côtés jusqu’à l’horizontale, coudes un peu fléchis, puis redescends lentement. Dernière série jusqu’à l’échec. Quand toutes les séries touchent le haut de la fourchette, monte la charge.',
  },
  {
    slug: 'plank', name: 'Gainage', group: 'core', muscles: 'Tronc', equipment: ['bodyweight'],
    mode: 'time', weighted: false, unilateral: false, anim: 'plank', garmin: ['PLANK', 'PLANK'],
    notes: 'Planche sur les avant-bras, corps aligné des talons à la tête. Serre les abdos et les fesses, respire calmement.',
  },
  {
    slug: 'inverted-row', name: 'Rowing inversé', group: 'back', muscles: 'Dos, arrière d’épaule', equipment: ['dip-station'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'inverted-row', garmin: ['ROW', 'INVERTED_ROW'],
    notes: 'Sous les barres de dips, mains sur les poignées, paumes face à face, bras tendus, talons au sol, corps gainé en planche. Tire la poitrine vers les poignées en serrant les omoplates, coudes le long du corps, puis redescends bras tendus. Trop dur : plie les genoux, pieds à plat. Trop facile : surélève les pieds.',
  },
  {
    slug: 'standing-curl', name: 'Curl haltères debout', group: 'biceps', muscles: 'Biceps', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'standing-curl', garmin: ['CURL', 'STANDING_EZ_BAR_BICEPS_CURL'],
    notes: 'Debout, un haltère dans chaque main, paumes vers l’avant, coudes collés au corps. Monte les haltères sans avancer les coudes ni balancer le buste (dos contre un mur si besoin), redescends lentement jusqu’à l’extension complète. Dernière série jusqu’à l’échec. Quand toutes les séries touchent le haut de la fourchette, monte la charge.',
  },
  {
    slug: 'negative-pullup', name: 'Tractions négatives', group: 'back', muscles: 'Dos, biceps', equipment: ['pull-up-bar'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'negative-pullup', garmin: ['PULL_UP', 'PULL_UP'],
    notes: 'Monte sur une chaise ou saute pour avoir le menton au-dessus de la barre, puis descends le plus lentement possible, 4 à 5 secondes, jusqu’aux bras tendus. Remonte avec la chaise, pas en tirant. Une répétition = une descente. Arrête la série quand la descente devient rapide.',
  },
  {
    slug: 'ab-wheel', name: 'Roue abdominale', group: 'core', muscles: 'Abdominaux, tronc', equipment: ['ab-wheel'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'ab-wheel', garmin: ['CORE', 'KNEELING_AB_WHEEL'],
    notes: 'À genoux sur un tapis, bras tendus sur la roue. Avant de partir, bassin rentré et abdos serrés, et tu gardes ça tout du long. Avance seulement jusqu’où le dos reste plat : s’il se creuse, tu es allé trop loin. Reviens en poussant avec les abdos, sans casser les hanches ni plier les coudes. 2 secondes aller, 2 secondes retour. Quand 3×10 passent poitrine au sol, dos plat, passe à 10-12 puis allonge encore.',
  },
  {
    slug: 'hammer-curl', name: 'Curl marteau', group: 'biceps', muscles: 'Biceps, avant-bras', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'hammer-curl', garmin: ['CURL', 'DUMBBELL_HAMMER_CURL'],
    notes: 'Debout, un haltère dans chaque main, paumes face à face, pouces vers le haut, coudes collés au corps. Monte les haltères sans tourner les poignets ni avancer les coudes, redescends lentement. Dernière série jusqu’à l’échec.',
  },
  {
    slug: 'triceps-extension', name: 'Extension triceps au-dessus de la tête', group: 'triceps', muscles: 'Triceps', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'triceps-extension', garmin: ['TRICEPS_EXTENSION', 'OVERHEAD_DUMBBELL_TRICEPS_EXTENSION'],
    notes: 'Assis ou debout, un haltère tenu à deux mains au-dessus de la tête. Descends-le derrière la nuque, coudes serrés et pointés vers le plafond, puis tends les bras sans cambrer. Seuls les avant-bras bougent. Dernière série jusqu’à l’échec.',
  },
  {
    slug: 'deficit-pushup', name: 'Pompes sur poignées', group: 'chest', muscles: 'Pectoraux, triceps', equipment: ['dip-station'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'deficit-pushup', garmin: ['PUSH_UP', 'PUSH_UP'],
    notes: 'Mains sur les poignées de la chaise romaine, corps gainé en planche. Descends la poitrine plus bas que les mains pour étirer les pectoraux, puis repousse. Chaque série jusqu’à l’échec : c’est le dernier exercice de poussée, tu peux tout donner. Trop facile : pieds surélevés sur une chaise.',
  },
  {
    slug: 'long-plank', name: 'Gainage long levier', group: 'core', muscles: 'Tronc', equipment: ['bodyweight'],
    mode: 'time', weighted: false, unilateral: false, anim: 'long-plank', garmin: ['PLANK', 'EXTENDED_PLANK'],
    notes: 'Planche sur les avant-bras, mais les coudes posés une main en avant des épaules. Bassin rentré, fesses et abdos serrés à fond, comme pour rapprocher les coudes des pieds. Bien plus dur que le gainage classique : arrête dès que le bas du dos se creuse.',
  },
  {
    slug: 'bulgarian-split-squat', name: 'Fente bulgare', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'bulgarian-split-squat', garmin: ['LUNGE', 'DUMBBELL_BULGARIAN_SPLIT_SQUAT'],
    notes: 'Pied arrière posé sur le banc, pied avant loin devant, un haltère dans chaque main. Descends à la verticale jusqu’à ce que la cuisse avant soit horizontale, buste légèrement penché, puis repousse dans le talon avant. Toutes les répétitions d’une jambe, puis l’autre.',
  },
  {
    slug: 'rdl', name: 'Soulevé de terre jambes tendues', group: 'hamstrings', muscles: 'Ischio-jambiers, fessiers, bas du dos', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'rdl', garmin: ['DEADLIFT', 'DUMBBELL_STRAIGHT_LEG_DEADLIFT'],
    notes: 'Debout, haltères devant les cuisses, genoux à peine fléchis. Recule les fesses et descends les haltères le long des jambes, dos plat, jusqu’à sentir l’étirement derrière les cuisses, puis remonte en poussant les hanches vers l’avant. Le dos ne s’arrondit jamais.',
  },
  {
    slug: 'goblet-squat', name: 'Squat goblet', group: 'quadriceps', muscles: 'Quadriceps, fessiers', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'goblet-squat', garmin: ['SQUAT', 'GOBLET_SQUAT'],
    notes: 'Un haltère tenu à deux mains contre la poitrine, pieds un peu plus larges que les épaules. Descends les fesses entre les talons, genoux dans l’axe des pieds, buste droit, puis remonte. Dernière série jusqu’à l’échec.',
  },
  {
    slug: 'calf-raise', name: 'Mollets sur une marche', group: 'calves', muscles: 'Mollets', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'calf-raise', garmin: ['CALF_RAISE', 'SINGLE_LEG_STANDING_CALF_RAISE'],
    notes: 'Avant du pied sur une marche, talon dans le vide, une main sur un appui. Descends le talon le plus bas possible, marque une seconde, puis monte sur la pointe le plus haut possible. Une jambe à la fois. Trop facile : un haltère dans la main du même côté.',
  },
  {
    slug: 'one-arm-row', name: 'Rowing haltère à un bras', group: 'back', muscles: 'Dos, arrière d’épaule', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'row', garmin: ['ROW', 'ONE_ARM_BENT_OVER_ROW'],
    notes: 'Une main appuyée sur le banc, dos plat. Tire l’haltère vers la hanche, coude près du corps, puis redescends en contrôlant. Fais les deux côtés.',
  },
];
