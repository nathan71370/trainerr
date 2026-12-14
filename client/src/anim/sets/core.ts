/** Figures of the core exercises (server/src/catalog/entries/core.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, polar, shift, side, type Anim, type Half, type Pose, type Pt, type SceneEl } from '../core';
import { CAPTAINS_CHAIR_SIDE, LIE_FLOOR_SIDE, PLANK_SIDE, QUADRUPED_SIDE, STAND_SIDE } from '../poses';
import { CABLE_L_HIGH, CABLE_TOWER_L, CAPTAINS_CHAIR, FLOOR } from '../scenes';

type Dirs = { trunk: number; head?: number; upper: number; fore: number; thigh: number; shin: number };
type Lens = { upper?: number; fore?: number; thigh?: number; shin?: number };
/**
 * A side-view half figure built from the hip. Directions in degrees (0 = right, 90 = down, 180 = left, 270 = up):
 * trunk = hip → neck, head = neck → head, upper = shoulder → elbow, fore = elbow → hand, thigh = hip → knee, shin = knee → foot.
 */
function fig(hip: Pt, d: Dirs, l: Lens = {}): Half {
  const neck = polar(hip, d.trunk, 64);
  const sh = polar(hip, d.trunk, 58);
  const el = polar(sh, d.upper, l.upper ?? 30);
  const kn = polar(hip, d.thigh, l.thigh ?? 40);
  return { head: polar(neck, d.head ?? d.trunk, 14), neck, hip, sh, el, ha: polar(el, d.fore, l.fore ?? 30), kn, ft: polar(kn, d.shin, l.shin ?? 38) };
}

/** Offset of the far limbs for bodies lying or in plank. */
const FLAT: Pt = [3, -2];
const far = (p: Pt): Pt => shift(p, FLAT[0], FLAT[1]);

/** Supine, feet flat: the trunk lifted by `lift` degrees around the hips, fingertips behind the ears, elbows forward. */
const crunchAt = (lift: number): Half => ({
  ...fig([108, 192], { trunk: 181 + lift, head: 184 + lift * 0.6, upper: 266 + lift, fore: 135 + lift, thigh: 0, shin: 0 }, { upper: 28, fore: 22 }),
  kn: LIE_FLOOR_SIDE.kn, ft: LIE_FLOOR_SIDE.ft,
});

/** Kneeling in front of the high pulley (on the left), knees and shins fixed. */
const KNEEL_HIP: Pt = [112, 152];
const kneelLegs = { kn: [112, 192] as Pt, ft: [150, 192] as Pt };

/** Supine for the leg raise, a little to the left so that the straight legs fit. */
const LEG_RAISE_BASE = moveHalf(LIE_FLOOR_SIDE, -6, 0);
/** Supine for the dead bug, a little to the right so that the arm fits behind the head. */
const DEAD_BUG_BASE = moveHalf(LIE_FLOOR_SIDE, 6, 0);
/** On all fours, a little to the right so that the arm fits in front. */
const BIRD_DOG_BASE = moveHalf(QUADRUPED_SIDE, 8, 0);

/** Side plank seen from the front: the body is a diagonal from the stacked feet (right) to the supporting forearm (left), the free arm to the ceiling. */
const sidePlank = (lift: number): Pose => ({
  head: [36, 150 - lift * 0.4], neck: [49.5, 154.5 - lift * 0.4], hip: [106.5, 173 - lift],
  shL: [43, 174.5 - lift * 0.3], elL: [43, 196], haL: [23, 196],
  shR: [56, 134.5 - lift * 0.5], elR: [58, 107 - lift * 0.5], haR: [60, 80 - lift * 0.5],
  knL: [140.5, 185 - lift * 0.5], ftL: [172, 197], knR: [140, 180 - lift * 0.5], ftR: [170, 190],
});

/** V-sit of the Russian twist: heels on the floor, trunk leaning back. */
const TWIST_HIP: Pt = [116, 188];

/** Pulley of the Pallof press: the tower is behind the figure, seen end-on, at chest height. */
const PALLOF_PULLEY: Pt = [78, 86];
const PALLOF_TOWER: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 78, y1: 6, x2: 78, y2: 198, w: 8, tone: 'dim' },
  { t: 'circle', cx: PALLOF_PULLEY[0], cy: PALLOF_PULLEY[1], r: 6, w: 4, tone: 'dim' },
];

