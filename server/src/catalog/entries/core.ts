import type { CatalogEntry } from '../types.ts';

/** Core movements (the hanging leg raise, the plank, the long-lever plank and the ab wheel are in legacy.ts). */
export const CORE_ENTRIES: CatalogEntry[] = [
  {
    slug: 'crunch', name: 'Crunch', group: 'core', muscles: 'Abdominaux (grand droit)', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'crunch', garmin: ['CORE', null],
    notes: 'Allongé sur le dos, genoux pliés, pieds à plat, mains sur la poitrine ou du bout des doigts derrière les oreilles. Enroule le haut du dos pour décoller les omoplates du sol, souffle en montant, puis redescends lentement. Ne tire pas sur la nuque : le menton garde l’écart d’un poing avec la poitrine.',
  },
  {
    slug: 'reverse-crunch', name: 'Crunch inversé', group: 'core', muscles: 'Abdominaux (bas)', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'reverse-crunch', garmin: ['CORE', null],
    notes: 'Allongé sur le dos, bras le long du corps, cuisses à la verticale, genoux pliés à 90°. Enroule le bassin pour amener les genoux vers la poitrine et décoller le bas des fesses du sol, puis redescends lentement. Le mouvement est petit : c’est le bassin qui s’enroule, sans élan des jambes.',
  },
  {
    slug: 'cable-crunch', name: 'Crunch à la poulie', group: 'core', muscles: 'Abdominaux (grand droit)', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: false, anim: 'cable-crunch', garmin: ['CORE', null],
    notes: 'À genoux face à la poulie haute, corde tenue de chaque côté de la tête. Enroule le buste vers le bas en amenant les coudes vers les cuisses, les hanches restent fixes, puis remonte lentement. Ce sont les abdos qui enroulent le dos : si tu t’assois sur les talons ou tires avec les bras, allège.',
  },
  {
    slug: 'lying-leg-raise', name: 'Relevés de jambes au sol', group: 'core', muscles: 'Abdominaux, fléchisseurs de hanche', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'lying-leg-raise', garmin: ['LEG_RAISE', null],
    notes: 'Allongé sur le dos, mains sous les fesses ou le long du corps, jambes tendues. Monte les jambes jusqu’à la verticale, puis redescends lentement en t’arrêtant juste avant que le bas du dos se décolle du sol. Trop dur : genoux légèrement pliés.',
  },
  {
    slug: 'captains-chair-knee-raise', name: 'Relevés de genoux à la chaise du capitaine', group: 'core', muscles: 'Abdominaux, fléchisseurs de hanche', equipment: ['dip-station'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'captains-chair-knee-raise', garmin: ['LEG_RAISE', null],
    notes: 'Avant-bras sur les appuis, mains sur les poignées, dos contre le dossier, jambes pendantes. Remonte les genoux vers la poitrine en enroulant le bassin, puis redescends lentement sans balancer. Monter seulement les cuisses fait surtout travailler les hanches : c’est l’enroulement du bassin qui fait travailler les abdos.',
  },
  {
    slug: 'side-plank', name: 'Gainage latéral', group: 'core', muscles: 'Obliques, tronc', equipment: ['bodyweight'],
    mode: 'time', weighted: false, unilateral: true, anim: 'side-plank', garmin: ['PLANK', null],
    notes: 'Sur le côté, en appui sur un avant-bras, coude sous l’épaule, pieds empilés. Décolle les hanches pour aligner chevilles, hanches et épaules, et tiens sans laisser le bassin tomber ni partir vers l’arrière. Un côté, puis l’autre. Trop dur : genoux pliés et posés au sol.',
  },
  {
    slug: 'plank-shoulder-tap', name: 'Gainage avec touchers d’épaule', group: 'core', muscles: 'Tronc, obliques, épaules', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'plank-shoulder-tap', garmin: ['PLANK', null],
    notes: 'Position de pompe, bras tendus, pieds un peu écartés, corps aligné. Touche l’épaule opposée avec une main, repose-la, puis l’autre main, sans que les hanches tournent ni se balancent. Va lentement : le but est de rester immobile. Écarte davantage les pieds si c’est trop dur.',
  },
  {
    slug: 'mountain-climber', name: 'Mountain climbers', group: 'core', muscles: 'Tronc, fléchisseurs de hanche, épaules', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'mountain-climber', garmin: ['PLANK', null],
    notes: 'Position de pompe, bras tendus, mains sous les épaules. Ramène un genou vers la poitrine, puis change de jambe en sautillant, à un rythme régulier. Les hanches restent à la hauteur des épaules, ni en l’air ni affaissées. Compte une répétition par genou.',
  },
  {
    slug: 'dead-bug', name: 'Dead bug', group: 'core', muscles: 'Abdominaux, tronc', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'dead-bug', garmin: ['CORE', null],
    notes: 'Allongé sur le dos, bras tendus vers le plafond, hanches et genoux pliés à 90°. Plaque le bas du dos au sol, puis descends lentement un bras et la jambe opposée jusqu’à les approcher du sol, reviens, et change de côté. Si le bas du dos se décolle, descends moins loin.',
  },
  {
    slug: 'bird-dog', name: 'Bird dog', group: 'core', muscles: 'Lombaires, tronc, fessiers', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'bird-dog', garmin: ['CORE', null],
    notes: 'À quatre pattes, mains sous les épaules, genoux sous les hanches, dos plat. Tends un bras devant et la jambe opposée derrière jusqu’à l’horizontale, tiens deux secondes, reviens, puis change de côté. Le bassin ne tourne pas : imagine un verre d’eau posé sur le bas du dos.',
  },
  {
    slug: 'hollow-hold', name: 'Hollow hold', group: 'core', muscles: 'Abdominaux, tronc', equipment: ['bodyweight'],
    mode: 'time', weighted: false, unilateral: false, anim: 'hollow-hold', garmin: ['CORE', null],
    notes: 'Allongé sur le dos, plaque le bas du dos au sol, puis décolle les épaules et les jambes tendues, bras tendus derrière la tête, le corps en forme de banane. Tiens en gardant le bas du dos collé au sol. S’il se décolle, plie les genoux ou ramène les bras le long du corps.',
  },
  {
    slug: 'russian-twist', name: 'Russian twist', group: 'core', muscles: 'Obliques, abdominaux', equipment: ['bodyweight'],
    mode: 'reps', weighted: false, unilateral: false, anim: 'russian-twist', garmin: ['CORE', null],
    notes: 'Assis, genoux pliés, talons au sol, buste incliné en arrière, dos droit, mains jointes devant la poitrine. Tourne les épaules d’un côté puis de l’autre en amenant les mains près de la hanche, le bassin reste fixe. Compte une répétition par côté. Pour durcir, décolle les pieds ou tiens un haltère.',
  },
  {
    slug: 'pallof-press', name: 'Pallof press', group: 'core', muscles: 'Obliques, tronc', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'pallof-press', garmin: ['CORE', null],
    notes: 'De profil à la poulie réglée à hauteur de poitrine, poignée tenue à deux mains contre le sternum, pieds largeur de hanches, un pas de côté pour tendre le câble. Pousse les mains droit devant toi, tiens deux secondes, puis ramène-les, sans laisser le buste tourner vers la poulie. Toutes les répétitions d’un côté, puis l’autre.',
  },
  {
    slug: 'cable-woodchop', name: 'Bûcheron à la poulie', group: 'core', muscles: 'Obliques, tronc', equipment: ['cable'],
    mode: 'reps', weighted: true, unilateral: true, anim: 'cable-woodchop', garmin: ['CORE', null],
    notes: 'De profil à la poulie haute, poignée tenue à deux mains bras tendus, pieds plus larges que les épaules. Tire la poignée en diagonale vers la hanche opposée en tournant le buste et en pivotant sur le pied arrière, puis reviens lentement. Les bras restent tendus : c’est le tronc qui tourne. Toutes les répétitions d’un côté, puis l’autre.',
  },
];
