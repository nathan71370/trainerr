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
import { REFORMER, REFORMER_BOX_H, REFORMER_DECK_Y, REFORMER_FOOTBAR, REFORMER_REST_INSET, carriage, footbarToe, reformerBox, strap } from '../scenes';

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

/*
 * ---------- lying in the straps: the head on the headrest at the riser end, the straps come from behind the head ----------
 * Pressing a strap away from the risers (legs out, arms down) draws the carriage towards them: the hips travel right.
 */

/** Arms long on the carriage beside the body, from the shoulder towards the feet. */
const armsDown = (sh: Pt) => ({ el: [sh[0] - 30, LIE_Y + 1] as Pt, ha: [sh[0] - 60, LIE_Y + 1] as Pt });
/** Straight arms leaving the shoulder in direction `deg` (180 = along the body towards the feet, 270 = up to the ceiling). */
const arms = (sh: Pt, deg: number) => { const el = polar(sh, deg, 30); return { el, ha: polar(el, deg, 30) }; };
/** Straight legs leaving the hip in direction `deg` (180 = flat towards the footbar, 270 = up to the ceiling). */
const legs = (hip: Pt, deg: number) => { const kn = polar(hip, deg, 40); return { kn, ft: polar(kn, deg, 38) }; };
/** Legs in tabletop: the thighs up to the ceiling, the shins level, towards the footbar. */
const tabletop = (hip: Pt) => ({ kn: [hip[0], hip[1] - 40] as Pt, ft: [hip[0] - 38, hip[1] - 40] as Pt });
/**
 * Head and shoulders curled off the carriage (the hundred, coordination). The trunk is one straight line, so it lifts only
 * 6° (the lower back stays down); the chin drops towards the chest and the head shows the curl.
 */
const curled = (hip: Pt) => trunk(hip, 354, 305);
/** Lying, arms long on the carriage, the legs long and together in the straps in direction `deg`. */
function legsLong(hipX: number, deg: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  return side({ ...t, ...armsDown(t.sh), ...legs(hip, deg) });
}

/* frog: the feet in the straps, heels together, knees bent and open; the legs press out long on a diagonal */
function frogBent(hipX: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  // the heels in front of the hips, a little above them; the knees open (near one low, far one high: see footworkOpen)
  const ft = polar(hip, 215, 48);
  return side({ ...t, ...armsDown(t.sh), kn: scaledKnee(hip, ft, 0.8), knR: shift(scaledKnee(hip, ft, 1.15), 4, -3), ft });
}
const frogIn = frogBent(78);
const frogOut = legsLong(96, 212);

/* leg circles: legs long in the straps, up to the ceiling together, then open and lowered (the circle seen from the side) */
/** The legs open as they come down: seen a little from above, the near leg shows lower and shorter, the far one higher. */
function legCircleLow(hipX: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  const near = polar(hip, 212, 34);
  const far = polar(hip, 226, 34);
  return side({ ...t, ...armsDown(t.sh), kn: near, ft: polar(near, 212, 33), knR: far, ftR: polar(far, 226, 33) });
}
const circleUp = legsLong(74, 258);
const circleLow = legCircleLow(94);

/* leg lowers: legs long and together, from straight up down to a low diagonal and back */
const lowersUp = legsLong(76, 268);
const lowersDown = legsLong(98, 205);

/*
 * short spine: from the legs long on a diagonal, the legs go overhead and the spine rolls up until the hips are over the
 * shoulders, the legs level over the face; the strap slackens and the carriage comes home.
 */
const spineOut = legsLong(84, 225);
/** The shoulders stay on the carriage against the rests; the trunk rises from them at 250° (hips over the shoulders). */
const SPINE_NECK: Pt = [120, LIE_Y];
function shortSpineUp(): Pose {
  const hip = polar(SPINE_NECK, 250, 64);
  const sh = polar(SPINE_NECK, 250, 6);
  const kn = polar(hip, 8, 40);
  return side({ hip, neck: SPINE_NECK, head: polar(SPINE_NECK, 340, 14), sh, ...armsDown(sh), kn, ft: polar(kn, 8, 38) });
}
const spineUp = shortSpineUp();

/* the hundred: head and shoulders up, legs long on a diagonal, the straight arms pump a hand's width up and down by the hips */
function hundred(hipX: number, armDeg: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = curled(hip);
  return side({ ...t, ...arms(t.sh, armDeg), ...legs(hip, 215) });
}
const hundredUp = hundred(80, 196);
const hundredDown = hundred(83, 182);

/*
 * coordination: from lying with the legs in tabletop and the elbows bent (upper arms on the carriage, forearms up), curl up,
 * press the arms long by the hips and shoot the legs out on a diagonal; then fold back.
 */
