import type { CatalogEntry } from '../types.ts';

/** Glute movements, hip abduction included. */
export const GLUTES_ENTRIES: CatalogEntry[] = [
  {
    slug: 'barbell-hip-thrust', name: 'Hip thrust', group: 'glutes', muscles: 'Fessiers, ischio-jambiers', equipment: ['barbell', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-hip-thrust', garmin: null,
    notes: 'Haut du dos appuyé contre le bord du banc, barre sur le pli des hanches avec une mousse, pieds à plat largeur de hanches. Pousse dans les talons pour monter les hanches jusqu’à aligner genoux, hanches et épaules, serre les fessiers une seconde, puis redescends. Menton rentré, côtes basses : c’est le bassin qui monte, pas le bas du dos qui se cambre.',
  },
  {
    slug: 'glute-bridge', name: 'Pont fessier', group: 'glutes', muscles: 'Fessiers, ischio-jambiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'glute-bridge', garmin: null,
    notes: 'Allongé sur le dos, genoux pliés, pieds à plat près des fesses, bras le long du corps. Pousse dans les talons pour décoller les hanches jusqu’à aligner genoux, hanches et épaules, serre les fessiers deux secondes, puis redescends. Si tu sens surtout le bas du dos, rentre le bassin avant de monter.',
  },
  {
    slug: 'single-leg-glute-bridge', name: 'Pont fessier sur une jambe', group: 'glutes', muscles: 'Fessiers, ischio-jambiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'single-leg-glute-bridge', garmin: null,
    notes: 'Allongé sur le dos, un pied à plat près des fesses, l’autre jambe tendue en l’air ou genou ramené vers la poitrine. Pousse dans le talon d’appui pour monter les hanches, bassin bien horizontal, puis redescends lentement. Toutes les répétitions d’une jambe, puis l’autre ; trop facile : épaules appuyées sur un banc.',
  },
  {
    slug: 'sumo-deadlift', name: 'Soulevé de terre sumo', group: 'glutes', muscles: 'Fessiers, quadriceps, adducteurs, dos', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'sumo-deadlift', garmin: ['DEADLIFT', null],
    notes: 'Pieds très écartés, pointes ouvertes, tibias contre la barre, mains à l’intérieur des jambes, largeur d’épaules. Pousse les genoux vers l’extérieur, poitrine sortie, puis écarte le sol avec les pieds pour te redresser en gardant la barre collée au corps. Le point qui compte : le dos reste plat du début à la fin, s’il s’arrondit, la charge est trop lourde.',
  },
  {
    slug: 'dumbbell-step-up', name: 'Step-up', group: 'glutes', muscles: 'Fessiers, quadriceps', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'dumbbell-step-up', garmin: null,
    notes: 'Un haltère dans chaque main, pose tout le pied sur le banc. Monte en poussant dans le talon du pied posé, sans t’aider de la jambe restée au sol, puis redescends lentement. Toutes les répétitions d’une jambe, puis l’autre. Prends un banc stable, à hauteur de genou au plus.',
  },
  {
    slug: 'cable-pull-through', name: 'Pull-through à la poulie', group: 'glutes', muscles: 'Fessiers, ischio-jambiers', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'cable-pull-through', garmin: null,
    notes: 'Dos à la poulie basse, corde tenue entre les jambes, fais deux grands pas en avant, pieds un peu plus larges que les hanches. Recule les fesses en laissant la corde passer entre les cuisses, dos plat, puis redresse-toi en poussant les hanches vers l’avant et en serrant les fessiers. Les bras ne tirent pas : ils tiennent juste la corde.',
  },
  {
    slug: 'cable-glute-kickback', name: 'Kickback fessier à la poulie', group: 'glutes', muscles: 'Fessiers', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'cable-glute-kickback', garmin: null,
    notes: 'Face à la poulie basse, sangle à la cheville, mains sur la machine, buste légèrement penché. Pousse la jambe vers l’arrière, genou presque tendu, jusqu’à sentir le fessier se contracter, puis reviens lentement. Le bas du dos ne se cambre pas : le mouvement s’arrête avant. Toutes les répétitions d’une jambe, puis l’autre.',
  },
  {
    slug: 'donkey-kick', name: 'Kickback à quatre pattes', group: 'glutes', muscles: 'Fessiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: true, anim: 'donkey-kick', garmin: null,
    notes: 'À quatre pattes, mains sous les épaules, genoux sous les hanches. Garde le genou plié à 90° et monte le pied vers le plafond jusqu’à ce que la cuisse soit dans l’alignement du dos, serre le fessier, puis redescends. Le dos reste plat et le bassin ne tourne pas. Toutes les répétitions d’une jambe, puis l’autre.',
  },
  {
    slug: 'machine-hip-abduction', name: 'Abducteurs à la machine', group: 'glutes', muscles: 'Moyen fessier', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'machine-hip-abduction', garmin: null,
    notes: 'Assis au fond du siège, appuis contre l’extérieur des genoux. Écarte les jambes le plus loin possible, marque une seconde, puis reviens lentement sans laisser les plaques se toucher. Penche légèrement le buste vers l’avant pour mieux sentir le haut des fessiers.',
  },
  {
    slug: 'band-lateral-walk', name: 'Marche latérale à l’élastique', group: 'glutes', muscles: 'Moyen fessier', equipment: ['bands'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'band-lateral-walk', garmin: null,
    notes: 'Mini-bande autour des jambes, juste au-dessus des genoux ou des chevilles, genoux légèrement fléchis, buste droit. Fais des pas de côté en gardant la bande tendue, sans que les pieds se rejoignent ni que les genoux rentrent. Va dans un sens, puis reviens dans l’autre. Compte une répétition par pas.',
  },
];
