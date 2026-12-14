/** Figures of the chest exercises (server/src/catalog/entries/chest.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, side, sym, type Anim, type Half, type Pt, type SceneEl } from '../core';
import { LIE_BENCH_SIDE, SEAT_FRONT, SEAT_SIDE, STAND_FRONT } from '../poses';
import { BENCH, BOX, CABLE_CROSSOVER, CROSS_L_HIGH, CROSS_R_HIGH, FLOOR, INCLINE_BENCH, LOW_BENCH, SEAT, UPRIGHT_SEAT, smith } from '../scenes';

/** Sitting on INCLINE_BENCH, back on the rest, feet on the floor (the thighs slope down from the high seat). */
const onIncline = { head: [148, 58], neck: [140, 70], hip: [104, 124], sh: [137, 74], kn: [66, 150], ft: [62, 196] } satisfies Partial<Half>;
/** Rail of the Smith machine: the hands stay on this x. */
const SMITH_X = 119;

/** Pivot of the chest-press lever, on the beam above the head: the handles swing forward from it. */
const PRESS_PIVOT: Pt = [87, 40];
/** UPRIGHT_SEAT inside a machine frame: a post behind the backrest and a beam over the head that carries the lever. */
const CHEST_PRESS: SceneEl[] = [
  ...UPRIGHT_SEAT,
  { t: 'line', x1: 150, y1: 38, x2: 150, y2: 198, w: 5, tone: 'dim' },
  { t: 'line', x1: 150, y1: 38, x2: PRESS_PIVOT[0], y2: 38, w: 5, tone: 'dim' },
  { t: 'circle', cx: PRESS_PIVOT[0], cy: PRESS_PIVOT[1], r: 5, fill: true },
];

/** Pivots of the two pec-deck arms, above the shoulders (front view). */
const DECK_PIVOT_L: Pt = [78, 42];
const DECK_PIVOT_R: Pt = [122, 42];
/** Front view: the stool, a back pad behind the trunk and the beam that carries the two swinging arms. */
const PEC_DECK: SceneEl[] = [
  ...SEAT,
  { t: 'line', x1: 100, y1: 88, x2: 100, y2: 134, w: 10, tone: 'ember' },
  { t: 'line', x1: 60, y1: 42, x2: 140, y2: 42, w: 5, tone: 'dim' },
];

/** A post behind the figure with the band anchor at chest height (side view, the figure turns its back to it). */
const BAND_ANCHOR: Pt = [178, 66];
const BAND_POST: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 186, y1: 20, x2: 186, y2: 198, w: 6, tone: 'dim' },
  { t: 'circle', cx: BAND_ANCHOR[0], cy: BAND_ANCHOR[1], r: 4, fill: true },
];
/** Standing a step in front of the post, feet staggered (near foot forward), leaning slightly into the band. */
const bandStance = {
  head: [92, 40], neck: [96, 54], hip: [104, 118], sh: [96, 60], kn: [90, 157], ft: [82, 196], knR: [114, 158], ftR: [124, 196],
} satisfies Partial<Half> & { knR: Pt; ftR: Pt };

/** BENCH moved 30 px to the right, to leave room behind the head (pullover). */
const BENCH_RIGHT: SceneEl[] = BENCH.map((el) => (el.t === 'line' ? { ...el, x1: el.x1 + 30, x2: el.x2 + 30 } : el));
const lieRight = moveHalf(LIE_BENCH_SIDE, 30, 0);

