/** Figures of the triceps exercises (server/src/catalog/entries/triceps.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, side, type Anim, type Half, type Pt, type SceneEl } from '../core';
import { HINGE_SIDE, LIE_BENCH_SIDE, PREACHER_SIDE, SEAT_SIDE, STAND_SIDE } from '../poses';
import { BENCH, CABLE_L_HIGH, CABLE_TOWER_L, FLOOR, HIGH_ANCHOR, HIGH_ANCHOR_PT, LOW_BENCH, PREACHER, UPRIGHT_SEAT } from '../scenes';

/** Standing close to the tower on the left, elbows pinned to the sides. */
const atTower = moveHalf(STAND_SIDE, -40, 0);

/** Pulley at mid height on a tower behind the figure (overhead extension, back to the tower). */
const MID_PULLEY: Pt = [176, 100];
const TOWER_MID: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 188, y1: 6, x2: 188, y2: 198, w: 8, tone: 'dim' },
  { t: 'circle', cx: MID_PULLEY[0], cy: MID_PULLEY[1], r: 6, w: 4, tone: 'dim' },
];
/** Back to the tower, trunk leaning forward, one foot in front; the upper arms point forward beside the head. */
const leanAway = {
  head: [76, 53], neck: [84, 65], hip: [116, 120], sh: [86, 70], el: [71, 44], kn: [98, 156], ft: [90, 196], knR: [128, 158], ftR: [140, 196],
} satisfies Partial<Half> & { knR: Pt; ftR: Pt };

/** Pivot of the triceps-machine lever: at the elbow of PREACHER_SIDE, on the pad. */
const ELBOW_PIVOT: Pt = [90, 106.5];
const TRICEPS_MACHINE: SceneEl[] = [...PREACHER, { t: 'circle', cx: ELBOW_PIVOT[0], cy: ELBOW_PIVOT[1], r: 5, fill: true }];

/** Pivot of the dip-machine lever, on a post behind the seat: the handles swing down beside the hips. */
const DIP_PIVOT: Pt = [164, 130];
const DIP_MACHINE: SceneEl[] = [
  ...UPRIGHT_SEAT,
  { t: 'line', x1: DIP_PIVOT[0], y1: 104, x2: DIP_PIVOT[0], y2: 198, w: 5, tone: 'dim' },
  { t: 'circle', cx: DIP_PIVOT[0], cy: DIP_PIVOT[1], r: 5, fill: true },
];

/** Standing under the band anchor, elbows pinned to the sides. */
const underBand = moveHalf(STAND_SIDE, -22, 0);

