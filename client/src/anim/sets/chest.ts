/** Figures of the chest exercises (server/src/catalog/entries/chest.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { side, type Anim } from '../core';
import { LIE_BENCH_SIDE } from '../poses';
import { BENCH } from '../scenes';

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
];
