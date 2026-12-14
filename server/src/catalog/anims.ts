/**
 * Slugs of the animated figures of client/src/anim/catalog.ts, in the same order: the legacy set, then one
 * section per client set file (client/src/anim/sets/*.ts), in the order of ANIM_SETS. A client test checks the two lists match:
 * add each new slug under its group, in the order of its set file.
 */
export const KNOWN_ANIMS: readonly string[] = [
  'pullup',
  'negative-pullup',
  'chinup',
  'leg-raise',
  'dip',
  'shoulder-press',
  'lateral-raise',
  'reverse-fly',
  'chest-row',
  'inverted-row',
  'standing-curl',
  'row',
  'incline-curl',
  'incline-press',
  'plank',
  'ab-wheel',
  'hammer-curl',
  'triceps-extension',
  'deficit-pushup',
  'long-plank',
  'bulgarian-split-squat',
  'rdl',
  'goblet-squat',
  'calf-raise',
  // chest
  'barbell-bench-press',
  // back
  // shoulders
  // biceps
  // triceps
  'cable-pushdown',
  // forearms
  // core
  // quadriceps
  // hamstrings
  // glutes
  // calves
  // full-body
];
