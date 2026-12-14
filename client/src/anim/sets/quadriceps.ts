/** Figures of the quadriceps exercises (server/src/catalog/entries/quadriceps.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, polar, side, sym, type Anim, type Half, type Part, type Pose, type Pt, type SceneEl } from '../core';
import { LEG_PRESS_SIDE, LUNGE_SIDE, SEAT_SIDE, SQUAT_SIDE, STAND_SIDE, WALL_SIT_SIDE } from '../poses';
import { FLOOR, KNEE_PIVOT, LEG_EXTENSION, LEG_PRESS, LEG_PRESS_RAIL, LOW_BENCH, SQUAT_RACK, WALL, smith } from '../scenes';

/** Standing over the feet of SQUAT_SIDE (ankle at x = 96), so that the feet do not move during a squat. */
const squatTop: Half = moveHalf(STAND_SIDE, -2, 0);

/* ---------- hack squat: a sled on a 60° rail, built from lines ---------- */

/** Direction of the hack-squat rail (up and to the right), in `polar` degrees. */
const HACK_DEG = 300;
/** Ankles on the foot plate. */
const HACK_FEET: Pt = [58, 184];
/** The hack-squat body with the hips `down` px down the rail from the top: back flat on the pad, feet on the plate. */
function hackPose(down: number, kn: Pt): Half {
  const top = polar(polar(HACK_FEET, HACK_DEG, 38), HACK_DEG, 40);
  const hip = polar(top, HACK_DEG + 180, down);
  const neck = polar(hip, HACK_DEG, 64);
  const sh = polar(hip, HACK_DEG, 58);
  return { head: polar(neck, HACK_DEG, 14), neck, hip, sh, el: [sh[0] - 15, sh[1] + 23], ha: [sh[0] - 10, sh[1] - 4], kn, ft: HACK_FEET };
}
const HACK_SCENE: SceneEl[] = [
  { t: 'floor' },
  // the rail the sled slides on, behind the back pad
  { t: 'line', x1: 66, y1: 196, x2: 166, y2: 22, w: 5, tone: 'dim' },
  // the foot plate, square to the rail
  { t: 'line', x1: 44, y1: 180, x2: 66, y2: 192, w: 7, tone: 'ember' },
];
const HACK_PARTS: Part[] = [
  // back pad, behind the trunk
  { kind: 'line', a: { j: 'hip', off: [7, 4] }, b: { j: 'neck', off: [7, 4] }, w: 7 },
  // shoulder pad, over the shoulders
  { kind: 'line', a: { j: 'neck', off: [7, 4] }, b: { j: 'neck', off: [-8, -5] }, w: 7 },
];

/* ---------- lunges ---------- */

/** Bottom of a lunge with the front (near) ankle exactly on the floor line. */
const lungeBottom = { ...LUNGE_SIDE, kn: [62, 158] as Pt, ft: [60, 196] as Pt };
const TWO_DUMBBELLS: Anim['props'] = [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }];

/** Lateral lunge, bottom: the hips sit back over the bent leg (on the left), the other leg stays straight. */
const lateralBottom: Pose = {
  head: [80, 80], neck: [80, 94], hip: [80, 150],
  shL: [60, 100], elL: [54, 124], haL: [74, 114], shR: [100, 100], elR: [106, 124], haR: [86, 114],
  knL: [55, 163], ftL: [60, 198], knR: [110, 174], ftR: [140, 198],
};