/** Front view: one cable column on the left with its high pulley (woodchop). */
const CHOP_PULLEY: Pt = [18, 18];
const CHOP_TOWER: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 6, y1: 6, x2: 6, y2: 198, w: 8, tone: 'dim' },
  { t: 'circle', cx: CHOP_PULLEY[0], cy: CHOP_PULLEY[1], r: 6, w: 4, tone: 'dim' },
];
/** Woodchop: wide stance, the shoulders turned towards the pulley (top) or away from it (bottom). */
const chopBody = { head: [100, 56] as Pt, neck: [100, 70] as Pt, hip: [100, 130] as Pt, knL: [84, 164] as Pt, ftL: [74, 198] as Pt, knR: [116, 164] as Pt, ftR: [126, 198] as Pt };

export const CORE_ANIMS: Anim[] = [
  {
    // supine, feet flat, fingertips behind the ears: the upper back curls off the floor, the hips and the legs do not move
    slug: 'crunch', label: 'Crunch', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [side(crunchAt(0), FLAT), side(crunchAt(27), FLAT)],
  },
  {
    // supine, arms along the body, thighs vertical: the pelvis rolls up and the knees come over the chest
    slug: 'reverse-crunch', label: 'Crunch inversé', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [
      side({ ...LIE_FLOOR_SIDE, kn: [108, 152], ft: [146, 152] }, FLAT),
      side({ ...LIE_FLOOR_SIDE, hip: [103, 183], kn: [80, 150.5], ft: [117.5, 144] }, FLAT),
    ],
  },
  {
    // kneeling in front of the high pulley, the rope held beside the head: the trunk curls down, elbows to the thighs, the hips stay put
    slug: 'cable-crunch', label: 'Crunch à la poulie', view: 'side', dur: 2.8, scene: CABLE_TOWER_L,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CABLE_L_HIGH, to: 'haL' }],
    poses: [
      side({ ...fig(KNEEL_HIP, { trunk: 258, upper: 150, fore: 292, thigh: 0, shin: 0 }, { upper: 28, fore: 26 }), ...kneelLegs }),
      side({ ...fig(KNEEL_HIP, { trunk: 218, head: 196, upper: 100, fore: 256, thigh: 0, shin: 0 }, { upper: 28, fore: 26 }), ...kneelLegs }),
    ],
  },
  {
    // supine, arms along the body: the straight legs go from just above the floor to the vertical
    slug: 'lying-leg-raise', label: 'Relevés de jambes au sol', view: 'side', dur: 3, scene: FLOOR,
    poses: [
      side({ ...LEG_RAISE_BASE, kn: polar(LEG_RAISE_BASE.hip, 355, 40), ft: polar(polar(LEG_RAISE_BASE.hip, 355, 40), 355, 38) }, FLAT),
      side({ ...LEG_RAISE_BASE, kn: polar(LEG_RAISE_BASE.hip, 280, 40), ft: polar(polar(LEG_RAISE_BASE.hip, 280, 40), 278, 38) }, FLAT),
    ],
  },
  {
    // forearms on the rests, back on the pad: the hanging legs fold and the knees come up to the chest
    slug: 'captains-chair-knee-raise', label: 'Relevés de genoux à la chaise du capitaine', view: 'side', dur: 2.6, scene: CAPTAINS_CHAIR,
    poses: [
      side({ ...CAPTAINS_CHAIR_SIDE, kn: [112, 160], ft: [114, 196] }),
      side({ ...CAPTAINS_CHAIR_SIDE, hip: [118, 121], kn: [80, 111], ft: [90, 147.5] }),
    ],
  },
  {
    // seen from the front, on one forearm, feet stacked, the free arm straight up: a straight diagonal that breathes at the hips
    slug: 'side-plank', label: 'Gainage latéral', view: 'front', dur: 3.2, scene: FLOOR,
    poses: [sidePlank(0), sidePlank(4)],
  },
  {
    // push-up position: the near hand leaves the floor and touches the opposite shoulder, the far arm keeps holding
    slug: 'plank-shoulder-tap', label: 'Gainage avec touchers d’épaule', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [
      side(PLANK_SIDE, FLAT),
      side({ ...PLANK_SIDE, el: [75, 155.5], ha: [55, 139], elR: far(PLANK_SIDE.el), haR: far(PLANK_SIDE.ha) }, FLAT),
    ],
  },
  {
    // push-up position: one knee under the chest, the other leg straight, and they swap
    slug: 'mountain-climber', label: 'Mountain climbers', view: 'side', dur: 1.4, scene: FLOOR,
    poses: [
      side({ ...PLANK_SIDE, kn: [68, 175.5], ft: [101.5, 192], knR: far(PLANK_SIDE.kn), ftR: far(PLANK_SIDE.ft) }, FLAT),
      side({ ...PLANK_SIDE, knR: [71, 173.5], ftR: [104.5, 190] }, FLAT),
    ],
  },
  {
    // supine, arms to the ceiling, knees over the hips: the near arm goes back behind the head while the far leg stretches out low
    slug: 'dead-bug', label: 'Dead bug', view: 'side', dur: 3.2, scene: FLOOR,
    poses: [
      side({ ...DEAD_BUG_BASE, el: [54, 160], ha: [54, 130], kn: [114, 152], ft: [152, 152] }, FLAT),
      side({
        ...DEAD_BUG_BASE, el: [30.5, 171.5], ha: [8, 151.5], kn: [114, 152], ft: [152, 152],
        elR: [57, 158], haR: [57, 128], knR: [150, 175], ftR: [187.5, 168.5],
      }, FLAT),
    ],
  },
  {
    // on all fours: the near arm reaches forward and the far leg stretches back, both up to the horizontal
    slug: 'bird-dog', label: 'Bird dog', view: 'side', dur: 3.2, scene: FLOOR,
    poses: [
      side(BIRD_DOG_BASE, FLAT),
      side({
        ...BIRD_DOG_BASE, head: [49, 122.5],
        el: [33, 138], ha: [4, 138],
        elR: far(BIRD_DOG_BASE.el), haR: far(BIRD_DOG_BASE.ha), knR: [160, 153.5], ftR: [195, 152],
      }, FLAT),
    ],
  },
  {
    // supine, lower back on the floor, shoulders and straight legs off it, arms behind the head: a banana that barely rocks
    slug: 'hollow-hold', label: 'Hollow hold', view: 'side', dur: 3.2, scene: FLOOR,
    poses: [
      side(fig([116, 190], { trunk: 197, head: 205, upper: 213, fore: 220, thigh: 345, shin: 342 }), FLAT),
      side(fig([116, 190], { trunk: 200, head: 208, upper: 216, fore: 223, thigh: 342, shin: 339 }), FLAT),
    ],
  },
  {
    // sitting, trunk leaning back, heels on the floor: the joined hands go from the floor beside the near hip across to the far side
    slug: 'russian-twist', label: 'Russian twist', view: 'side', dur: 2.4, scene: FLOOR,
    poses: [
      side({ ...fig(TWIST_HIP, { trunk: 305, head: 290, upper: 70, fore: 150, thigh: 215, shin: 125 }, { upper: 28, fore: 28 }) }, [0, 0]),
      side({ ...fig(TWIST_HIP, { trunk: 305, head: 290, upper: 155, fore: 150, thigh: 215, shin: 125 }, { upper: 28, fore: 26 }) }, [0, 0]),
    ],
  },
  {
    // side-on to the pulley (seen end-on behind the figure): the hands press straight out from the sternum and come back, the trunk does not turn
    slug: 'pallof-press', label: 'Pallof press', view: 'side', dur: 3, scene: PALLOF_TOWER,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: PALLOF_PULLEY, to: 'haL' }],
    poses: [
      side({ ...STAND_SIDE, el: [110, 84], ha: [86, 78] }, [0, 0]),
      side({ ...STAND_SIDE, el: [68.5, 66], ha: [39, 70] }, [0, 0]),
    ],
  },
  {
    // seen from the front, the high pulley on the left: both hands pull the handle in a diagonal down to the opposite hip, the shoulders turn
    slug: 'cable-woodchop', label: 'Bûcheron à la poulie', view: 'front', dur: 2.8, scene: CHOP_TOWER,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CHOP_PULLEY, to: 'haL' }],
    poses: [
      { ...chopBody, shL: [87, 74], elL: [62, 69], haL: [58, 44], shR: [114, 78], elR: [88, 63], haR: [62, 46] },
      { ...chopBody, shL: [86, 78], elL: [107, 99], haL: [126, 122], shR: [113, 74], elR: [126, 98], haR: [130, 126] },
    ],
  },
];