function coordinationIn(hipX: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  const el: Pt = [t.sh[0] - 30, LIE_Y + 1];
  return side({ ...t, el, ha: [el[0], LIE_Y + 1 - 30], ...tabletop(hip) });
}
function coordinationOut(hipX: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = curled(hip);
  return side({ ...t, ...arms(t.sh, 184), ...legs(hip, 205) });
}
const coordIn = coordinationIn(74);
const coordOut = coordinationOut(92);

/* supine arm pulls: legs in tabletop, the straight arms from the ceiling down to the carriage beside the hips */
function armPull(hipX: number, down: boolean): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  // down: the hands by the hips, just off the carriage (they hold the straps' handles)
  return side({ ...t, ...arms(t.sh, down ? 186 : 270), ...tabletop(hip) });
}
const pullUp = armPull(72, false);
const pullDown = armPull(88, true);

/* supine arm circles: legs in tabletop, the straight arms reach overhead towards the risers, then sweep round to the hips */
function armCircle(hipX: number, armDeg: number): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = trunk(hip, 0, 335);
  return side({ ...t, ...arms(t.sh, armDeg), ...tabletop(hip) });
}
const circleOverhead = armCircle(66, 300);
const circleHips = armCircle(84, 184);

export const PILATES_ANIMS: Anim[] = [
  {
    slug: 'reformer-footwork-heels', label: 'Footwork talons', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [heelsBent, heelsLong],
    // the heel on the bar, the toes up
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('heel') }],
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
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('ball') }],
    parts: carriage(...ride(toesBent, toesLong)),
  },
  {
    slug: 'reformer-footwork-v', label: 'Footwork en V Pilates', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [vBent, vLong],
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('ball') }],
    parts: carriage(...ride(vBent, vLong)),
  },
  {
    slug: 'reformer-footwork-wide', label: 'Footwork pieds écartés', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [wideBent, wideLong],
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('heel') }],
    parts: carriage(...ride(wideBent, wideLong)),
  },
  {
    slug: 'reformer-footwork-single-leg', label: 'Footwork sur une jambe', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [singleBent, singleLong],
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('heel') }],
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
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('ball') }],
    parts: carriage(...ride(bridgeDown, bridgeDown)),
  },
  {
    slug: 'reformer-single-leg-bridge', label: 'Pont sur une jambe au reformer', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [singleBridgeDown, singleBridgeUp],
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('ball') }],
    parts: carriage(...ride(singleBridgeDown, singleBridgeDown)),
  },
  {
    slug: 'reformer-frog', label: 'Grenouille', view: 'side', dur: 2.8, scene: REFORMER,
    poses: [frogIn, frogOut],
    parts: [...carriage(...ride(frogIn, frogOut)), strap('ftL'), strap('ftR')],
  },
  {
    slug: 'reformer-leg-circles', label: 'Cercles de jambes dans les sangles', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [circleUp, circleLow],
    parts: [...carriage(...ride(circleUp, circleLow)), strap('ftL'), strap('ftR')],
  },
  {
    slug: 'reformer-leg-lowers', label: 'Descentes de jambes dans les sangles', view: 'side', dur: 3, scene: REFORMER,
    poses: [lowersUp, lowersDown],
    parts: [...carriage(...ride(lowersUp, lowersDown)), strap('ftL'), strap('ftR')],
  },
  {
    slug: 'reformer-short-spine', label: 'Short spine', view: 'side', dur: 4, scene: REFORMER,
    poses: [spineOut, spineUp],
    // the shoulders stay against the rests while the hips roll up: the carriage follows the neck, not the hips
    parts: [...carriage(spineOut.neck[0] + REFORMER_REST_INSET, SPINE_NECK[0] + REFORMER_REST_INSET), strap('ftL'), strap('ftR')],
  },
  {
    slug: 'reformer-hundred', label: 'Le hundred', view: 'side', dur: 1, scene: REFORMER,
    poses: [hundredUp, hundredDown],
    parts: [...carriage(...ride(hundredUp, hundredDown)), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-coordination', label: 'Coordination', view: 'side', dur: 3, scene: REFORMER,
    poses: [coordIn, coordOut],
    parts: [...carriage(...ride(coordIn, coordOut)), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-supine-arm-pulls', label: 'Tirage des bras allongé', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [pullUp, pullDown],
    parts: [...carriage(...ride(pullUp, pullDown)), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-supine-arm-circles', label: 'Cercles de bras allongé', view: 'side', dur: 3, scene: REFORMER,
    poses: [circleOverhead, circleHips],
    parts: [...carriage(...ride(circleOverhead, circleHips)), strap('haL'), strap('haR')],
  },
];
