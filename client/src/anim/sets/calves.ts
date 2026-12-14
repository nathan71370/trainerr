/** Figures of the calves exercises (server/src/catalog/entries/calves.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, shift, side, type Anim, type Half, type Pose, type Pt, type SceneEl } from '../core';
import { STAND_SIDE } from '../poses';
import { LEG_PRESS, STEP } from '../scenes';

/**
 * Calf figures draw a foot (the `ft` point is the heel, see the 'foot' prop), so both legs are superposed
 * (one foot is enough) while the far arm keeps its usual offset.
 */
function oneFoot(h: Half): Pose {
  return side({ ...h, shR: shift(h.sh, 4, -3), elR: shift(h.el, 4, -3), haR: shift(h.ha, 4, -3) }, [0, 0]);
}

/* ---------- standing calf machine: shoulder pads on a lever, a step under the toes ---------- */

/** Heels low on STEP (toe tip at (88, 182)), hands on the handles in front of the shoulders. */
const onStep: Half = { head: [96, 32], neck: [98, 46], hip: [102, 110], sh: [98, 52], el: [91, 76], ha: [87, 50], kn: [102, 150], ft: [106, 188] };
const STANDING_MACHINE: SceneEl[] = [
  ...STEP,
  // the column of the machine, behind the figure
  { t: 'line', x1: 162, y1: 24, x2: 162, y2: 198, w: 6, tone: 'dim' },
];
const STANDING_PIVOT: Pt = [162, 56];

/* ---------- seated calf machine: a seat, a step, a lever with a thigh pad and a plate ---------- */

const SEATED_PIVOT: Pt = [28, 126];
const SEATED_MACHINE: SceneEl[] = [
  { t: 'floor' },
  // seat (no backrest) and its leg
  { t: 'line', x1: 104, y1: 160, x2: 146, y2: 160, w: 8, tone: 'ember' },
  { t: 'line', x1: 126, y1: 164, x2: 126, y2: 196, w: 5, tone: 'dim' },
  // the step under the front of the feet
  { t: 'line', x1: 46, y1: 190, x2: 74, y2: 190, w: 8, tone: 'ember' },
  // the post that carries the lever, in front
  { t: 'line', x1: 28, y1: 126, x2: 28, y2: 198, w: 6, tone: 'dim' },
];
/** Seated upright, hip at (120, 154); `kn` and the heel `ft` are given per pose, the hands follow the knees. */
const seated = (kn: Pt, ft: Pt, el: Pt): Half => ({ head: [116, 76], neck: [118, 90], hip: [120, 154], sh: [118, 96], el, ha: shift(kn, 12, -12), kn, ft });
/** Where the plate sits on the lever: a third of the way from the pivot to the pad. */
const onLever = (kn: Pt): Pt => [SEATED_PIVOT[0] + (kn[0] + 10 - SEATED_PIVOT[0]) * 0.36, SEATED_PIVOT[1] + (kn[1] - 9 - SEATED_PIVOT[1]) * 0.36];

/* ---------- calf raise on the leg press ---------- */

/** Legs straight on LEG_PRESS, knees still: the `ft` point is the front of the foot on the sled plate. */
const pressLegs: Half = { head: [183.5, 119.5], neck: [172.5, 127.5], hip: [120, 164], sh: [170, 130], el: [155, 156], ha: [130, 166], kn: [86, 151], ft: [53, 138] };
/** The same point once the toes have pushed the plate a few px up the rail. */
const pressPushed: Pt = [46.5, 135.5];

/* ---------- seated on the end of a bench ---------- */

const BENCH_END: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 104, y1: 160, x2: 190, y2: 160, w: 8, tone: 'ember' },
  { t: 'line', x1: 116, y1: 164, x2: 116, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 180, y1: 164, x2: 180, y2: 196, w: 4, tone: 'dim' },
];

export const CALVES_ANIMS: Anim[] = [
  {
    // shoulders under the pads of the machine, toes on the step: the heels drop below the step, then the
    // whole body rises on the toes, lifting the pads and the lever
    slug: 'machine-standing-calf-raise', label: 'Mollets debout à la machine', view: 'side', dur: 2.6, scene: STANDING_MACHINE,
    props: [{ kind: 'foot', at: 'ftL', toe: [88, 182] }, { kind: 'handle', at: 'haL', view: 'side' }],
    parts: [
      { kind: 'line', a: STANDING_PIVOT, b: { j: 'shL', off: [10, -7] }, tone: 'dim', w: 5 },
      { kind: 'line', a: { j: 'shL', off: [-11, -7] }, b: { j: 'shL', off: [13, -7] }, w: 7 },
    ],
    poses: [
      oneFoot(onStep),
      oneFoot({ ...moveHalf(onStep, 0, -18), ft: [103, 170] }),
    ],
  },
  {
    // seated, the pad of the lever on the knees, toes on the step: the heels drop, then push up, and the
    // knees lift the pad and the plate; the trunk does not move
    slug: 'machine-seated-calf-raise', label: 'Mollets assis à la machine', view: 'side', dur: 2.6, scene: SEATED_MACHINE,
    props: [{ kind: 'foot', at: 'ftL', toe: [64, 185] }],
    parts: [
      { kind: 'line', a: SEATED_PIVOT, b: { j: 'knL', off: [10, -9] }, tone: 'dim', w: 5 },
      { kind: 'disc', at: { per: [onLever([80, 152]), onLever([79, 139.5])] }, r: 11 },
      { kind: 'line', a: { j: 'knL', off: [0, -9] }, b: { j: 'knL', off: [22, -9] }, w: 7, front: true },
    ],
    poses: [
      oneFoot(seated([80, 152], [82, 190], [113, 124])),
      oneFoot(seated([79, 139.5], [80.5, 177], [113, 121])),
    ],
  },
  {
    // on the leg press, legs straight and knees still, only the front of the feet low on the plate: the toes
    // push the sled a few px up the rail and let it come back (the leg lengthens a little at the ankle end)
    slug: 'leg-press-calf-raise', label: 'Mollets à la presse', view: 'side', dur: 2.4, scene: LEG_PRESS,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: { j: 'ftL', off: [-6, 6] }, b: { j: 'ftL', off: [4, -22] }, w: 7 }],
    poses: [
      side(pressLegs),
      side({ ...pressLegs, ft: pressPushed }),
    ],
  },
  {
    // standing, a dumbbell in each hand: the heels leave the floor and the whole body rises on the toes
    slug: 'dumbbell-standing-calf-raise', label: 'Mollets debout haltères', view: 'side', dur: 2.4, scene: [{ t: 'floor' }],
    props: [{ kind: 'foot', at: 'ftL', toe: [80, 196] }, { kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      oneFoot(STAND_SIDE),
      oneFoot({ ...moveHalf(STAND_SIDE, 0, -14), ft: [96, 182] }),
    ],
  },
  {
    // seated on the end of a bench, a dumbbell standing on each thigh near the knee, held by the hands:
    // the heels rise as high as they can and lift the knees and the dumbbells
    slug: 'dumbbell-seated-calf-raise', label: 'Mollets assis haltères', view: 'side', dur: 2.4, scene: BENCH_END,
    props: [{ kind: 'foot', at: 'ftL', toe: [62, 196] }],
    parts: [{ kind: 'dumbbell', at: { j: 'knL', off: [12, -10] }, orient: 'v', front: true }],
    poses: [
      oneFoot(seated([80, 158], [81, 196], [113, 125])),
      oneFoot(seated([78.5, 144], [79.5, 182], [113, 122])),
    ],
  },
];
