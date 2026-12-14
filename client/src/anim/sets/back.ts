/** Figures of the back exercises (server/src/catalog/entries/back.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, polar, side, sym, type Anim, type Half, type Pt, type SceneEl } from '../core';
import { HINGE_SIDE, KNEEL_SIDE, SEAT_FRONT, STAND_FRONT, STAND_SIDE } from '../poses';
import { CABLE_L_HIGH, CABLE_TOWER_L, FLOOR, HIGH_ANCHOR, HIGH_ANCHOR_PT, LANDMINE, LANDMINE_PIVOT, LAT_PULLDOWN, PULLDOWN_PULLEY } from '../scenes';

/** Bottom of the deadlift: shins near vertical, hips back and above the knees, flat back, arms straight down to the bar in front of the shins, the plate on the floor. */
const DEADLIFT_BOTTOM: Half = { head: [63, 101], neck: [75, 109], hip: [127, 146], sh: [77, 115], el: [77.5, 149.5], ha: [78, 184], kn: [92, 159], ft: [98, 196] };

/** Bent over at about 45°, knees soft, arms hanging (two-dumbbell row). */
const HALF_HINGE: Half = { head: [62, 68], neck: [73, 77], hip: [118, 122], sh: [75, 81], el: [75, 111], ha: [75, 141], kn: [104, 158], ft: [100, 196] };

/** Deep hinge astride the T-bar: trunk close to horizontal, arms straight down, the plates just above the floor. */
const TBAR_HINGE: Half = { head: [46, 108], neck: [59, 114], hip: [122, 126], sh: [61, 118], el: [62.5, 151], ha: [64, 184], kn: [106, 160], ft: [100, 196] };

/** Seated cable row station: column and mid-height pulley on the left, a low bench, a foot plate. */
const ROW_PULLEY: Pt = [24, 132];
const SEATED_ROW: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 12, y1: 60, x2: 12, y2: 198, w: 8, tone: 'dim' },
  { t: 'circle', cx: ROW_PULLEY[0], cy: ROW_PULLEY[1], r: 6, w: 4, tone: 'dim' },
  { t: 'line', x1: 112, y1: 176, x2: 162, y2: 176, w: 8, tone: 'ember' },
  { t: 'line', x1: 138, y1: 180, x2: 138, y2: 196, w: 5, tone: 'dim' },
  { t: 'line', x1: 48, y1: 160, x2: 56, y2: 190, w: 6, tone: 'ember' },
];
/** Sitting on the low bench, feet on the plate, knees slightly bent, trunk upright. */
const ROW_SEAT: Half = { head: [130, 92], neck: [132, 106], hip: [134, 170], sh: [131, 112], el: [102, 120], ha: [73, 128], kn: [96, 160], ft: [58, 174] };

/** Row machine: an upright carrying the chest pad and, at its top, the pivot of the swinging handle arm; the seat behind. */
const ROW_MACHINE_PIVOT: Pt = [98, 28];
const ROW_MACHINE: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 98, y1: 28, x2: 98, y2: 198, w: 5, tone: 'dim' },
  { t: 'line', x1: 107, y1: 96, x2: 107, y2: 142, w: 8, tone: 'ember' },
  { t: 'line', x1: 106, y1: 162, x2: 150, y2: 162, w: 8, tone: 'ember' },
  { t: 'line', x1: 134, y1: 166, x2: 134, y2: 196, w: 5, tone: 'dim' },
];
/** Seated, chest against the pad, arms reaching forward to the handles. */
const MACHINE_SEAT: Half = { head: [118, 78], neck: [120, 92], hip: [122, 156], sh: [120, 98], el: [94, 107], ha: [68, 113], kn: [83, 160], ft: [82, 196] };

/** Standing a step away from the tower, trunk leaning slightly forward (straight-arm pulldown). */
const leanSh: Pt = [113, 62];
const LEAN_STAND: Half = { head: [107, 43], neck: [112, 56], hip: [122, 118], sh: leanSh, el: leanSh, ha: leanSh, kn: [121, 158], ft: [118, 196] };
const straightArm = (deg: number): Pick<Half, 'el' | 'ha'> => {
  const el = polar(leanSh, deg, 30);
  return { el, ha: polar(el, deg, 30) };
};

/** Sitting on the floor, legs straight in front, trunk upright (band row, the band under the feet). */
const LONG_SIT: Half = { head: [138, 113], neck: [140, 127], hip: [140, 191], sh: [139, 133], el: [112, 144], ha: [85, 154], kn: [100, 191], ft: [62, 190] };

/** Tall kneeling under a band anchored high in front. */
const kneel = moveHalf(KNEEL_SIDE, 12, 0);

