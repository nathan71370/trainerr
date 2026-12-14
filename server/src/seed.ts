/** Content of the first start: the dip station + dumbbells + adjustable bench program (upper body A/B, legs C). */

export const DEFAULT_REST_SECONDS = 90;

export interface SeedExercise {
  name: string;
  muscles: string;
  mode: 'reps' | 'time';
  weighted: boolean;
  unilateral: boolean;
  notes: string;
  /** animated figure (catalogue on the client side) */
  anim: string;
}

/**
 * Frozen reference of the built-in texts from before the catalogue (catalog/entries/legacy.ts
 * now holds them): used to recognise unedited rows and by the older data migrations. Do not edit.
 */
export const SEED_EXERCISES: SeedExercise[] = [
  { name: 'Tractions', anim: 'pullup', muscles: 'Dos, biceps', mode: 'reps', weighted: false, unilateral: false,
    notes: 'Prise pronation, mains un peu plus larges que les épaules. Monte le menton au-dessus de la barre, redescends bras tendus sans te balancer. Arrête chaque série avec 1 ou 2 répétitions en réserve, jamais à l’échec : c’est ce qui fait progresser. Si une répétition ne passe plus, finis la série en négatives.' },
  { name: 'Chin-ups', anim: 'chinup', muscles: 'Biceps, dos', mode: 'reps', weighted: false, unilateral: false,
    notes: 'Prise supination (paumes vers toi), largeur d’épaules. Même mouvement que les tractions, les biceps travaillent davantage.' },
  { name: 'Rowing buste appuyé sur banc incliné', anim: 'chest-row', muscles: 'Dos, arrière d’épaule', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Banc incliné à 30-45°, poitrine contre le dossier, un haltère dans chaque main, paumes face à face. Tire les coudes le long du corps vers les hanches en serrant les omoplates, puis redescends bras tendus. L’épaule reste basse, loin de l’oreille.' },
  { name: 'Oiseau buste penché', anim: 'reverse-fly', muscles: 'Arrière d’épaule, haut du dos', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Buste penché vers l’avant, genoux légèrement fléchis. Écarte les haltères sur les côtés, coudes un peu pliés, sans monter les épaules. Dernière série jusqu’à l’échec. Quand toutes les séries touchent le haut de la fourchette, monte la charge.' },
  { name: 'Curl incliné sur banc', anim: 'incline-curl', muscles: 'Biceps', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Assis sur le banc incliné, bras pendants. Monte les haltères en gardant les coudes fixes, redescends lentement jusqu’à l’extension complète.' },
  { name: 'Relevés de jambes', anim: 'leg-raise', muscles: 'Abdominaux', mode: 'reps', weighted: false, unilateral: false,
    notes: 'Suspendu à la barre. Remonte les genoux vers la poitrine en enroulant le bassin : c’est le bas du dos qui s’arrondit qui fait travailler les abdos, lever seulement les cuisses fait travailler les fléchisseurs de hanche. Redescends en 3 secondes, sans balancier. Quand 15 répétitions passent proprement, fais-les jambes tendues.' },
  { name: 'Dips', anim: 'dip', muscles: 'Pectoraux, triceps', mode: 'reps', weighted: false, unilateral: false,
    notes: 'Buste légèrement penché vers l’avant pour viser les pecs. Descends jusqu’à ce que les épaules passent sous les coudes, puis repousse.' },
  { name: 'Développé incliné', anim: 'incline-press', muscles: 'Haut des pectoraux, épaules', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Banc incliné à 30-45°. Pousse les haltères au-dessus du haut de la poitrine, redescends jusqu’au niveau des épaules.' },
  { name: 'Développé épaules assis', anim: 'shoulder-press', muscles: 'Épaules, triceps', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Assis, dos appuyé, haltères au niveau des oreilles. Pousse au-dessus de la tête sans cambrer, redescends en contrôlant.' },
  { name: 'Élévations latérales', anim: 'lateral-raise', muscles: 'Épaules (deltoïde latéral)', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Debout, haltères légers. Monte les bras sur les côtés jusqu’à l’horizontale, coudes un peu fléchis, puis redescends lentement. Dernière série jusqu’à l’échec. Quand toutes les séries touchent le haut de la fourchette, monte la charge.' },
  { name: 'Gainage', anim: 'plank', muscles: 'Tronc', mode: 'time', weighted: false, unilateral: false,
    notes: 'Planche sur les avant-bras, corps aligné des talons à la tête. Serre les abdos et les fesses, respire calmement.' },
  { name: 'Rowing inversé', anim: 'inverted-row', muscles: 'Dos, arrière d’épaule', mode: 'reps', weighted: false, unilateral: false,
    notes: 'Sous les barres de dips, mains sur les poignées, paumes face à face, bras tendus, talons au sol, corps gainé en planche. Tire la poitrine vers les poignées en serrant les omoplates, coudes le long du corps, puis redescends bras tendus. Trop dur : plie les genoux, pieds à plat. Trop facile : surélève les pieds.' },
  { name: 'Curl haltères debout', anim: 'standing-curl', muscles: 'Biceps', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Debout, un haltère dans chaque main, paumes vers l’avant, coudes collés au corps. Monte les haltères sans avancer les coudes ni balancer le buste (dos contre un mur si besoin), redescends lentement jusqu’à l’extension complète. Dernière série jusqu’à l’échec. Quand toutes les séries touchent le haut de la fourchette, monte la charge.' },
  { name: 'Tractions négatives', anim: 'negative-pullup', muscles: 'Dos, biceps', mode: 'reps', weighted: false, unilateral: false,
    notes: 'Monte sur une chaise ou saute pour avoir le menton au-dessus de la barre, puis descends le plus lentement possible, 4 à 5 secondes, jusqu’aux bras tendus. Remonte avec la chaise, pas en tirant. Une répétition = une descente. Arrête la série quand la descente devient rapide.' },
  { name: 'Roue abdominale', anim: 'ab-wheel', muscles: 'Abdominaux, tronc', mode: 'reps', weighted: false, unilateral: false,
    notes: 'À genoux sur un tapis, bras tendus sur la roue. Avant de partir, bassin rentré et abdos serrés, et tu gardes ça tout du long. Avance seulement jusqu’où le dos reste plat : s’il se creuse, tu es allé trop loin. Reviens en poussant avec les abdos, sans casser les hanches ni plier les coudes. 2 secondes aller, 2 secondes retour. Quand 3×10 passent poitrine au sol, dos plat, passe à 10-12 puis allonge encore.' },
  { name: 'Curl marteau', anim: 'hammer-curl', muscles: 'Biceps, avant-bras', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Debout, un haltère dans chaque main, paumes face à face, pouces vers le haut, coudes collés au corps. Monte les haltères sans tourner les poignets ni avancer les coudes, redescends lentement. Dernière série jusqu’à l’échec.' },
  { name: 'Extension triceps au-dessus de la tête', anim: 'triceps-extension', muscles: 'Triceps', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Assis ou debout, un haltère tenu à deux mains au-dessus de la tête. Descends-le derrière la nuque, coudes serrés et pointés vers le plafond, puis tends les bras sans cambrer. Seuls les avant-bras bougent. Dernière série jusqu’à l’échec.' },
  { name: 'Pompes sur poignées', anim: 'deficit-pushup', muscles: 'Pectoraux, triceps', mode: 'reps', weighted: false, unilateral: false,
    notes: 'Mains sur les poignées de la chaise romaine, corps gainé en planche. Descends la poitrine plus bas que les mains pour étirer les pectoraux, puis repousse. Chaque série jusqu’à l’échec : c’est le dernier exercice de poussée, tu peux tout donner. Trop facile : pieds surélevés sur une chaise.' },
  { name: 'Gainage long levier', anim: 'long-plank', muscles: 'Tronc', mode: 'time', weighted: false, unilateral: false,
    notes: 'Planche sur les avant-bras, mais les coudes posés une main en avant des épaules. Bassin rentré, fesses et abdos serrés à fond, comme pour rapprocher les coudes des pieds. Bien plus dur que le gainage classique : arrête dès que le bas du dos se creuse.' },
  { name: 'Fente bulgare', anim: 'bulgarian-split-squat', muscles: 'Quadriceps, fessiers', mode: 'reps', weighted: true, unilateral: true,
    notes: 'Pied arrière posé sur le banc, pied avant loin devant, un haltère dans chaque main. Descends à la verticale jusqu’à ce que la cuisse avant soit horizontale, buste légèrement penché, puis repousse dans le talon avant. Toutes les répétitions d’une jambe, puis l’autre.' },
  { name: 'Soulevé de terre jambes tendues', anim: 'rdl', muscles: 'Ischio-jambiers, fessiers, bas du dos', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Debout, haltères devant les cuisses, genoux à peine fléchis. Recule les fesses et descends les haltères le long des jambes, dos plat, jusqu’à sentir l’étirement derrière les cuisses, puis remonte en poussant les hanches vers l’avant. Le dos ne s’arrondit jamais.' },
  { name: 'Squat goblet', anim: 'goblet-squat', muscles: 'Quadriceps, fessiers', mode: 'reps', weighted: true, unilateral: false,
    notes: 'Un haltère tenu à deux mains contre la poitrine, pieds un peu plus larges que les épaules. Descends les fesses entre les talons, genoux dans l’axe des pieds, buste droit, puis remonte. Dernière série jusqu’à l’échec.' },
  { name: 'Mollets sur une marche', anim: 'calf-raise', muscles: 'Mollets', mode: 'reps', weighted: false, unilateral: true,
    notes: 'Avant du pied sur une marche, talon dans le vide, une main sur un appui. Descends le talon le plus bas possible, marque une seconde, puis monte sur la pointe le plus haut possible. Une jambe à la fois. Trop facile : un haltère dans la main du même côté.' },
];

export interface SeedWorkout {
  name: string;
  subtitle: string;
  /** warm-up shown before the first set, one step per line */
  warmup: string;
  items: { exercise: string; sets: number; targetMin: number | null; targetMax: number | null }[];
}

export const SEED_WORKOUTS: SeedWorkout[] = [
  {
    name: 'Séance A',
    subtitle: 'Tirage',
    warmup: [
      'Cercles de bras : 10 vers l’avant, 10 vers l’arrière',
      'Suspendu à la barre, bras tendus : 8 haussements d’omoplates (abaisse les épaules sans plier les coudes)',
      '2 ou 3 tractions faciles, loin de l’échec',
    ].join('\n'),
    items: [
      { exercise: 'Tractions', sets: 3, targetMin: 3, targetMax: 5 },
      { exercise: 'Tractions négatives', sets: 3, targetMin: 3, targetMax: 5 },
      { exercise: 'Rowing inversé', sets: 4, targetMin: 8, targetMax: 12 },
      { exercise: 'Oiseau buste penché', sets: 3, targetMin: 12, targetMax: 15 },
      { exercise: 'Curl haltères debout', sets: 3, targetMin: 8, targetMax: 12 },
      { exercise: 'Curl marteau', sets: 3, targetMin: 10, targetMax: 12 },
      { exercise: 'Roue abdominale', sets: 3, targetMin: 6, targetMax: 10 },
    ],
  },
  {
    name: 'Séance B',
    subtitle: 'Poussée',
    warmup: [
      'Cercles de bras : 10 vers l’avant, 10 vers l’arrière',
      '10 pompes tranquilles',
      '3 dips faciles, sans descendre à fond',
    ].join('\n'),
    items: [
      { exercise: 'Dips', sets: 4, targetMin: null, targetMax: null },
      { exercise: 'Développé incliné', sets: 3, targetMin: 8, targetMax: 12 },
      { exercise: 'Développé épaules assis', sets: 3, targetMin: 8, targetMax: 12 },
      { exercise: 'Élévations latérales', sets: 4, targetMin: 12, targetMax: 20 },
      { exercise: 'Extension triceps au-dessus de la tête', sets: 3, targetMin: 10, targetMax: 15 },
      { exercise: 'Pompes sur poignées', sets: 2, targetMin: null, targetMax: null },
      { exercise: 'Gainage long levier', sets: 3, targetMin: 30, targetMax: 45 },
    ],
  },
  {
    name: 'Séance C',
    subtitle: 'Jambes',
    warmup: [
      '20 squats au poids du corps',
      '10 fentes arrière par jambe',
      '10 flexions de hanche dos plat, mains sur les cuisses',
    ].join('\n'),
    items: [
      { exercise: 'Fente bulgare', sets: 3, targetMin: 8, targetMax: 12 },
      { exercise: 'Soulevé de terre jambes tendues', sets: 4, targetMin: 8, targetMax: 12 },
      { exercise: 'Squat goblet', sets: 3, targetMin: 12, targetMax: 15 },
      { exercise: 'Mollets sur une marche', sets: 4, targetMin: 12, targetMax: 20 },
    ],
  },
];

/** Monday = 0. Index in SEED_WORKOUTS or null (rest). */
export const SEED_SCHEDULE: (number | null)[] = [0, 1, 2, 0, 1, 2, null];