export const CHEST_ANIMS: Anim[] = [
  {
    // lying on the bench, feet on the floor; the bar (a plate seen from the side) comes down to the lower chest,
    // elbows dropping to the bench line, then back up over the shoulders
    slug: 'barbell-bench-press', label: 'Développé couché', view: 'side', dur: 2.6, scene: BENCH,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...LIE_BENCH_SIDE, el: [62, 120], ha: [60, 90] }),
      side({ ...LIE_BENCH_SIDE, el: [78, 150], ha: [70, 121] }),
    ],
  },
  {
    // same bench, a dumbbell in each hand: they come down beside the chest, the elbows going lower than the bench top
    slug: 'dumbbell-bench-press', label: 'Développé couché haltères', view: 'side', dur: 2.6, scene: BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...LIE_BENCH_SIDE, el: [55, 118], ha: [56, 88] }),
      side({ ...LIE_BENCH_SIDE, el: [78, 156], ha: [72, 127] }),
    ],
  },
  {
    // back on the incline bench; the bar goes from the upper chest, forearms upright under it, straight up over the shoulders
    slug: 'barbell-incline-bench-press', label: 'Développé incliné barre', view: 'side', dur: 2.6, scene: INCLINE_BENCH,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...onIncline, el: [124, 46], ha: [123, 16] }),
      side({ ...onIncline, el: [115, 96], ha: [116, 66] }),
    ],
  },
  {
    // the same press guided by the rail of the Smith machine: the bar only slides up and down along it
    slug: 'smith-incline-press', label: 'Développé incliné à la Smith', view: 'side', dur: 2.6, scene: [...INCLINE_BENCH, ...smith(SMITH_X)],
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...onIncline, el: [123, 46], ha: [SMITH_X, 16] }),
      side({ ...onIncline, el: [116, 96], ha: [SMITH_X, 66] }),
    ],
  },
  {
    // seated, back on the rest; the handles hang from a lever pivoting over the head and are pushed forward at chest height
    slug: 'machine-chest-press', label: 'Chest press à la machine', view: 'side', dur: 2.6, scene: CHEST_PRESS,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: PRESS_PIVOT, b: 'haL', tone: 'dim', w: 4 }],
    poses: [
      side({ ...SEAT_SIDE, el: [124, 124], ha: [100, 108] }),
      side({ ...SEAT_SIDE, el: [91, 103], ha: [61, 104] }),
    ],
  },
  {
    // front view, seated against the pad: the arms, a little bent, swing from wide open to the hands meeting in front of the chest
    slug: 'pec-deck', label: 'Pec deck', view: 'front', dur: 2.8, scene: PEC_DECK,
    parts: [
      { kind: 'line', a: DECK_PIVOT_L, b: { j: 'haL', off: [0, -14] }, tone: 'dim', w: 4 },
      { kind: 'line', a: DECK_PIVOT_R, b: { j: 'haR', off: [0, -14] }, tone: 'dim', w: 4 },
      { kind: 'line', a: { j: 'haL', off: [0, -14] }, b: { j: 'haL', off: [0, 14] }, w: 6, front: true },
      { kind: 'line', a: { j: 'haR', off: [0, -14] }, b: { j: 'haR', off: [0, 14] }, w: 6, front: true },
    ],
    poses: [
      sym({ ...SEAT_FRONT, el: [54, 96], ha: [30, 88] }),
      sym({ ...SEAT_FRONT, el: [62, 102], ha: [85, 92] }),
    ],
  },
  {
    // front view between the two columns: the hands start high and wide, pulled by the cables, and meet low in front of the hips
    slug: 'cable-crossover', label: 'Écartés à la poulie vis-à-vis', view: 'front', dur: 2.8, scene: CABLE_CROSSOVER,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }, { kind: 'handle', at: 'haR', view: 'side' }],
    parts: [{ kind: 'cable', from: CROSS_L_HIGH, to: 'haL' }, { kind: 'cable', from: CROSS_R_HIGH, to: 'haR' }],
    poses: [
      sym({ ...STAND_FRONT, el: [56, 62], ha: [32, 50] }),
      sym({ ...STAND_FRONT, el: [72, 102], ha: [94, 120] }),
    ],
  },
  {
    // lying on the bench, the dumbbells together above the chest; the arms open into a wide V
    // (the near one towards the head, the far one towards the hips, so that the spread reads in side view)
    slug: 'dumbbell-fly', label: 'Écartés couché haltères', view: 'side', dur: 2.8, scene: BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...LIE_BENCH_SIDE, el: [50, 118], ha: [53, 89], shR: [54, 146], elR: [58, 116], haR: [58, 87] }),
      side({ ...LIE_BENCH_SIDE, el: [26, 130], ha: [9, 108], shR: [54, 146], elR: [78, 128], haR: [97, 106] }),
    ],
  },
  {
    // plank on the hands, feet fixed: the body goes down in one piece until the chest brushes the floor, elbows out at 45°
    slug: 'push-up', label: 'Pompes', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [
      side({ head: [34, 130], neck: [48, 134], hip: [105.5, 162], sh: [52, 136], el: [52, 166], ha: [52, 196], kn: [141.5, 179.5], ft: [176, 196] }, [3, -2]),
      side({ head: [21, 177], neck: [34.5, 181], hip: [98, 188], sh: [38.5, 183], el: [60, 170], ha: [52, 196], kn: [138, 192], ft: [176, 196] }, [3, -2]),
    ],
  },
  {
    // hands on the edge of a bench, body in a steep plank: the chest comes down to the bench, then pushes away
    slug: 'incline-push-up', label: 'Pompes mains surélevées', view: 'side', dur: 2.6, scene: BOX,
    poses: [
      side({ head: [70, 81], neck: [81, 90], hip: [124, 138], sh: [85, 92], el: [72, 118.5], ha: [57, 144], kn: [150.5, 167.5], ft: [176, 196] }, [3, -2]),
      side({ head: [35, 129], neck: [48, 134], hip: [105.5, 162], sh: [52, 137], el: [78.5, 123], ha: [57, 144], kn: [141.5, 179.5], ft: [176, 196] }, [3, -2]),
    ],
  },
  {
    // feet on the bench behind, hands on the floor: the head and the chest dive towards the floor, the body stays straight
    slug: 'decline-push-up', label: 'Pompes pieds surélevés', view: 'side', dur: 2.6, scene: LOW_BENCH,
    poses: [
      side({ head: [25, 130], neck: [38.5, 134], hip: [102, 140.5], sh: [42.5, 136], el: [43, 166], ha: [42, 196], kn: [142, 144], ft: [180, 148] }, [3, -2]),
      side({ head: [27, 177], neck: [40, 174], hip: [103, 162.5], sh: [44, 176], el: [67, 171], ha: [42, 196], kn: [142.5, 155], ft: [180, 148] }, [3, -2]),
    ],
  },
  {
    // back to the post, the band coming from behind at chest height, feet staggered: the hands push forward until the arms are straight
    slug: 'band-chest-press', label: 'Développé debout à l’élastique', view: 'side', dur: 2.6, scene: BAND_POST,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: BAND_ANCHOR, to: 'haL' }],
    poses: [
      side({ ...bandStance, el: [108, 87], ha: [82, 73] }),
      side({ ...bandStance, el: [67, 66], ha: [37, 64] }),
    ],
  },
  {
    // lying on the bench, one dumbbell held in both hands above the chest; the arms, barely bent, swing in an arc
    // until the dumbbell is behind the head, then come back
    slug: 'dumbbell-pullover', label: 'Pull-over haltère', view: 'side', dur: 3, scene: BENCH_RIGHT,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }],
    poses: [
      side({ ...lieRight, el: [78, 118], ha: [73, 89] }, [3, -2]),
      side({ ...lieRight, el: [51, 139], ha: [22, 141] }, [3, -2]),
    ],
  },
];
