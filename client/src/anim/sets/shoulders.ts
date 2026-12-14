/** Figures of the shoulders exercises (server/src/catalog/entries/shoulders.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, polar, side, sym, type Anim, type Half, type Pose, type Pt, type SceneEl } from '../core';
import { SEAT_FRONT, SEAT_SIDE, STAND_FRONT, STAND_SIDE } from '../poses';
import { CABLE_TOWER_L, CROSS_R_LOW, FLOOR, SEAT, UPRIGHT_SEAT } from '../scenes';

/** Standing, front view, feet a little wider: the stance on a band (the band shows between the feet). */
const onBand: Half = { ...STAND_FRONT, kn: [90, 165], ft: [84, 198] };

/** Machine shoulder press: the column behind the seat and the pivot of the lever, at equal distance from the hands at the bottom and at the top. */
const PRESS_PIVOT: Pt = [150, 71];
const SHOULDER_PRESS_MACHINE: SceneEl[] = [
  ...UPRIGHT_SEAT,
  { t: 'line', x1: 152, y1: 40, x2: 152, y2: 198, w: 6, tone: 'dim' },
  { t: 'circle', cx: PRESS_PIVOT[0], cy: PRESS_PIVOT[1], r: 5, fill: true },
];
const pressSh = SEAT_SIDE.sh;
const pressElLow = polar(pressSh, 150, 30);
const pressElHigh = polar(pressSh, 250, 30);

/** Cable lateral raise, front view: one column on the right with its low pulley; the figure stands beside it. */
const CABLE_COLUMN_R: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 194, y1: 6, x2: 194, y2: 198, w: 8, tone: 'dim' },
  { t: 'circle', cx: CROSS_R_LOW[0], cy: CROSS_R_LOW[1], r: 6, w: 4, tone: 'dim' },
];
/** Standing beside the column (axis x = 128), the right hand holding it. */
const besideColumn: Pose = { ...moveHalf(sym(STAND_FRONT), 28, 0), elR: [168, 94], haR: [188, 112] };

/** Lateral-raise machine, front view: the stool, a post behind the back and the two pivots at shoulder height. */
const RAISE_PIVOT_L: Pt = [74, 84];
const RAISE_PIVOT_R: Pt = [126, 84];
const LATERAL_RAISE_MACHINE: SceneEl[] = [
  ...SEAT,
  { t: 'line', x1: 100, y1: 34, x2: 100, y2: 140, w: 8, tone: 'dim' },
  { t: 'line', x1: RAISE_PIVOT_L[0], y1: 84, x2: RAISE_PIVOT_R[0], y2: 84, w: 5, tone: 'dim' },
];

/** Face pull: the tower with a third pulley set at face height. */
const FACE_PULLEY: Pt = [24, 50];
const FACE_PULL_TOWER: SceneEl[] = [...CABLE_TOWER_L, { t: 'circle', cx: FACE_PULLEY[0], cy: FACE_PULLEY[1], r: 6, w: 4, tone: 'dim' }];
const facingTower = moveHalf(STAND_SIDE, 22, 0);

/** Reverse pec deck, front view: the stool, the post of the machine and the hub its two arms swing from. */
const DECK_HUB: Pt = [100, 44];
const REVERSE_PEC_DECK: SceneEl[] = [
  ...SEAT,
  { t: 'line', x1: 100, y1: 20, x2: 100, y2: 140, w: 6, tone: 'dim' },
  { t: 'circle', cx: DECK_HUB[0], cy: DECK_HUB[1], r: 5, fill: true },
];

