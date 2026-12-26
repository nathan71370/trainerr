/** Figures of the cardio exercises (server/src/catalog/entries/cardio.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { polar, side, type Anim, type Part, type Pose, type Pt } from '../core';
import { bend } from '../poses';
import { BIKE, BIKE_CRANK, BIKE_HANDLEBAR, BIKE_PEDAL_R, BIKE_SADDLE } from '../scenes';

/* ---------- exercise bike: seated, hands on the handlebar, the feet on opposite pedals, swapped between the poses ---------- */

/** Seated on BIKE, the near pedal at crank angle `deg` (polar degrees), the far one opposite. */
function pedalling(deg: number): Pose {
  const hip = BIKE_SADDLE;
  const neck = polar(hip, 252, 64);
  const sh = polar(hip, 252, 58);
  const ftL = polar(BIKE_CRANK, deg, BIKE_PEDAL_R);
  const ftR = polar(BIKE_CRANK, deg + 180, BIKE_PEDAL_R);
  // knees forward, over the pedals; the elbows soft, below the shoulder-to-hand line
  const knee = (ft: Pt) => bend(hip, ft, 40, 38, [hip[0] - 60, hip[1]]);
  const el = bend(sh, BIKE_HANDLEBAR, 30, 30, [sh[0], 200]);
  return side({ head: polar(neck, 245, 14), neck, hip, sh, el, ha: BIKE_HANDLEBAR, kn: knee(ftL), ft: ftL, knR: knee(ftR), ftR });
}
/** The crank arms, from the axle to each pedal (the far one behind the body, the near one in front of it). */
const crankArms: Part[] = [
  { kind: 'line', a: BIKE_CRANK, b: 'ftR', w: 5 },
  { kind: 'line', a: BIKE_CRANK, b: 'ftL', w: 5, front: true },
];

export const CARDIO_ANIMS: Anim[] = [
  {
    slug: 'exercise-bike', label: 'Vélo d’appartement', view: 'side', dur: 1.2, scene: BIKE,
    // the near foot near the top of the turn, then near the bottom: the crank arms stand clear of the frame's down tube
    poses: [pedalling(250), pedalling(70)],
    parts: crankArms,
  },
];
