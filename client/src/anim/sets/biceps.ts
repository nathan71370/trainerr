/** Figures of the biceps exercises (server/src/catalog/entries/biceps.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, polar, side, sym, type Anim, type Half, type Pt, type SceneEl } from '../core';
import { PREACHER_SIDE, STAND_FRONT, STAND_SIDE } from '../poses';
import { CABLE_L_LOW, CABLE_R_LOW, CABLE_TOWER_L, CABLE_TOWER_R, FLOOR, PREACHER, PRONE_BENCH } from '../scenes';

/**
 * A curl seen from the side: the elbow stays where it is, the forearm (30 px) goes from `down` to `up` degrees
 * (90 = hanging, 180 = horizontal in front, 270 = vertical). Keep the sweep around 110° so the middle of the
 * movement still shows a forearm.
 */
const curl = (el: Pt, down: number, up: number): [Pt, Pt] => [polar(el, down, 30), polar(el, up, 30)];

const [standDown, standUp] = curl(STAND_SIDE.el, 112, 228);

/** Facing the low pulley, one step back. */
const facingPulley = moveHalf(STAND_SIDE, -20, 0);
const [pulleyDown, pulleyUp] = curl(facingPulley.el, 115, 228);

/** Bayesian curl: back to the tower, one step forward, split stance, the working arm drawn back behind the body. */
const bayesian: Half = { head: [103, 41], neck: [106, 55], hip: [112, 118], sh: [106, 61], el: [121, 87], ha: [124, 117], kn: [100, 157], ft: [92, 196] };
const bayesianRest = { shR: [110, 58] as Pt, elR: [111, 88] as Pt, haR: [108, 118] as Pt, knR: [124, 156] as Pt, ftR: [134, 194] as Pt };
const [bayesianDown, bayesianUp] = curl(bayesian.el, 84, 200);

/** Preacher machine: the pivot of the lever sits under the elbow, at the bottom edge of the pad. */
const PREACHER_MACHINE: SceneEl[] = [...PREACHER, { t: 'circle', cx: PREACHER_SIDE.el[0], cy: PREACHER_SIDE.el[1] + 4, r: 5, fill: true }];
const PREACHER_PIVOT: Pt = [PREACHER_SIDE.el[0], PREACHER_SIDE.el[1] + 4];

/** Concentration curl: the end of a flat bench, seen from the side (seat top y = 156). */
const BENCH_END: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 104, y1: 160, x2: 168, y2: 160, w: 8, tone: 'ember' },
  { t: 'line', x1: 136, y1: 164, x2: 136, y2: 196, w: 5, tone: 'dim' },
];
/** Seated on it, trunk leaning forward, the near elbow against the inside of the thigh, the far hand on the far knee. */
const concentration: Half = { head: [68, 97.5], neck: [78.5, 106.5], hip: [124, 152], sh: [80, 112], el: [82.5, 142], ha: [75, 171], kn: [84, 156], ft: [82, 196] };
const concentrationRest = { shR: [84, 109] as Pt, elR: [100, 132] as Pt, haR: [88, 152] as Pt };
const [concentrationDown, concentrationUp] = curl(concentration.el, 120, 236);

/** Lying face down on the incline bench (PRONE_BENCH), the arms hanging straight down from the top of the pad. */
const spider: Half = { head: [55, 81], neck: [68, 91], hip: [118, 130], sh: [71, 95], el: [71, 125], ha: [71, 153], kn: [140, 158], ft: [152, 193] };
const [spiderDown, spiderUp] = curl(spider.el, 108, 222);

export const BICEPS_ANIMS: Anim[] = [
  {
    // standing, side view, elbows pinned to the sides: the bar (its plate seen from the side) goes from the thighs up to the shoulders
    slug: 'barbell-curl', label: 'Curl barre', view: 'side', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...STAND_SIDE, ha: standDown }),
      side({ ...STAND_SIDE, ha: standUp }),
    ],
  },
  {
    // standing, front view: the short EZ bar goes from the thighs up to the shoulders, elbows still against the body
    slug: 'ez-bar-curl', label: 'Curl barre EZ', view: 'front', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'front', len: 48 }],
    poses: [
      sym({ ...STAND_FRONT, el: [73, 103], ha: [78, 130] }),
      sym({ ...STAND_FRONT, el: [73, 103], ha: [82, 78] }),
    ],
  },
  {
    // seated, upper arms on the pad: the forearms and the lever of the machine go up together around the pivot at the elbow
    slug: 'machine-preacher-curl', label: 'Curl pupitre à la machine', view: 'side', dur: 2.6, scene: PREACHER_MACHINE,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: PREACHER_PIVOT, b: { along: ['elL', 'haL', 1.35] }, tone: 'dim', w: 5 }],
    poses: [
      side({ ...PREACHER_SIDE }),
      side({ ...PREACHER_SIDE, ha: [80, 78] }),
    ],
  },
  {
    // facing the low pulley, one step back: the bar comes up to the shoulders, the cable staying taut from the floor
    slug: 'cable-curl', label: 'Curl à la poulie basse', view: 'side', dur: 2.6, scene: CABLE_TOWER_L,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CABLE_L_LOW, to: 'haL' }],
    poses: [
      side({ ...facingPulley, ha: pulleyDown }),
      side({ ...facingPulley, ha: pulleyUp }),
    ],
  },
  {
    // back to the low pulley, split stance: the working arm starts drawn back behind the body and curls up,
    // the elbow staying behind; the other arm hangs still
    slug: 'bayesian-cable-curl', label: 'Curl bayésien à la poulie', view: 'side', dur: 2.8, scene: CABLE_TOWER_R,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CABLE_R_LOW, to: 'haL' }],
    poses: [
      side({ ...bayesian, ...bayesianRest, ha: bayesianDown }),
      side({ ...bayesian, ...bayesianRest, ha: bayesianUp }),
    ],
  },
  {
    // seated on the end of the bench, leaning forward, the elbow against the inside of the thigh: only the forearm moves,
    // the dumbbell coming up towards the face
    slug: 'concentration-curl', label: 'Curl concentré', view: 'side', dur: 2.8, scene: BENCH_END,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }],
    poses: [
      side({ ...concentration, ...concentrationRest, ha: concentrationDown }),
      side({ ...concentration, ...concentrationRest, ha: concentrationUp }),
    ],
  },
  {
    // chest on the incline bench, arms hanging straight down: the dumbbells come up towards the shoulders, the elbows not moving
    slug: 'spider-curl', label: 'Curl araignée', view: 'side', dur: 2.6, scene: PRONE_BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...spider, ha: spiderDown }),
      side({ ...spider, ha: spiderUp }),
    ],
  },
  {
    // standing on the band (it comes out under the toes), side view: the hands come up to the shoulders and the band stretches
    slug: 'band-curl', label: 'Curl à l’élastique', view: 'side', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: { j: 'ftL', off: [-8, 1] }, to: 'haL' }],
    poses: [
      side({ ...STAND_SIDE, ha: standDown }),
      side({ ...STAND_SIDE, ha: standUp }),
    ],
  },
  {
    // front view, both arms together: a quick curl up, then a slow way down (palms turned down)
    slug: 'zottman-curl', label: 'Curl Zottman', view: 'front', dur: 3.2, split: 0.35, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'h' }, { kind: 'dumbbell', at: 'haR', orient: 'h' }],
    poses: [
      sym({ ...STAND_FRONT, el: [74, 104], ha: [68, 130] }),
      sym({ ...STAND_FRONT, el: [74, 104], ha: [66, 79] }),
    ],
  },
];
