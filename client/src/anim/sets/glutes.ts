/** Figures of the glutes exercises (server/src/catalog/entries/glutes.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { polar, side, sym, type Anim, type Part, type Pose, type Pt, type SceneEl } from '../core';
import { LIE_FLOOR_SIDE, QUADRUPED_SIDE, SEAT_FRONT, STAND_SIDE } from '../poses';
import { CABLE_L_LOW, CABLE_R_LOW, CABLE_TOWER_L, CABLE_TOWER_R, FLOOR, SEAT } from '../scenes';

/** Head, neck and shoulder of a trunk leaving `hip` in direction `deg` (270 = upright, 180 = flat, head to the left). */
function trunk(hip: Pt, deg: number, headDeg = deg) {
  const neck = polar(hip, deg, 64);
  return { hip, neck, head: polar(neck, headDeg, 14), sh: polar(hip, deg, 58) };
}

/** Hip thrust: a low bench at the left, the upper back rests against its right edge. */
const THRUST_BENCH: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 6, y1: 158, x2: 62, y2: 158, w: 8, tone: 'ember' },
  { t: 'line', x1: 16, y1: 162, x2: 16, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 52, y1: 162, x2: 52, y2: 196, w: 4, tone: 'dim' },
];

/** Step-up: a low bench in front of the figure (top y = 170, x 22 → 84). */
const STEP_BENCH: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 22, y1: 174, x2: 84, y2: 174, w: 8, tone: 'ember' },
  { t: 'line', x1: 28, y1: 178, x2: 28, y2: 196, w: 5, tone: 'dim' },
  { t: 'line', x1: 78, y1: 178, x2: 78, y2: 196, w: 5, tone: 'dim' },
];

/** Top of a glute bridge on the floor: shoulders down, knees, hips and shoulders in one line. */
const bridgeTop = { ...LIE_FLOOR_SIDE, hip: [102, 165] as Pt, kn: [141.5, 158] as Pt };

/** Pull-through bottom: hips back towards the tower, the rope between the thighs. */
const pullBottom = trunk([122, 122], 215, 215);

/** Kickback at the cable: facing the tower, trunk leaning a little, hands on the tower. */
const kickBase = { ...trunk([84, 120], 255, 250), el: [45, 82] as Pt, ha: [20, 84] as Pt, knR: [85, 158] as Pt, ftR: [83, 195] as Pt };
const kickKnee = polar([84, 120], 58, 40);

const quadHip = QUADRUPED_SIDE.hip;
const donkeyKnee = polar(quadHip, 10, 40);

/** Abduction machine: the pads against the outside of the knees. */
const kneePads: Part[] = [
  { kind: 'line', a: { j: 'knL', off: [-8, -11] }, b: { j: 'knL', off: [-8, 9] }, w: 6, front: true },
  { kind: 'line', a: { j: 'knR', off: [8, -11] }, b: { j: 'knR', off: [8, 9] }, w: 6, front: true },
];
const abductionSeat = { ...SEAT_FRONT, el: [72, 117] as Pt, ha: [66, 142] as Pt };

/** Band walk: quarter squat seen from the front, hands together in front of the chest; the trunk is centred on `x`. */
function bandWalk(x: number, knL: Pt, ftL: Pt, knR: Pt, ftR: Pt): Pose {
  return {
    head: [x, 72], neck: [x, 86], hip: [x, 142],
    shL: [x - 20, 92], elL: [x - 26, 116], haL: [x - 8, 102],
    shR: [x + 20, 92], elR: [x + 26, 116], haR: [x + 8, 102],
    knL, ftL, knR, ftR,
  };
}

