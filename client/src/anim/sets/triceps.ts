/** Figures of the triceps exercises (server/src/catalog/entries/triceps.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, side, type Anim } from '../core';
import { STAND_SIDE } from '../poses';
import { CABLE_L_HIGH, CABLE_TOWER_L } from '../scenes';

/** Standing close to the tower on the left, elbows pinned to the sides. */
const atTower = moveHalf(STAND_SIDE, -40, 0);

export const TRICEPS_ANIMS: Anim[] = [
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
];
