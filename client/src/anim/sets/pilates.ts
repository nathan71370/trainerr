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
import { polar, shift, side, type Anim, type Pose, type Pt } from '../core';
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

/* ---------- footwork, the other foot positions: same body as the heels, the feet and the knees change ---------- */

/** A pointed foot: from the ball of the foot on the bar, the toes past it, down over the far side of the bar. */
const TOES_OVER: Pt = [10, 153];
/**
 * The knee of a leg bent off the picture plane, scaled from the knee of the same leg bent in the plane: `k` < 1 brings it
 * nearer the hip-to-foot line (it turns towards the viewer: the thigh and the shin look shorter), `k` > 1 takes it further.
 */
function scaledKnee(hip: Pt, ft: Pt, k: number): Pt {
  const up = bend(hip, ft, 40, 38, [hip[0] - 20, 0]);
  const t = ((hip[0] - ft[0]) * (up[0] - ft[0]) + (hip[1] - ft[1]) * (up[1] - ft[1])) / ((hip[0] - ft[0]) ** 2 + (hip[1] - ft[1]) ** 2);
  const on: Pt = [ft[0] + (hip[0] - ft[0]) * t, ft[1] + (hip[1] - ft[1]) * t];
  return [Math.round((on[0] + (up[0] - on[0]) * k) * 2) / 2, Math.round((on[1] + (up[1] - on[1]) * k) * 2) / 2];
}
/**
 * Footwork with the legs turned out (Pilates V, wide second). Seen a little from above, as every side figure is, the near
 * knee opens towards the viewer and shows low (`near` < 1), the far one opens away and shows high (`far` > 1): the
 * diamond between the two legs says "knees apart" at a glance. Legs long, the two knees meet again.
 */
function footworkOpen(hipX: number, near: number, far: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  const kn = scaledKnee(hip, REFORMER_FOOTBAR, near);
  const knR = shift(scaledKnee(hip, REFORMER_FOOTBAR, far), 4, -3);
  return side({ ...t, el: [t.sh[0] - 30, LIE_Y + 1], ha: [t.sh[0] - 60, LIE_Y + 1], kn, knR, ft: REFORMER_FOOTBAR });
}
// toes: the body of the heels figure, the foot prop makes the difference (pointed, over the bar)
const toesBent = footworkHeels(66);
const toesLong = footworkHeels(96);
const vBent = footworkOpen(62, 0.75, 1.2);
const vLong = footworkOpen(96, 0.75, 1.2);
const wideBent = footworkOpen(60, 0.65, 1.25);
const wideLong = footworkOpen(96, 0.65, 1.25);

/* ---------- single-leg footwork: one heel on the bar, the other leg in tabletop over the hip ---------- */

function footworkSingle(hipX: number): Pose {
  const p = footworkHeels(hipX);
  const knR: Pt = [hipX - 2, LIE_Y - 40];
  return { ...p, knR, ftR: [knR[0] - 38, knR[1]] };
}
const singleBent = footworkSingle(64);
const singleLong = footworkSingle(96);

/* ---------- calf raises: legs long, the balls of the feet on the bar, the heels drop under it then rise ---------- */

/** Length of the foot, heel to ball (the foot prop of the heels figure). */
const FOOT = 14;
/** Legs straight, the ball of the foot on the bar, the heel at `deg` around it (90 = straight under the bar). */
function calfRaise(deg: number): Pose {
  const ft = polar(REFORMER_FOOTBAR, deg, FOOT);
  const dy = LIE_Y - ft[1];
  const hip: Pt = [Math.round((ft[0] + Math.sqrt((40 + 38) ** 2 - dy * dy)) * 2) / 2, LIE_Y];
  const t = trunk(hip, 0, 335);
  const kn = polar(hip, (Math.atan2(ft[1] - hip[1], ft[0] - hip[0]) * 180) / Math.PI, 40);
  return side({ ...t, el: [t.sh[0] - 30, LIE_Y + 1], ha: [t.sh[0] - 60, LIE_Y + 1], kn, ft });
}
const calfLow = calfRaise(100);
const calfHigh = calfRaise(55);

/* ---------- bridges: shoulders on the carriage, feet on the bar, the hips roll up; the carriage stays still ---------- */

/** The neck stays where the footwork puts it, the shoulders against the rests; the trunk rises `deg` degrees from it. */
const BRIDGE_NECK: Pt = [128, LIE_Y];
function bridge(deg: number): Pose {
  const hip = polar(BRIDGE_NECK, 180 + deg, 64);
  const sh = polar(hip, deg, 58);
  const kn = bend(hip, REFORMER_FOOTBAR, 40, 38, [hip[0] - 10, 0]);
  return side({ hip, neck: BRIDGE_NECK, head: polar(BRIDGE_NECK, 340, 14), sh, el: [sh[0] - 30, LIE_Y + 1], ha: [sh[0] - 60, LIE_Y + 1], kn, ft: REFORMER_FOOTBAR });
}
const bridgeDown = bridge(0);
const bridgeUp = bridge(30);
/** The other leg straight up to the ceiling, from the hip. */
function bridgeSingle(deg: number): Pose {
  const p = bridge(deg);
  const knR = polar(p.hip, 265, 40);
  return { ...p, knR, ftR: polar(knR, 265, 38) };
}
const singleBridgeDown = bridgeSingle(0);
const singleBridgeUp = bridgeSingle(30);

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
  {
    slug: 'reformer-footwork-toes', label: 'Footwork pointes de pieds', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [toesBent, toesLong],
    // the ball of the foot on the bar, the toes over it, the heel high
    props: [{ kind: 'foot', at: 'ftL', toe: TOES_OVER }],
    parts: carriage(...ride(toesBent, toesLong)),
  },
  {
    slug: 'reformer-footwork-v', label: 'Footwork en V Pilates', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [vBent, vLong],
    props: [{ kind: 'foot', at: 'ftL', toe: TOES_OVER }],
    parts: carriage(...ride(vBent, vLong)),
  },
  {
    slug: 'reformer-footwork-wide', label: 'Footwork pieds écartés', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [wideBent, wideLong],
    props: [{ kind: 'foot', at: 'ftL', toe: [15, 131] }],
    parts: carriage(...ride(wideBent, wideLong)),
  },
  {
    slug: 'reformer-footwork-single-leg', label: 'Footwork sur une jambe', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [singleBent, singleLong],
    props: [{ kind: 'foot', at: 'ftL', toe: [15, 131] }],
    parts: carriage(...ride(singleBent, singleLong)),
  },
  {
    slug: 'reformer-calf-raises', label: 'Montées de mollets au reformer', view: 'side', dur: 2, scene: REFORMER,
    poses: [calfLow, calfHigh],
    // the heel turns around the ball of the foot, which stays on the bar
    props: [{ kind: 'foot', at: 'ftL', toe: REFORMER_FOOTBAR }],
    parts: carriage(...ride(calfLow, calfHigh)),
  },
  {
    slug: 'reformer-bridge', label: 'Pont sur la barre du reformer', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [bridgeDown, bridgeUp],
    props: [{ kind: 'foot', at: 'ftL', toe: TOES_OVER }],
    parts: carriage(...ride(bridgeDown, bridgeDown)),
  },
  {
    slug: 'reformer-single-leg-bridge', label: 'Pont sur une jambe au reformer', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [singleBridgeDown, singleBridgeUp],
    props: [{ kind: 'foot', at: 'ftL', toe: TOES_OVER }],
    parts: carriage(...ride(singleBridgeDown, singleBridgeDown)),
  },
];