export const GLUTES_ANIMS: Anim[] = [
  {
    // upper back against the bench, bar in the hip crease, feet flat: the hips rise from near the floor to a table top
    slug: 'barbell-hip-thrust', label: 'Hip thrust', view: 'side', dur: 2.8, scene: THRUST_BENCH,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ head: [35, 140], neck: [48.5, 144], hip: [101, 181], sh: [53, 147], el: [79, 158], ha: [103, 168], kn: [137, 163], ft: [156, 196] }, [3, -2]),
      side({ head: [36, 146], neck: [50, 149], hip: [114, 150], sh: [54, 150], el: [84, 146], ha: [116, 138], kn: [152, 158], ft: [156, 196] }, [3, -2]),
    ],
  },
  {
    // on the back, feet flat near the glutes: the hips lift until knees, hips and shoulders line up
    slug: 'glute-bridge', label: 'Pont fessier', view: 'side', dur: 2.8, scene: FLOOR,
    poses: [side(LIE_FLOOR_SIDE, [3, -2]), side(bridgeTop, [3, -2])],
  },
  {
    // same bridge on the near leg only: the far leg stays straight up in the air and rises with the hips
    slug: 'single-leg-glute-bridge', label: 'Pont fessier sur une jambe', view: 'side', dur: 3, scene: FLOOR,
    poses: [
      side({ ...LIE_FLOOR_SIDE, knR: polar(LIE_FLOOR_SIDE.hip, 310, 40), ftR: polar(polar(LIE_FLOOR_SIDE.hip, 310, 40), 310, 38) }, [3, -2]),
      side({ ...bridgeTop, knR: polar(bridgeTop.hip, 318, 40), ftR: polar(polar(bridgeTop.hip, 318, 40), 318, 38) }, [3, -2]),
    ],
  },
  {
    // front view: feet very wide and turned out, they never move; from the bottom (hips low, knees out over the feet, arms straight
    // inside the knees to the bar near the floor) the legs and the trunk straighten until the bar is at the hips
    slug: 'sumo-deadlift', label: 'Soulevé de terre sumo', view: 'front', dur: 3.2, scene: FLOOR,
    props: [
      { kind: 'barbell', at: 'haL', view: 'front' },
      { kind: 'foot', at: 'ftL', toe: [42, 198] },
      { kind: 'foot', at: 'ftR', toe: [158, 198] },
    ],
    poses: [
      sym({ head: [100, 96], neck: [100, 110], hip: [100, 156], sh: [80, 116], el: [84, 150], ha: [88, 183], kn: [58, 160], ft: [56, 196] }),
      sym({ head: [100, 59], neck: [100, 73], hip: [100, 128], sh: [80, 79], el: [83, 109], ha: [86, 137], kn: [78, 164], ft: [56, 196] }),
    ],
  },
  {
    // the near foot flat on the bench, a dumbbell in each hand: that leg alone lifts the body up onto the bench, then lowers it
    slug: 'dumbbell-step-up', label: 'Step-up', view: 'side', dur: 3, scene: STEP_BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ head: [91, 41], neck: [94, 55], hip: [102, 118], sh: [94, 61], el: [95, 91], ha: [96, 121], kn: [66, 134], ft: [62, 168], knR: [104, 158], ftR: [104, 196] }),
      side({ head: [60, 12], neck: [62, 26], hip: [65, 90], sh: [62, 32], el: [64, 62], ha: [64, 92], kn: [63, 130], ft: [62, 168], knR: [72, 128], ftR: [76, 165] }),
    ],
  },
  {
    // back to the low pulley, the rope held between the legs: from the hinge, hips back, the hips drive forward to standing tall
    slug: 'cable-pull-through', label: 'Pull-through à la poulie', view: 'side', dur: 2.8, scene: CABLE_TOWER_R,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CABLE_R_LOW, to: 'haL', front: true }],
    poses: [
      side({ ...pullBottom, el: [91, 114.5], ha: [108, 140], kn: [104, 158], ft: [98, 196] }, [0, 0]),
      side({ ...STAND_SIDE, el: [99, 92], ha: [96, 124] }, [0, 0]),
    ],
  },
  {
    // facing the low pulley, hands on the tower, strap at the ankle: the near leg, almost straight, pushes back and up
    slug: 'cable-glute-kickback', label: 'Kickback fessier à la poulie', view: 'side', dur: 2.6, scene: CABLE_TOWER_L,
    parts: [
      { kind: 'cable', from: CABLE_L_LOW, to: 'ftL' },
      { kind: 'disc', at: { j: 'ftL', off: [0, -3] }, r: 5, hole: false, front: true },
    ],
    poses: [
      side({ ...kickBase, kn: [82, 159], ft: [78, 196] }),
      side({ ...kickBase, kn: kickKnee, ft: polar(kickKnee, 52, 38) }),
    ],
  },
  {
    // on all fours: the near knee stays bent at 90° and the thigh lifts into line with the back, the sole to the ceiling
    slug: 'donkey-kick', label: 'Kickback à quatre pattes', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [
      side({ ...QUADRUPED_SIDE, knR: [117, 190], ftR: [155, 190] }, [3, -2]),
      side({ ...QUADRUPED_SIDE, kn: donkeyKnee, ft: polar(donkeyKnee, 280, 38), knR: [117, 190], ftR: [155, 190] }, [3, -2]),
    ],
  },
  {
    // front view, seated: the knees push the two pads apart, then come back slowly
    slug: 'machine-hip-abduction', label: 'Abducteurs à la machine', view: 'front', dur: 2.6, scene: SEAT,
    parts: kneePads,
    poses: [
      sym({ ...abductionSeat, kn: [75, 165], ft: [76, 198] }),
      sym({ ...abductionSeat, kn: [60, 158], ft: [58, 198] }),
    ],
  },
  {
    // front view, quarter squat, mini-band above the knees: from a narrow stance at the right, the lead foot steps out wide to the
    // left and the body travels with it; the trail foot stays
    slug: 'band-lateral-walk', label: 'Marche latérale à l’élastique', view: 'front', dur: 2.4, scene: FLOOR,
    parts: [{ kind: 'line', a: { j: 'knL', off: [0, -6] }, b: { j: 'knR', off: [0, -6] }, w: 5, front: true }],
    poses: [
      bandWalk(124, [108, 170], [114, 198], [140, 170], [134, 198]),
      bandWalk(98, [72, 170], [60, 198], [124, 170], [134, 198]),
    ],
  },
];
