import type { CatalogEntry } from '../types.ts';

/** Movements with no single main muscle group (the farmer's walk is in forearms.ts). */
export const FULL_BODY_ENTRIES: CatalogEntry[] = [
  {
    slug: 'burpee', name: 'Burpees', group: 'full-body', muscles: 'Corps entier, cardio', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'burpee', garmin: null,
    notes: 'Debout, accroupis-toi et pose les mains au sol, lance les pieds en arrière en position de pompe, fais une pompe, ramène les pieds sous toi puis saute en levant les bras. Garde le corps gainé en planche : les hanches ne s’affaissent pas. Plus facile : recule et ramène les pieds un par un, sans pompe ni saut.',
  },
  {
    slug: 'kettlebell-swing', name: 'Kettlebell swing', group: 'full-body', muscles: 'Fessiers, ischio-jambiers, dos, tronc', equipment: ['kettlebell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'kettlebell-swing', garmin: null,
    notes: 'Pieds un peu plus larges que les épaules, kettlebell tenue à deux mains, bras tendus. Recule les fesses pour faire passer la kettlebell entre les cuisses, dos plat, puis donne un coup de hanches sec vers l’avant pour la projeter jusqu’à hauteur de poitrine. Ce sont les hanches qui la lancent, pas les bras ni un squat : les genoux plient peu.',
  },
  {
    slug: 'dumbbell-thruster', name: 'Thruster haltères', group: 'full-body', muscles: 'Quadriceps, fessiers, épaules, triceps', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-thruster', garmin: null,
    notes: 'Haltères tenus au niveau des épaules, pieds largeur d’épaules. Descends en squat, puis remonte en poussant fort dans les jambes et profite de l’élan pour développer les haltères au-dessus de la tête, bras tendus. Redescends les haltères aux épaules avant le squat suivant. Ne cambre pas en haut : serre les abdos et les fessiers.',
  },
  {
    slug: 'dumbbell-clean-and-press', name: 'Épaulé-développé haltères', group: 'full-body', muscles: 'Jambes, fessiers, dos, épaules', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'dumbbell-clean-and-press', garmin: null,
    notes: 'Haltères devant les cuisses, recule les fesses en dos plat, puis redresse-toi d’un coup de hanches et ramène les haltères sur les épaules en passant les coudes vers l’avant. Pousse-les au-dessus de la tête, redescends-les aux épaules puis devant les cuisses. Commence léger : c’est l’élan des hanches qui monte les haltères, pas les bras.',
  },
  {
    slug: 'dumbbell-snatch', name: 'Arraché haltère', group: 'full-body', muscles: 'Fessiers, ischio-jambiers, dos, épaules', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'dumbbell-snatch', garmin: null,
    notes: 'Un haltère au sol entre les pieds, pris d’une main, dos plat. Redresse-toi d’un coup de hanches en tirant l’haltère près du corps, puis passe le coude dessous pour finir bras tendu au-dessus de la tête, en un seul mouvement. Commence léger et garde l’haltère près de toi : un bras qui le lance loin devant tire sur l’épaule. Toutes les répétitions d’un bras, puis l’autre.',
  },
  {
    slug: 'barbell-hang-power-clean', name: 'Épaulé barre en suspension', group: 'full-body', muscles: 'Fessiers, ischio-jambiers, trapèzes, dos', equipment: ['barbell'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'barbell-hang-power-clean', garmin: null,
    notes: 'Debout, barre devant les cuisses, mains juste à l’extérieur des jambes. Descends la barre jusqu’au-dessus des genoux en reculant les fesses, dos plat, puis redresse-toi d’un coup de hanches, haussement d’épaules, et passe vite les coudes sous la barre pour la recevoir sur l’avant des épaules. Le point qui compte : apprends-le avec la barre à vide, la technique avant la charge.',
  },
  {
    slug: 'turkish-get-up', name: 'Turkish get-up', group: 'full-body', muscles: 'Épaules, tronc, fessiers', equipment: ['kettlebell'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'turkish-get-up', garmin: null,
    notes: 'Allongé sur le dos, kettlebell tenue bras tendu vers le plafond, genou du même côté plié. Relève-toi étape par étape (coude, main, hanches en pont, jambe glissée dessous, genou, debout) en gardant le bras vertical et les yeux sur la kettlebell, puis refais le chemin à l’envers. Apprends-le sans charge, une chaussure posée sur le poing. Toutes les répétitions d’un côté, puis l’autre.',
  },
  {
    slug: 'renegade-row', name: 'Rowing renegade', group: 'full-body', muscles: 'Dos, tronc, épaules', equipment: ['dumbbells'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'renegade-row', garmin: null,
    notes: 'En position de pompe, mains sur deux haltères, pieds bien écartés, corps gainé. Tire un haltère vers la hanche en gardant le bassin face au sol, repose-le, puis l’autre. Si les hanches tournent, écarte davantage les pieds ou prends plus léger. Compte les répétitions par bras.',
  },
  {
    slug: 'bear-crawl', name: 'Marche de l’ours', group: 'full-body', muscles: 'Tronc, épaules, quadriceps', equipment: ['bodyweight'],
    mode: 'time', weighted: false, unilateral: false, anim: 'bear-crawl', garmin: null,
    notes: 'À quatre pattes, mains sous les épaules, genoux décollés du sol de quelques centimètres, dos plat. Avance en bougeant en même temps une main et le pied opposé, à petits pas, en gardant les genoux bas et le dos immobile. Va en avant puis en arrière si la place manque.',
  },
];