export const TRICEPS_ANIMS: Anim[] = [
  {
    // the bench press with the elbows kept against the ribs: the bar comes down lower on the chest, forearms upright
    slug: 'close-grip-bench-press', label: 'Développé couché prise serrée', view: 'side', dur: 2.6, scene: BENCH,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...LIE_BENCH_SIDE, el: [62, 120], ha: [62, 90] }),
      side({ ...LIE_BENCH_SIDE, el: [80, 151], ha: [80, 121] }),
    ],
  },
  {
    // lying on the bench, upper arms still and tilted a little towards the head: only the forearms fold, the bar comes down to the forehead
    slug: 'ez-bar-skull-crusher', label: 'Barre au front', view: 'side', dur: 2.6, scene: BENCH,
    parts: [{ kind: 'disc', at: 'haL', r: 9, front: true }],
    poses: [
      side({ ...LIE_BENCH_SIDE, el: [47, 118], ha: [45, 88] }, [3, -2]),
      side({ ...LIE_BENCH_SIDE, el: [47, 118], ha: [21, 128] }, [3, -2]),
    ],
  },
  {
    // facing the high pulley, elbows still against the body: only the forearms move, from the chest down to straight arms
    slug: 'cable-pushdown', label: 'Extension triceps à la poulie haute', view: 'side', dur: 2.4, scene: CABLE_TOWER_L,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: CABLE_L_HIGH, to: 'haL' }],
    poses: [
      side({ ...atTower, ha: [34, 78] }),
      side({ ...atTower, ha: [56, 120] }),
    ],
  },
  {
    // back to the tower, trunk leaning forward, elbows beside the head: the hands go from behind the neck to straight arms in front
    slug: 'overhead-cable-extension', label: 'Extension triceps à la poulie au-dessus de la tête', view: 'side', dur: 2.6, scene: TOWER_MID,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'cable', from: MID_PULLEY, to: 'haL' }],
    poses: [
      side({ ...leanAway, ha: [98, 42] }),
      side({ ...leanAway, ha: [56, 18] }),
    ],
  },
  {
    // lying on the bench, upper arms upright: the forearms fold and the two dumbbells come down on each side of the head
    slug: 'lying-dumbbell-extension', label: 'Extension triceps couché haltères', view: 'side', dur: 2.6, scene: BENCH,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...LIE_BENCH_SIDE, el: [50, 118], ha: [50, 88], shR: [56, 147], elR: [57, 117], haR: [58, 87] }),
      side({ ...LIE_BENCH_SIDE, el: [50, 118], ha: [23, 132], shR: [56, 147], elR: [57, 117], haR: [31, 130] }),
    ],
  },
  {
    // trunk bent forward, upper arms along the body and still: the forearms swing from hanging to straight behind
    slug: 'dumbbell-kickback', label: 'Kickback haltères', view: 'side', dur: 2.4, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...HINGE_SIDE, el: [94, 108], ha: [92, 138] }),
      side({ ...HINGE_SIDE, el: [94, 108], ha: [123, 115] }),
    ],
  },
  {
    // hands on the edge of the bench behind, heels on the floor in front: the hips go down along the bench, elbows folding backwards
    slug: 'bench-dip', label: 'Dips sur banc', view: 'side', dur: 2.6, scene: LOW_BENCH,
    poses: [
      side({ head: [144, 70], neck: [146, 84], hip: [138, 148], sh: [148, 89], el: [153, 118], ha: [152, 148], kn: [102, 162], ft: [74, 196] }),
      side({ head: [144, 102], neck: [146, 116], hip: [136, 178], sh: [148, 121], el: [176.5, 130.5], ha: [152, 148], kn: [100, 160], ft: [74, 196] }),
    ],
  },
  {
    // a push-up with the hands together under the chest: the elbows fold straight back along the ribs
    slug: 'diamond-push-up', label: 'Pompes diamant', view: 'side', dur: 2.6, scene: FLOOR,
    poses: [
      side({ head: [34, 130], neck: [48, 134], hip: [105.5, 162], sh: [52, 136], el: [57, 166], ha: [60, 196], kn: [141.5, 179.5], ft: [176, 196] }, [1, -1]),
      side({ head: [21, 177], neck: [34.5, 181], hip: [98, 188], sh: [38.5, 183], el: [63.5, 166], ha: [60, 196], kn: [138, 192], ft: [176, 196] }, [1, -1]),
    ],
  },
  {
    // seated, upper arms resting on the sloping pad, elbows on the pivot: the forearms push the lever down until the arms are straight
    slug: 'machine-triceps-extension', label: 'Extension triceps à la machine', view: 'side', dur: 2.6, scene: TRICEPS_MACHINE,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: ELBOW_PIVOT, b: 'haL', tone: 'dim', w: 4 }],
    poses: [
      side({ ...PREACHER_SIDE, ha: [70, 84] }),
      side({ ...PREACHER_SIDE }),
    ],
  },
  {
    // seated, back on the rest, hands on the handles beside the body: they are pushed down from under the chest to straight arms
    slug: 'machine-dip', label: 'Dips à la machine', view: 'side', dur: 2.6, scene: DIP_MACHINE,
    props: [{ kind: 'handle', at: 'haL', view: 'side' }],
    parts: [{ kind: 'line', a: DIP_PIVOT, b: 'haL', tone: 'dim', w: 4 }],
    poses: [
      side({ ...SEAT_SIDE, el: [138, 112], ha: [110, 120] }),
      side({ ...SEAT_SIDE, el: [118, 126], ha: [116, 156] }),
    ],
  },
  {
    // under a band tied overhead, an end in each hand, elbows still against the ribs: the forearms push down to straight arms
    slug: 'band-pushdown', label: 'Extension triceps à l’élastique', view: 'side', dur: 2.4, scene: HIGH_ANCHOR,
    parts: [{ kind: 'cable', from: HIGH_ANCHOR_PT, to: 'haL' }, { kind: 'cable', from: HIGH_ANCHOR_PT, to: 'haR' }],
    poses: [
      side({ ...underBand, ha: [54, 74] }),
      side({ ...underBand, ha: [76, 120] }),
    ],
  },
];