export const SHOULDERS_ANIMS: Anim[] = [
  {
    // standing, front view: the bar leaves the collarbones, elbows under it, and goes up to straight arms overhead
    slug: 'barbell-overhead-press', label: 'Développé militaire', view: 'front', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'front' }],
    poses: [
      sym({ ...STAND_FRONT, el: [62, 96], ha: [68, 70] }),
      sym({ ...STAND_FRONT, el: [60, 52], ha: [68, 25] }),
    ],
  },
  {
    // seated against a backrest: dumbbells together in front of the chin, elbows in front; the elbows open out
    // while the dumbbells go up and apart, to straight arms overhead
    slug: 'arnold-press', label: 'Développé Arnold', view: 'front', dur: 2.8,
    scene: [...SEAT, { t: 'line', x1: 100, y1: 80, x2: 100, y2: 138, w: 26, tone: 'ember' }],
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'h' }, { kind: 'dumbbell', at: 'haR', orient: 'h' }],
    poses: [
      sym({ ...SEAT_FRONT, el: [76, 116], ha: [84, 90] }),
      sym({ ...SEAT_FRONT, el: [56, 72], ha: [60, 44] }),
    ],
  },
  {
    // seated, back on the rest: the handles start in front of the shoulders and go overhead; the lever of the
    // machine turns around its pivot behind the seat
    slug: 'machine-shoulder-press', label: 'Développé épaules à la machine', view: 'side', dur: 2.6, scene: SHOULDER_PRESS_MACHINE,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: PRESS_PIVOT, b: 'haL', tone: 'dim', w: 5 }],
    poses: [
      side({ ...SEAT_SIDE, el: pressElLow, ha: [96, 82] }),
      side({ ...SEAT_SIDE, el: pressElHigh, ha: [106, 38] }),
    ],
  },
  {
    // standing on the band, front view: the handles go from the shoulders to straight arms overhead and the band stretches
    slug: 'band-overhead-press', label: 'Développé épaules à l’élastique', view: 'front', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }, { kind: 'handle', at: 'haR', view: 'side' }],
    parts: [
      { kind: 'cable', from: 'ftL', to: 'haL' },
      { kind: 'cable', from: 'ftR', to: 'haR' },
      { kind: 'cable', from: 'ftL', to: 'ftR' },
    ],
    poses: [
      sym({ ...onBand, el: [62, 97], ha: [70, 72] }),
      sym({ ...onBand, el: [61, 52], ha: [70, 24] }),
    ],
  },
  {
    // inverted V, hands and toes fixed: the elbows bend and the top of the head goes down to the floor in front of the hands
    slug: 'pike-push-up', label: 'Pompes piquées', view: 'side', dur: 2.8, scene: FLOOR,
    poses: [
      side({ head: [61, 146], neck: [74, 141], hip: [133, 120], sh: [76, 140], el: [63, 168], ha: [50, 196], kn: [141.5, 158], ft: [150, 196] }, [3, -2]),
      side({ head: [40, 180], neck: [53, 174], hip: [114, 134], sh: [55, 172], el: [76, 186], ha: [50, 196], kn: [134, 164], ft: [150, 196] }, [3, -2]),
    ],
  },
  {
    // front view, beside the low pulley, one hand on the column: the far arm rises to the side up to the horizontal,
    // the cable crossing in front of the legs
    slug: 'cable-lateral-raise', label: 'Élévations latérales à la poulie', view: 'front', dur: 2.6, scene: CABLE_COLUMN_R,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CROSS_R_LOW, to: 'haL' }],
    poses: [
      { ...besideColumn, elL: [110, 104], haL: [116, 130] },
      { ...besideColumn, elL: [80, 74], haL: [53, 78] },
    ],
  },
  {
    // seated, forearms bent forward, the pads against the arms: the elbows rise to shoulder height, each arm of the
    // machine turning around its pivot
    slug: 'machine-lateral-raise', label: 'Élévations latérales à la machine', view: 'front', dur: 2.6, scene: LATERAL_RAISE_MACHINE,
    parts: [
      { kind: 'line', a: RAISE_PIVOT_L, b: { j: 'elL', off: [-9, 0] }, tone: 'dim', w: 4 },
      { kind: 'line', a: RAISE_PIVOT_R, b: { j: 'elR', off: [9, 0] }, tone: 'dim', w: 4 },
      { kind: 'disc', at: { j: 'elL', off: [-9, 0] }, r: 6, hole: false },
      { kind: 'disc', at: { j: 'elR', off: [9, 0] }, r: 6, hole: false },
    ],
    poses: [
      sym({ ...SEAT_FRONT, el: [74, 117], ha: [72, 132] }),
      sym({ ...SEAT_FRONT, el: [53, 86], ha: [48, 100] }),
    ],
  },
  {
    // standing on the middle of the band: the arms rise to the sides up to the horizontal, the band opens into a V
    slug: 'band-lateral-raise', label: 'Élévations latérales à l’élastique', view: 'front', dur: 2.8, scene: FLOOR,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }, { kind: 'handle', at: 'haR', view: 'side' }],
    parts: [
      { kind: 'cable', from: 'ftL', to: 'haL' },
      { kind: 'cable', from: 'ftR', to: 'haR' },
      { kind: 'cable', from: 'ftL', to: 'ftR' },
    ],
    poses: [
      sym({ ...onBand, el: [74, 104], ha: [70, 130] }),
      sym({ ...onBand, el: [50, 74], ha: [22, 78] }),
    ],
  },
  {
    // standing, side view: the arms, almost straight, rise in front from the thighs to shoulder height
    slug: 'front-raise', label: 'Élévations frontales', view: 'side', dur: 2.8, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...STAND_SIDE, el: polar(STAND_SIDE.sh, 103, 30), ha: polar(polar(STAND_SIDE.sh, 103, 30), 105, 30) }),
      side({ ...STAND_SIDE, el: polar(STAND_SIDE.sh, 184, 30), ha: polar(polar(STAND_SIDE.sh, 184, 30), 186, 30) }),
    ],
  },
  {
    // facing the pulley set at face height, arms out in front: the rope comes to the face, elbows high and wide,
    // the hands ending on each side of the head
    slug: 'face-pull', label: 'Face pull', view: 'side', dur: 2.6, scene: FACE_PULL_TOWER,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: FACE_PULLEY, to: 'haL' }],
    poses: [
      side({ ...facingTower, el: [91, 56], ha: [61, 53] }),
      side({ ...facingTower, el: [136, 44], ha: [107, 42] }),
    ],
  },
  {
    // seated facing the machine, chest on the pad, hands on the handles in front: the arms open wide to the sides,
    // the two arms of the machine swinging from the hub
    slug: 'reverse-pec-deck', label: 'Oiseau à la machine', view: 'front', dur: 2.8, scene: REVERSE_PEC_DECK,
    parts: [
      { kind: 'line', a: DECK_HUB, b: { j: 'haL', off: [0, -11] }, tone: 'dim', w: 4 },
      { kind: 'line', a: DECK_HUB, b: { j: 'haR', off: [0, -11] }, tone: 'dim', w: 4 },
      { kind: 'line', a: [100, 94], b: [100, 126], w: 14, front: true },
      { kind: 'line', a: { j: 'haL', off: [0, -11] }, b: { j: 'haL', off: [0, 11] }, w: 5, front: true },
      { kind: 'line', a: { j: 'haR', off: [0, -11] }, b: { j: 'haR', off: [0, 11] }, w: 5, front: true },
    ],
    poses: [
      sym({ ...SEAT_FRONT, el: [72, 110], ha: [86, 94] }),
      sym({ ...SEAT_FRONT, el: [52, 88], ha: [25, 90] }),
    ],
  },
  {
    // standing, the band held in front of the chest, arms forward: the hands move apart until the arms are wide open,
    // the band stretched across the chest
    slug: 'band-pull-apart', label: 'Pull-apart à l’élastique', view: 'front', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }, { kind: 'handle', at: 'haR', view: 'side' }],
    parts: [{ kind: 'cable', from: 'haL', to: 'haR', front: true }],
    poses: [
      sym({ ...STAND_FRONT, el: [67, 94], ha: [85, 84] }),
      sym({ ...STAND_FRONT, el: [52, 79], ha: [25, 82] }),
    ],
  },
  {
    // standing, front view: the bar goes up along the body from the thighs to the chest, the elbows leading
    // and ending at shoulder height
    slug: 'upright-row', label: 'Rowing menton', view: 'front', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'front' }],
    poses: [
      sym({ ...STAND_FRONT, el: [74, 104], ha: [74, 130] }),
      sym({ ...STAND_FRONT, el: [52, 74], ha: [76, 90] }),
    ],
  },
];