export const QUADRICEPS_ANIMS: Anim[] = [
  {
    // in the rack, the bar on the upper back, hands beside the shoulders; the hips go back and down to
    // thighs parallel, the trunk leans forward, the bar stays over the feet
    slug: 'barbell-back-squat', label: 'Squat barre', view: 'side', dur: 2.8, scene: SQUAT_RACK,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...squatTop, head: [92, 40], neck: [94, 54], sh: [94, 60], el: [109, 86], ha: [103, 62] }),
      side({ ...SQUAT_SIDE, sh: [90.5, 111], el: [115.5, 127.5], ha: [99.5, 108.5] }),
    ],
  },
  {
    // the bar on the front of the shoulders, elbows high in front; the trunk stays upright and the knees
    // travel forward, the hips go down between the heels
    slug: 'barbell-front-squat', label: 'Squat avant', view: 'side', dur: 2.8, scene: SQUAT_RACK,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...squatTop, head: [95, 40], neck: [97, 54], sh: [97, 60], el: [73, 68], ha: [89, 63] }),
      side({ head: [96, 86.5], neck: [99.5, 100], hip: [116, 162], sh: [99, 106], el: [75, 113], ha: [91, 108], kn: [76, 164], ft: [96, 196] }),
    ],
  },
  {
    // back on the reclined seat; the sled comes down the rail until the knees are at 90°, then is pushed back up
    slug: 'leg-press', label: 'Presse à cuisses', view: 'side', dur: 2.8, split: 0.6, scene: LEG_PRESS,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: { j: 'ftL', off: [-8, 10] }, b: { j: 'ftL', off: [0, -13] }, w: 7 }],
    poses: [
      side({ ...LEG_PRESS_SIDE, kn: [84, 150], ft: LEG_PRESS_RAIL[1] }),
      side({ ...LEG_PRESS_SIDE, ft: LEG_PRESS_RAIL[0] }),
    ],
  },
  {
    // back on the pad of the sled, shoulders under the pads, feet on the plate; the whole trunk slides down
    // the rail and the knees fold, then the legs push it back up
    slug: 'hack-squat', label: 'Hack squat', view: 'side', dur: 2.8, split: 0.6, scene: HACK_SCENE,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: HACK_PARTS,
    poses: [
      side(hackPose(3, [75, 150])),
      side(hackPose(38, [38.5, 151.5])),
    ],
  },
  {
    // seated, back against the rest, hands on the handles; only the shins move, from hanging to horizontal,
    // pushing the roller of the machine arm
    slug: 'leg-extension', label: 'Leg extension', view: 'side', dur: 2.6, scene: LEG_EXTENSION,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [
      { kind: 'line', a: KNEE_PIVOT, b: { along: ['knL', 'ftL', 0.9] }, tone: 'dim', w: 4 },
      { kind: 'disc', at: { along: ['knL', 'ftL', 0.85] }, r: 6, hole: false, front: true },
    ],
    poses: [
      side({ ...SEAT_SIDE, el: [126, 126], ha: [110, 150], ft: [86, 195.5] }),
      side({ ...SEAT_SIDE, el: [126, 126], ha: [110, 150], ft: [43.5, 162] }),
    ],
  },
  {
    // the bar slides straight down and up the rail, feet a little in front of it; the trunk stays more upright
    // than in a free squat
    slug: 'smith-squat', label: 'Squat à la Smith', view: 'side', dur: 2.8, scene: smith(104),
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ head: [97, 42], neck: [99, 56], hip: [101, 120], sh: [99, 62], el: [110, 87], ha: [104, 63], kn: [97, 158], ft: [90, 196] }),
      side({ head: [93, 92.5], neck: [97, 106], hip: [125, 163.5], sh: [98, 112], el: [117, 131], ha: [104, 113], kn: [85.5, 158.5], ft: [90, 196] }),
    ],
  },
  {
    // arms straight in front for balance; the hips go back and down to thighs parallel, heels on the floor
    slug: 'bodyweight-squat', label: 'Squat au poids du corps', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [
      side({ ...squatTop, sh: [96, 58], el: [66, 60], ha: [36, 62] }),
      side(SQUAT_SIDE),
    ],
  },
  {
    // from a half squat, arms behind, to a jump: the body straightens, the arms swing forward and the feet leave the floor
    slug: 'jump-squat', label: 'Squat sauté', view: 'side', dur: 2, scene: FLOOR,
    poses: [
      side({ head: [78, 70], neck: [84, 82.5], hip: [116, 138], sh: [86, 88], el: [107, 109], ha: [129, 127], kn: [84, 160], ft: [96, 196] }),
      side({ head: [96, 12], neck: [98, 26], hip: [102, 90], sh: [98, 32], el: [91, 61], ha: [78, 87], kn: [100, 130], ft: [100, 168] }),
    ],
  },
  {
    // held: back on the wall, thighs horizontal, hands on the chest; only the breathing moves
    slug: 'wall-sit', label: 'Chaise contre le mur', view: 'side', dur: 3.2, scene: WALL,
    poses: [
      side({ ...WALL_SIT_SIDE, el: [136, 128], ha: [124, 106] }),
      side({ ...WALL_SIT_SIDE, head: [140, 82], neck: [142, 96], hip: [144, 159], sh: [142, 102], el: [136, 130], ha: [124, 108] }),
    ],
  },
  {
    // on the near leg in front of the bench, the other leg held out in front, arms forward; the hips go back and
    // down until they brush the bench, then the same leg pushes back up
    slug: 'single-leg-box-squat', label: 'Squat sur une jambe vers un banc', view: 'side', dur: 3.2, split: 0.6, scene: LOW_BENCH,
    poses: [
      side({ head: [122, 40], neck: [124, 54], hip: [128, 118], sh: [124, 60], el: [94, 61], ha: [64, 62], kn: [126, 158], ft: [124, 196], knR: [110, 154], ftR: [92, 186] }),
      side({ head: [117, 80.5], neck: [124, 92.5], hip: [156, 148], sh: [125, 98], el: [95, 98], ha: [65, 98], kn: [118, 160], ft: [124, 196], knR: [118, 155], ftR: [82, 166] }),
    ],
  },
  {
    // from standing, the near leg takes a big step forward and the body travels with it down into the lunge;
    // the rear foot stays where it was, on its toes
    slug: 'dumbbell-walking-lunge', label: 'Fentes marchées haltères', view: 'side', dur: 2.8, scene: FLOOR,
    props: TWO_DUMBBELLS,
    poses: [
      side({ ...moveHalf(STAND_SIDE, 40, 0), ftR: [140, 194] }),
      side(moveHalf(lungeBottom, -6, 0)),
    ],
  },
  {
    // the near foot never moves: the far leg steps back and the hips drop until the rear knee is just above
    // the floor, then the front leg brings everything back
    slug: 'dumbbell-reverse-lunge', label: 'Fentes arrière', view: 'side', dur: 2.8, scene: FLOOR,
    props: TWO_DUMBBELLS,
    poses: [
      side({ ...moveHalf(STAND_SIDE, -38, 0), ft: [60, 196] }),
      side({ ...lungeBottom, head: [93, 75], neck: [96, 88.5], sh: [96, 94.5], el: [98, 124.5], ha: [98, 154.5] }),
    ],
  },
  {
    // feet one big step apart and still, hands on the hips; the hips go straight down until the rear knee
    // brushes the floor, then straight up
    slug: 'split-squat', label: 'Fentes statiques', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [
      side({ head: [96, 48], neck: [97, 62], hip: [98, 126], sh: [97, 68], el: [110, 94], ha: [101, 121], kn: [80, 160], ft: [64, 196], knR: [116, 161], ftR: [140, 188] }),
      side({ head: [98, 76], neck: [99, 90], hip: [100, 154], sh: [99, 96], el: [112, 122], ha: [103, 149], kn: [62, 158], ft: [64, 196], knR: [108, 191], ftR: [140, 188] }),
    ],
  },
  {
    // front view, feet very wide and still, hands together in front of the chest; the hips shift over one leg,
    // which bends, while the other stays straight
    slug: 'lateral-lunge', label: 'Fentes latérales', view: 'front', dur: 2.8, scene: FLOOR,
    poses: [
      sym({ head: [100, 62], neck: [100, 76], hip: [100, 136], sh: [80, 82], el: [74, 106], ha: [94, 96], kn: [82, 164], ft: [60, 198] }),
      lateralBottom,
    ],
  },
];
