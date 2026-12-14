/** Figures of the full-body exercises (server/src/catalog/entries/full-body.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, polar, shift, side, type Anim, type Half, type Pt } from '../core';
import { LIE_FLOOR_SIDE, PLANK_SIDE, SQUAT_SIDE, STAND_SIDE } from '../poses';
import { FLOOR } from '../scenes';

type Dirs = { trunk: number; head?: number; upper: number; fore: number };
type Lens = { upper?: number; fore?: number };
/**
 * A side-view half figure standing on a fixed foot, built upwards: foot → knee → hip, then the trunk and the arm from
 * directions in degrees (0 = right, 90 = down, 180 = left, 270 = up): trunk = hip → neck, head = neck → head,
 * upper = shoulder → elbow, fore = elbow → hand.
 */
function standing(ft: Pt, kn: Pt, hip: Pt, d: Dirs, l: Lens = {}): Half {
  const neck = polar(hip, d.trunk, 64);
  const sh = polar(hip, d.trunk, 58);
  const el = polar(sh, d.upper, l.upper ?? 30);
  return { head: polar(neck, d.head ?? d.trunk, 14), neck, hip, sh, el, ha: polar(el, d.fore, l.fore ?? 30), kn, ft };
}

/** Offset of the far limbs for bodies lying or in plank. */
const FLAT: Pt = [3, -2];
const far = (p: Pt): Pt => shift(p, FLAT[0], FLAT[1]);

/** Standing tall on the foot (100, 196). */
const TALL = moveHalf(STAND_SIDE, 2, 0);
/** Arms locked out overhead (a little shorter than the reference so that the dumbbells stay in the box). */
const overhead = (sh: Pt): { el: Pt; ha: Pt } => ({ el: shift(sh, -5, -25), ha: shift(sh, -9, -49) });

/** Push-up position on two dumbbells: the hands are a dumbbell radius above the floor. */
const ON_DUMBBELLS: Half = { ...PLANK_SIDE, head: [34, 124], neck: [48, 128], hip: [105.5, 160], sh: [52, 130], el: [52, 160], ha: [52, 189] };

/** Bear position: hands under the shoulders, knees just off the floor, on the toes. */
const BEAR = { head: [39.5, 129.5] as Pt, neck: [52.5, 134.5] as Pt, hip: [118, 146] as Pt, sh: [54, 137] as Pt, shR: [57, 135] as Pt };

export const FULL_BODY_ANIMS: Anim[] = [
  {
    // from standing down to the push-up position and back: the hands go to the floor, the feet shoot back
    slug: 'burpee', label: 'Burpees', view: 'side', dur: 2.2, scene: FLOOR,
    poses: [side(moveHalf(STAND_SIDE, 20, 0)), side(PLANK_SIDE, FLAT)],
  },
  {
    // hinge with the bell between the legs, then the hips snap forward and the straight arms fly up to chest height
    slug: 'kettlebell-swing', label: 'Kettlebell swing', view: 'side', dur: 2, scene: FLOOR,
    props: [{ kind: 'kettlebell', at: 'haL' }],
    poses: [
      side(standing([100, 196], [106, 159], [126, 126], { trunk: 212, head: 205, upper: 62, fore: 62 }), [0, 0]),
      side({ ...TALL, el: [70.5, 64], ha: [41, 68] }, [0, 0]),
    ],
  },
  {
    // dumbbells on the shoulders at the bottom of a squat, then one drive up to straight arms overhead
    slug: 'dumbbell-thruster', label: 'Thruster haltères', view: 'side', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...SQUAT_SIDE, el: [62, 122], ha: [80, 110] }),
      side({ ...moveHalf(STAND_SIDE, -2, 0), ...overhead([96, 60]) }),
    ],
  },
  {
    // from the hinge, dumbbells in front of the knees, up to straight arms overhead (the catch on the shoulders is half-way)
    slug: 'dumbbell-clean-and-press', label: 'Épaulé-développé haltères', view: 'side', dur: 3.2, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side(standing([100, 196], [106, 159], [124, 125], { trunk: 205, upper: 88, fore: 88 })),
      side({ ...TALL, ...overhead(TALL.sh) }),
    ],
  },
  {
    // one dumbbell on the floor between the feet, then in one pull to a straight arm overhead; the other arm stays out of the way
    slug: 'dumbbell-snatch', label: 'Arraché haltère', view: 'side', dur: 3, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }],
    poses: [
      side({ ...standing([100, 196], [86, 160.5], [122, 156], { trunk: 213, head: 205, upper: 89, fore: 89 }), elR: [92, 146], haR: [98, 174] }),
      side({ ...TALL, ...overhead(TALL.sh), elR: [98, 88], haR: [84, 113] }),
    ],
  },
  {
    // the bar just above the knees in a shallow hinge, then caught on the front of the shoulders, elbows forward, knees soft
    slug: 'barbell-hang-power-clean', label: 'Épaulé barre en suspension', view: 'side', dur: 2.8, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side(standing([98, 196], [102, 158.5], [116, 122], { trunk: 235, upper: 85, fore: 85 }), [0, 0]),
      side(standing([98, 196], [92, 159], [106, 122], { trunk: 270, head: 275, upper: 150, fore: 300 }, { fore: 25 }), [0, 0]),
    ],
  },
  {
    // lying, the bell held at arm's length over the shoulder, near knee bent; then up onto the other hand, the arm still vertical
    slug: 'turkish-get-up', label: 'Turkish get-up', view: 'side', dur: 4, scene: FLOOR,
    props: [{ kind: 'kettlebell', at: 'haL' }],
    poses: [
      side({ ...LIE_FLOOR_SIDE, el: [48, 160], ha: [48, 130], elR: [79, 192], haR: [107, 194], knR: [148, 191], ftR: [186, 191] }, FLAT),
      side({
        head: [74, 120], neck: [81, 132], hip: [108, 190], sh: [83.5, 137.5], el: [88, 108], ha: [92, 78.5],
        elR: [78, 165], haR: [70, 193], kn: LIE_FLOOR_SIDE.kn, ft: LIE_FLOOR_SIDE.ft, knR: [148, 191], ftR: [186, 191],
      }, FLAT),
    ],
  },
  {
    // push-up position on two dumbbells: the near one is rowed to the hip, the far arm holds the plank
    slug: 'renegade-row', label: 'Rowing renegade', view: 'side', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...ON_DUMBBELLS, haR: [56, 189] }, FLAT),
      side({ ...ON_DUMBBELLS, el: [81.5, 124], ha: [76.5, 151.5], elR: far(ON_DUMBBELLS.el), haR: [56, 189] }, FLAT),
    ],
  },
  {
    // on hands and toes, knees just off the floor, back flat: a hand and the opposite foot step forward together, then the other pair
    slug: 'bear-crawl', label: 'Marche de l’ours', view: 'side', dur: 1.8, scene: FLOOR,
    poses: [
      side({ ...BEAR, el: [47, 166.5], ha: [40, 196], elR: [62.5, 165.5], haR: [68, 196], kn: [122, 184], ft: [158, 194], knR: [104, 181], ftR: [140, 193] }),
      side({ ...BEAR, el: [60, 166.5], ha: [66, 196], elR: [50.5, 165.5], haR: [44, 196], kn: [106, 183], ft: [142, 194], knR: [120, 182], ftR: [156, 193] }),
    ],
  },
];