export const BACK_ANIMS: Anim[] = [
  {
    // from the floor: the hips and the shoulders rise together, flat back, the bar stays over the mid-foot up to the thighs
    slug: 'barbell-deadlift', label: 'Soulevé de terre', view: 'side', dur: 3.2, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side(DEADLIFT_BOTTOM),
      side({ ...STAND_SIDE, el: [99, 91], ha: [95, 121] }),
    ],
  },
  {
    // trunk close to horizontal and still; the bar goes from straight arms to the navel, elbows up behind the back
    slug: 'barbell-row', label: 'Rowing barre buste penché', view: 'side', dur: 2.4, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side(HINGE_SIDE),
      side({ ...HINGE_SIDE, el: [95, 92], ha: [97, 122] }),
    ],
  },
  {
    // trunk at 45°, one dumbbell per hand; both are pulled up beside the ribs, elbows rising well above the back
    slug: 'dumbbell-bent-over-row', label: 'Rowing haltères buste penché', view: 'side', dur: 2.4, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...HALF_HINGE, shR: [79, 78], elR: [83, 108], haR: [87, 138] }),
      side({ ...HALF_HINGE, el: [104, 88], ha: [100, 118], shR: [79, 78], elR: [110, 86], haR: [108, 116] }),
    ],
  },
  {
    // astride the bar wedged on the floor behind; the loaded end is pulled to the chest and pivots around the landmine
    slug: 't-bar-row', label: 'Rowing T-bar', view: 'side', dur: 2.4, scene: LANDMINE,
    parts: [
      { kind: 'line', a: LANDMINE_PIVOT, b: { j: 'haL', off: [-18, -3] }, w: 4 },
      { kind: 'disc', at: { j: 'haL', off: [-10, -2] }, r: 13 },
    ],
    poses: [
      side(TBAR_HINGE),
      side({ ...TBAR_HINGE, el: [90, 120], ha: [78, 150] }),
    ],
  },
  {
    // seated under the pulley, wide grip; the bar comes down to the top of the chest, elbows going down and out
    slug: 'lat-pulldown', label: 'Tirage vertical', view: 'front', dur: 2.6, scene: LAT_PULLDOWN,
    props: [{ kind: 'handle', at: 'haL', view: 'front', len: 62 }],
    parts: [{ kind: 'cable', from: PULLDOWN_PULLEY, to: { along: ['haL', 'haR', 0.5] } }],
    poses: [
      sym({ ...SEAT_FRONT, el: [64, 66], ha: [52, 40] }),
      sym({ ...SEAT_FRONT, el: [56, 112], ha: [54, 86] }),
    ],
  },
  {
    // same station with the triangle handle: hands together under the pulley, elbows brushing the ribs on the way down
    slug: 'close-grip-pulldown', label: 'Tirage vertical prise serrée', view: 'front', dur: 2.6, scene: LAT_PULLDOWN,
    props: [{ kind: 'handle', at: 'haL', view: 'front', len: 13 }],
    parts: [{ kind: 'cable', from: PULLDOWN_PULLEY, to: { along: ['haL', 'haR', 0.5] } }],
    poses: [
      sym({ ...SEAT_FRONT, el: [84, 62], ha: [95, 38] }),
      sym({ ...SEAT_FRONT, el: [74, 113], ha: [95, 92] }),
    ],
  },
  {
    // seated facing the pulley, feet on the plate; the handle travels from straight arms to the navel, the trunk stays upright
    slug: 'seated-cable-row', label: 'Tirage horizontal à la poulie', view: 'side', dur: 2.6, scene: SEATED_ROW,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: ROW_PULLEY, to: 'haL' }],
    poses: [
      side(ROW_SEAT),
      side({ ...ROW_SEAT, el: [150, 134], ha: [120, 138] }),
    ],
  },
  {
    // chest on the pad; the handles (on an arm swinging from the top of the machine) are pulled back beside the ribs
    slug: 'machine-row', label: 'Rowing à la machine', view: 'side', dur: 2.6, scene: ROW_MACHINE,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: ROW_MACHINE_PIVOT, b: 'haL', tone: 'dim', w: 4 }],
    poses: [
      side(MACHINE_SEAT),
      side({ ...MACHINE_SEAT, el: [144, 114], ha: [116, 120] }),
    ],
  },
  {
    // standing, arms kept straight: the bar sweeps in an arc from eye level down to the thighs
    slug: 'straight-arm-pulldown', label: 'Tirage bras tendus à la poulie', view: 'side', dur: 2.8, scene: CABLE_TOWER_L,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CABLE_L_HIGH, to: 'haL' }],
    poses: [
      side({ ...LEAN_STAND, ...straightArm(192) }),
      side({ ...LEAN_STAND, ...straightArm(102) }),
    ],
  },
  {
    // sitting on the floor, legs straight, the band looped under the feet; the handles are pulled to the navel
    slug: 'band-row', label: 'Rowing à l’élastique', view: 'side', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }, { kind: 'foot', at: 'ftL', toe: [58, 170] }],
    parts: [{ kind: 'cable', from: [60, 181], to: 'haL' }],
    poses: [
      side(LONG_SIT, [3, -2]),
      side({ ...LONG_SIT, el: [157, 157], ha: [128, 161] }, [3, -2]),
    ],
  },
  {
    // kneeling under the band; from arms stretched towards the anchor, the elbows are driven down to the hips
    slug: 'band-pulldown', label: 'Tirage vertical à l’élastique', view: 'side', dur: 2.6, scene: HIGH_ANCHOR,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: HIGH_ANCHOR_PT, to: 'haL' }],
    poses: [
      side({ ...kneel, el: [93.5, 70.5], ha: [75, 47] }),
      side({ ...kneel, el: [118, 122], ha: [100, 100] }),
    ],
  },
  {
    // face down, arms stretched on the floor past the head (legs drawn a little short so that they fit); arms, chest and legs leave the floor together by a few centimetres, then rest
    slug: 'superman', label: 'Superman', view: 'side', dur: 3, scene: FLOOR,
    poses: [
      side({ head: [55, 185], neck: [68, 190], hip: [130, 192], sh: [72, 192], el: [46, 194], ha: [20, 194], kn: [162, 192], ft: [192, 192] }, [3, -2]),
      side({ head: [57, 172], neck: [69, 180], hip: [130, 192], sh: [73, 181], el: [48, 172], ha: [23, 163], kn: [161, 185], ft: [189, 174] }, [3, -2]),
    ],
  },
  {
    // standing, arms straight along the body: only the shoulders rise towards the ears, the dumbbells follow
    slug: 'dumbbell-shrug', label: 'Shrugs haltères', view: 'front', dur: 2.4, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      sym(STAND_FRONT),
      sym({ ...STAND_FRONT, sh: [79, 65], el: [73, 93], ha: [71, 119] }),
    ],
  },
];
