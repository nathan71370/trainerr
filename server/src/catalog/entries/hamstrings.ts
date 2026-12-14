import type { CatalogEntry } from '../types.ts';

/** Hamstring movements (the dumbbell straight-leg deadlift is in legacy.ts, the conventional deadlift in back.ts). */
export const HAMSTRINGS_ENTRIES: CatalogEntry[] = [
  {
    slug: 'barbell-romanian-deadlift', name: 'Soulevé de terre roumain', group: 'hamstrings', muscles: 'Ischio-jambiers, fessiers, bas du dos', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-romanian-deadlift', garmin: ['DEADLIFT', null],
    notes: 'Debout, barre tenue devant les cuisses, mains juste à l’extérieur des jambes, genoux légèrement fléchis. Recule les fesses et descends la barre le long des cuisses, dos plat, jusqu’à sentir l’étirement derrière les cuisses, souvent sous les genoux, puis remonte en poussant les hanches vers l’avant. Le point qui compte : la barre reste collée aux jambes et le dos ne s’arrondit jamais.',
  },
  {
    slug: 'single-leg-romanian-deadlift', name: 'Soulevé de terre sur une jambe', group: 'hamstrings', muscles: 'Ischio-jambiers, fessiers', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'single-leg-romanian-deadlift', garmin: ['DEADLIFT', null],
    notes: 'Debout sur une jambe, genou légèrement fléchi, un haltère dans la main opposée. Penche le buste vers l’avant en tendant l’autre jambe derrière toi, dos plat, jusqu’à sentir l’étirement derrière la cuisse d’appui, puis remonte. Les hanches restent face au sol, sans s’ouvrir sur le côté. Toutes les répétitions d’une jambe, puis l’autre.',
  },
  {
    slug: 'lying-leg-curl', name: 'Leg curl allongé', group: 'hamstrings', muscles: 'Ischio-jambiers', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'lying-leg-curl', garmin: null,
    notes: 'Allongé sur le ventre, genoux juste après le bord du banc, rouleau posé au-dessus des talons. Ramène les talons vers les fesses, marque une seconde, puis redescends lentement jusqu’aux jambes presque tendues. Les hanches restent plaquées au banc : si elles se soulèvent, allège.',
  },
  {
    slug: 'seated-leg-curl', name: 'Leg curl assis', group: 'hamstrings', muscles: 'Ischio-jambiers', equipment: ['machine'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'seated-leg-curl', garmin: null,
    notes: 'Assis au fond du siège, genoux alignés avec l’axe de la machine, cuisses bloquées sous l’appui, rouleau sous les mollets. Pousse le rouleau vers le bas et l’arrière en pliant les genoux au maximum, puis remonte lentement. Ne laisse pas la charge remonter d’un coup : la remontée compte autant que la flexion.',
  },
  {
    slug: 'cable-standing-leg-curl', name: 'Leg curl debout à la poulie', group: 'hamstrings', muscles: 'Ischio-jambiers', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'cable-standing-leg-curl', garmin: null,
    notes: 'Face à la poulie basse, sangle à la cheville, mains sur la machine. Cuisse immobile, ramène le talon vers la fesse, puis redescends lentement. Seul le genou plie : si la cuisse part vers l’arrière ou que tu cambres, allège. Toutes les répétitions d’une jambe, puis l’autre.',
  },
  {
    slug: 'dumbbell-leg-curl', name: 'Leg curl haltère', group: 'hamstrings', muscles: 'Ischio-jambiers', equipment: ['dumbbells', 'bench'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-leg-curl', garmin: null,
    notes: 'Allongé sur le ventre sur le banc, genoux juste après le bord, un haltère léger coincé entre les pieds. Ramène les talons vers les fesses, puis redescends lentement en serrant bien les pieds. Commence léger et fais-toi passer l’haltère si besoin : il ne doit jamais glisser.',
  },
  {
    slug: 'slider-leg-curl', name: 'Leg curl glissé au sol', group: 'hamstrings', muscles: 'Ischio-jambiers, fessiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'slider-leg-curl', garmin: null,
    notes: 'Allongé sur le dos sur un sol lisse, talons posés sur une serviette, bras le long du corps. Monte les hanches en pont, puis éloigne les talons jusqu’aux jambes presque tendues et ramène-les vers les fesses sans laisser retomber le bassin. Trop dur : redescends les hanches entre chaque répétition.',
  },
  {
    slug: 'nordic-curl', name: 'Nordic curl', group: 'hamstrings', muscles: 'Ischio-jambiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'nordic-curl', garmin: null,
    notes: 'À genoux sur un tapis, chevilles bloquées sous un meuble lourd ou tenues par un partenaire, corps droit des genoux à la tête. Bascule lentement vers l’avant en freinant avec l’arrière des cuisses, le plus longtemps possible, puis rattrape-toi avec les mains et repousse pour remonter. Très dur : au début, une descente lente vaut une répétition.',
  },
  {
    slug: 'good-morning', name: 'Good morning', group: 'hamstrings', muscles: 'Ischio-jambiers, fessiers, bas du dos', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'good-morning', garmin: null,
    notes: 'Barre sur le haut du dos comme pour un squat, pieds largeur de hanches, genoux légèrement fléchis. Recule les fesses et penche le buste vers l’avant, dos plat, jusqu’à sentir l’étirement derrière les cuisses, puis remonte en poussant les hanches vers l’avant. Le point qui compte : commence avec la barre à vide, et arrête la descente dès que le dos veut s’arrondir.',
  },
];
