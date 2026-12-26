/**
 * Animated figures: the public entry. The model and the helpers live in core.ts, the static scenes in
 * scenes.ts, the base poses in poses.ts, and the figures themselves in sets/ (one file per muscle group, then one for Pilates and one for cardio).
 */
import type { Anim } from './core';
import { LEGACY_ANIMS } from './sets/legacy';
import { CHEST_ANIMS } from './sets/chest';
import { BACK_ANIMS } from './sets/back';
import { SHOULDERS_ANIMS } from './sets/shoulders';
import { BICEPS_ANIMS } from './sets/biceps';
import { TRICEPS_ANIMS } from './sets/triceps';
import { FOREARMS_ANIMS } from './sets/forearms';
import { CORE_ANIMS } from './sets/core';
import { QUADRICEPS_ANIMS } from './sets/quadriceps';
import { HAMSTRINGS_ANIMS } from './sets/hamstrings';
import { GLUTES_ANIMS } from './sets/glutes';
import { CALVES_ANIMS } from './sets/calves';
import { FULL_BODY_ANIMS } from './sets/full-body';
import { PILATES_ANIMS } from './sets/pilates';
import { CARDIO_ANIMS } from './sets/cardio';

export { FAR_SEGMENTS, JOINTS, SEGMENTS, pointsOf } from './core';
export type { Anchor, Anim, Joint, Part, Pose, Prop, Pt, SceneEl } from './core';

/** The sets, in the order of the catalogue entries (server/src/catalog/index.ts); KNOWN_ANIMS (server/src/catalog/anims.ts) follows the same order. */
export const ANIM_SETS: Record<string, Anim[]> = {
  legacy: LEGACY_ANIMS,
  chest: CHEST_ANIMS,
  back: BACK_ANIMS,
  shoulders: SHOULDERS_ANIMS,
  biceps: BICEPS_ANIMS,
  triceps: TRICEPS_ANIMS,
  forearms: FOREARMS_ANIMS,
  core: CORE_ANIMS,
  quadriceps: QUADRICEPS_ANIMS,
  hamstrings: HAMSTRINGS_ANIMS,
  glutes: GLUTES_ANIMS,
  calves: CALVES_ANIMS,
  'full-body': FULL_BODY_ANIMS,
  pilates: PILATES_ANIMS,
  cardio: CARDIO_ANIMS,
};

export const ANIM_LIST: Anim[] = Object.values(ANIM_SETS).flat();

export const ANIMS: Record<string, Anim> = Object.fromEntries(ANIM_LIST.map((a) => [a.slug, a]));
