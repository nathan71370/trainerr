/**
 * Figures of the Pilates exercises on a reformer (server/src/catalog/entries/pilates.ts); slug = the catalogue slug.
 * Helpers: core.ts, poses.ts (bend), scenes.ts (REFORMER and its part helpers).
 *
 * How a reformer figure is built (copy one of the figures below):
 * - scene: REFORMER (footbar at the left, risers at the right); view 'side'.
 * - the body: two poses at the two ends of the movement. Lying on the carriage, the joints are at LIE_Y, the head at the
 *   riser end; on the box, at BOX_Y. Fixed ends first (feet on the footbar, hands on a strap), then `bend` for the knees
 *   and the elbows, so that every segment keeps its reference length.
 * - the carriage goes where the body puts it: `carriage(a, b)` with a and b the head end of the carriage in each pose.
 *   It carries the body: the hips move by b - a. `ride(poseA, poseB)` gives [a, b], shoulders against the rests.
 * - the box rides on the carriage with the same a and b: `reformerBox(a, b, 'long' | 'short')`.
 * - straps: `strap('haL')`, `strap('haR')` (or a foot) run from the risers to the hand.
 * Then shoot it with the figure-sheet harness and look at it at 44 px (.superpowers/sdd/2026-12-26-pilates-reformer/tools).
 */
import { polar, side, type Anim, type Pose, type Pt } from '../core';
import { bend } from '../poses';
import { REFORMER, REFORMER_BOX_H, REFORMER_DECK_Y, REFORMER_FOOTBAR, REFORMER_REST_INSET, carriage, reformerBox, strap } from '../scenes';

/** Height of the joints of a body lying on the carriage (the limbs are 7 px thick). */
const LIE_Y = REFORMER_DECK_Y - 4;
/** Height of the joints of a body lying on the box. */
const BOX_Y = REFORMER_DECK_Y - REFORMER_BOX_H - 4;
/**
 * Where the carriage is in the two poses, for carriage(...) and reformerBox(...): in pose A its shoulder rests just over the
 * shoulders, in pose B moved by as much as the hips (the carriage carries them).
 */
const ride = (a: Pose, b: Pose): [number, number] => [a.neck[0] + REFORMER_REST_INSET, a.neck[0] + REFORMER_REST_INSET + b.hip[0] - a.hip[0]];

/** Head, neck and shoulder of a trunk leaving `hip` in direction `deg` (0 = flat, head towards the risers; 350 = chest lifted 10°). */
function trunk(hip: Pt, deg: number, headDeg = deg) {
  const neck = polar(hip, deg, 64);
  return { hip, neck, head: polar(neck, headDeg, 14), sh: polar(hip, deg, 58) };
}

/* ---------- footwork, heels: on the back, heels on the footbar, the legs push the carriage away ---------- */

/** On the back on the carriage, heels on the footbar, arms long on the carriage, the hip at x = hipX. */
function footworkHeels(hipX: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  // the knee rises above the hip-to-heel line
  const kn = bend(hip, REFORMER_FOOTBAR, 40, 38, [hipX - 20, 0]);
  return side({ ...t, el: [t.sh[0] - 30, LIE_Y + 1], ha: [t.sh[0] - 60, LIE_Y + 1], kn, ft: REFORMER_FOOTBAR });
}
const heelsBent = footworkHeels(64);
const heelsLong = footworkHeels(96);

/* ---------- pulling straps: face down on the long box, the straight arms sweep from forward to the hips ---------- */

/** The arms reach out beside the frame, a little towards the viewer: 25 px a segment instead of 30 (the reformer is drawn short). */
const REACH = 25;
/** Face down on the box, legs long and lifted 10° (clear of the footbar), the trunk lifted `lift` degrees, the straight arms in direction `armDeg`. */
function pullingStraps(hipX: number, lift: number, armDeg: number): Pose {
  const hip: Pt = [hipX, BOX_Y];
  const t = trunk(hip, 360 - lift, 345 - lift);
  const el = polar(t.sh, armDeg, REACH);
  const kn = polar(hip, 190, 40);
  return side({ ...t, el, ha: polar(el, armDeg, REACH), kn, ft: polar(kn, 190, 38) });
}
const strapsForward = pullingStraps(80, 0, 30);
const strapsBack = pullingStraps(94, 8, 183);

export const PILATES_ANIMS: Anim[] = [
  {
    slug: 'reformer-footwork-heels', label: 'Footwork talons', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [heelsBent, heelsLong],
    // the heel on the bar, the toes up
    props: [{ kind: 'foot', at: 'ftL', toe: [15, 131] }],
    parts: carriage(...ride(heelsBent, heelsLong)),
  },
  {
    slug: 'reformer-pulling-straps', label: 'Pulling straps', view: 'side', dur: 2.8, scene: REFORMER,
    poses: [strapsForward, strapsBack],
    parts: [
      ...carriage(...ride(strapsForward, strapsBack)),
      ...reformerBox(...ride(strapsForward, strapsBack), 'long'),
      strap('haL'),
      strap('haR'),
    ],
  },
];
