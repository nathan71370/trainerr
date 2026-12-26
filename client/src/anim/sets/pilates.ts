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
import { PROPORTIONS, polar, shift, side, type Anim, type Part, type Pose, type Prop, type Pt } from '../core';
import { bend } from '../poses';
import { REFORMER, REFORMER_BOX_H, REFORMER_DECK_Y, REFORMER_FOOTBAR, REFORMER_REST_INSET, carriage, footbarToe, reformerBox, strap } from '../scenes';

/** Lengths of the thigh and the shin of the figure (side view). */
const { thigh: THIGH, shin: SHIN } = PROPORTIONS.side;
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
  const kn = bend(hip, REFORMER_FOOTBAR, THIGH, SHIN, [hipX - 20, 0]);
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
  const kn = polar(hip, 190, THIGH);
  return side({ ...t, el, ha: polar(el, armDeg, REACH), kn, ft: polar(kn, 190, SHIN) });
}
const strapsForward = pullingStraps(80, 0, 30);
const strapsBack = pullingStraps(94, 8, 183);

/* ---------- footwork, the other foot positions: same body as the heels, the feet and the knees change ---------- */

/**
 * The knee of a leg bent off the picture plane, scaled from the knee of the same leg bent in the plane: `k` < 1 brings it
 * nearer the hip-to-foot line (it turns towards the viewer: the thigh and the shin look shorter), `k` > 1 takes it further.
 */
function scaledKnee(hip: Pt, ft: Pt, k: number): Pt {
  const up = bend(hip, ft, THIGH, SHIN, [hip[0] - 20, 0]);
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
  const knR: Pt = [hipX - 2, LIE_Y - THIGH];
  return { ...p, knR, ftR: [knR[0] - SHIN, knR[1]] };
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
  const hip: Pt = [Math.round((ft[0] + Math.sqrt((THIGH + SHIN) ** 2 - dy * dy)) * 2) / 2, LIE_Y];
  const t = trunk(hip, 0, 335);
  const kn = polar(hip, (Math.atan2(ft[1] - hip[1], ft[0] - hip[0]) * 180) / Math.PI, THIGH);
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
  const kn = bend(hip, REFORMER_FOOTBAR, THIGH, SHIN, [hip[0] - 10, 0]);
  return side({ hip, neck: BRIDGE_NECK, head: polar(BRIDGE_NECK, 340, 14), sh, el: [sh[0] - 30, LIE_Y + 1], ha: [sh[0] - 60, LIE_Y + 1], kn, ft: REFORMER_FOOTBAR });
}
const bridgeDown = bridge(0);
const bridgeUp = bridge(30);
/** The other leg straight up to the ceiling, from the hip. */
function bridgeSingle(deg: number): Pose {
  const p = bridge(deg);
  const knR = polar(p.hip, 265, THIGH);
  return { ...p, knR, ftR: polar(knR, 265, SHIN) };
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
const legs = (hip: Pt, deg: number) => { const kn = polar(hip, deg, THIGH); return { kn, ft: polar(kn, deg, SHIN) }; };
/** Legs in tabletop: the thighs up to the ceiling, the shins level, towards the footbar. */
const tabletop = (hip: Pt) => ({ kn: [hip[0], hip[1] - THIGH] as Pt, ft: [hip[0] - SHIN, hip[1] - THIGH] as Pt });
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
  const kn = polar(hip, 8, THIGH);
  return side({ hip, neck: SPINE_NECK, head: polar(SPINE_NECK, 340, 14), sh, ...armsDown(sh), kn, ft: polar(kn, 8, SHIN) });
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

/*
 * ---------- sitting and kneeling: the body upright on the carriage, the straps from the risers ----------
 * The figure faces the footbar (face -1, the risers and the straps behind it) or the risers (face 1, the straps in front).
 * Pulling a strap away from the risers draws the carriage towards them: in pose B the carriage and the whole body sit
 * a little further right.
 */

type Face = -1 | 1;
const { upperArm: UPPER_ARM, forearm: FOREARM } = PROPORTIONS.side;
/** Height of the hip of a body sitting on the carriage, and of the knee of a body kneeling on it. */
const SIT_Y = REFORMER_DECK_Y - 4;
/** The head end of the carriage at rest on its stopper (where the footwork starts). */
const HOME = heelsBent.neck[0] + REFORMER_REST_INSET;
/** Length of the carriage drawn by carriage() (scenes.ts): its foot end is this far left of its head end. */
const CARRIAGE_LEN = 96;

/** An upright trunk on `hip`, leaning `lean` degrees towards the way it faces, the head a little forward. */
const upright = (hip: Pt, face: Face, lean = 0) => trunk(hip, 270 + face * lean, 270 + face * (lean + 8));
/** Fists at the sternum: the elbows low and back, the forearms forward; turns with the trunk (`deg`: its direction). */
function fistsAtChest(sh: Pt, deg: number, face: Face) {
  const el = polar(sh, deg - face * 161, 24);
  return { el, ha: polar(el, deg + face * 72, 23) };
}
/** Sitting cross-legged, seen from the side: the knee forward and a little up, the shin folded back under it to the deck. */
const crossLegged = (hip: Pt, face: Face) => ({ kn: [hip[0] + face * 34, hip[1] - 12] as Pt, ft: [hip[0] + face * 6, hip[1]] as Pt });
/** Kneeling upright, the knee on the deck at x = kneeX, the shin back along the deck behind the way the body faces. */
function kneeling(kneeX: number, face: Face) {
  return { hip: [kneeX, SIT_Y - THIGH] as Pt, kn: [kneeX, SIT_Y] as Pt, ft: [kneeX - face * SHIN, SIT_Y] as Pt };
}
/** Legs reaching from the hip to the foot at `ft`, the knees bent upwards as much as the distance needs. */
const legsTo = (hip: Pt, ft: Pt) => ({ kn: bend(hip, ft, THIGH, SHIN, [hip[0], 0]), ft });

/* rowing front: cross-legged, back to the risers; the fists leave the sternum and press forward and up */
function rowingFront(a: number, pressed: boolean): Pose {
  const hip: Pt = [a - 36, SIT_Y];
  const t = upright(hip, -1);
  return side({ ...t, ...(pressed ? arms(t.sh, 195) : fistsAtChest(t.sh, 270, -1)), ...crossLegged(hip, -1) });
}

/* rowing back: facing the risers, legs long between the shoulder rests, fists at the sternum; the back rolls down into a C */
function rowingBack(a: number, rolled: boolean): Pose {
  const hip: Pt = [a - 92, SIT_Y];
  const deg = rolled ? 242 : 270;
  const t = rolled ? trunk(hip, deg, 300) : upright(hip, 1);
  return side({ ...t, ...fistsAtChest(t.sh, deg, 1), ...legsTo(hip, [a - REFORMER_REST_INSET + 4, SIT_Y - 2]) });
}

/* chest expansion: kneeling, facing the risers; the straight arms sweep from in front to behind the hips */
function chestExpansion(a: number, armDeg: number): Pose {
  const k = kneeling(a - 32, 1);
  const t = upright(k.hip, 1);
  return side({ ...t, ...arms(t.sh, armDeg), kn: k.kn, ft: k.ft });
}

/* biceps curl: cross-legged, facing the risers, the arms forward at shoulder height; the hands curl to the temples */
function bicepsCurl(a: number, curled: boolean): Pose {
  const hip: Pt = [a - 80, SIT_Y];
  const t = upright(hip, 1);
  const el = polar(t.sh, 4, UPPER_ARM);
  return side({ ...t, el, ha: polar(el, curled ? 248 : 4, FOREARM), ...crossLegged(hip, 1) });
}

/* triceps press: kneeling, back to the risers, the elbows up beside the head; the forearms open from behind the head */
function tricepsPress(a: number, extended: boolean): Pose {
  const k = kneeling(a - 70, -1);
  const t = upright(k.hip, -1);
  // the elbow in front of the face; the hand behind the head, where it shows past the back of the head
  const el = polar(t.sh, 225, UPPER_ARM);
  return side({ ...t, el, ha: polar(el, extended ? 225 : 18, FOREARM), kn: k.kn, ft: k.ft });
}

/*
 * hug a tree: sitting, back to the risers, legs long towards the footbar (knees soft: the carriage is drawn short);
 * the arms, wide open just behind the shoulders, close round in front of the chest. Out of the picture plane they look short.
 */
function hugATree(a: number, closed: boolean): Pose {
  const hip: Pt = [a - 34, SIT_Y];
  const t = upright(hip, -1);
  const el = shift(t.sh, closed ? -20 : 18, closed ? 8 : 5);
  return side({ ...t, el, ha: closed ? shift(el, -17, -3) : shift(el, 18, 0), ...legsTo(hip, [a - CARRIAGE_LEN, SIT_Y]) });
}

/*
 * side arm pull: kneeling sideways on the carriage, facing the viewer (view 'front': the body seen from the front, the
 * machine still from the side). The strap comes across the front of the body from the risers to the far hand, which
 * starts by the opposite hip and pulls up and out, away from the risers, to a little above the shoulder; the other hand
 * behind the head. The shins point away from the viewer and hide behind the thighs.
 */
const { trunk: TRUNK_F, thigh: THIGH_F, shin: SHIN_F, upperArm: UPPER_ARM_F, forearm: FOREARM_F } = PROPORTIONS.front;
function sideArmPull(a: number, lifted: boolean): Pose {
  const x = a - 52;
  const kn: Pt = [x - 8, SIT_Y];
  const knR: Pt = [x + 8, SIT_Y];
  const hip: Pt = [x, Math.round((SIT_Y - Math.sqrt(THIGH_F ** 2 - 8 ** 2)) * 2) / 2];
  const neck: Pt = [x, hip[1] - TRUNK_F];
  const shL: Pt = [x - 21, neck[1] + 6];
  const shR: Pt = [x + 21, neck[1] + 6];
  // the strap hand: by the opposite hip, then up and out past the shoulder
  const haL = lifted ? polar(shL, 200, UPPER_ARM_F + FOREARM_F) : ([x + 8, hip[1] - 8] as Pt);
  const elL = lifted ? polar(shL, 200, UPPER_ARM_F) : bend(shL, haL, UPPER_ARM_F, FOREARM_F, [shL[0] - 10, shL[1] + 40]);
  // the other hand behind the head, the elbow up and out
  const haR: Pt = [x + 7, neck[1] - 16];
  const elR = bend(shR, haR, UPPER_ARM_F, FOREARM_F, [shR[0] + 40, shR[1] - 30]);
  return {
    head: [x, neck[1] - 14], neck, hip, shL, elL, haL, shR, elR, haR,
    knL: kn, ftL: shift(kn, -2, -(SHIN_F / 2 + 1)), knR, ftR: shift(knR, 2, -(SHIN_F / 2 + 1)),
  };
}
/** The strap of the side arm pull crosses in front of the body. */
const crossingStrap = Object.assign(strap('haL'), { front: true });

/*
 * stomach massage: sitting on the front edge of the carriage, facing the footbar, the balls of the feet on the bar; the legs
 * push the carriage out and come back. Round: the back curled over the knees, the hands on the front edge of the carriage.
 * Flat: the back long and leaning back a little, the hands on the carriage behind the hips.
 */
/** The hips sit this far right of the foot end of the carriage. */
const EDGE = 12;
function stomachMassage(hipX: number, round: boolean): Pose {
  const hip: Pt = [hipX, SIT_Y];
  const t = round ? trunk(hip, 245, 190) : trunk(hip, 284, 276);
  const ha: Pt = round ? [hipX - 8, SIT_Y + 1] : [hipX + 32, SIT_Y + 1];
  const el = bend(t.sh, ha, UPPER_ARM, FOREARM, round ? [t.sh[0] + 20, t.sh[1] + 20] : [t.sh[0] + 40, t.sh[1]]);
  const { kn } = legsTo(hip, REFORMER_FOOTBAR);
  return side({ ...t, el, ha, kn, ft: REFORMER_FOOTBAR, ftR: shift(REFORMER_FOOTBAR, 1.5, -1.5) });
}
/** Hip of the stomach massage, legs long: the full leg from the bar to the hip. */
const MASSAGE_LONG = Math.round(REFORMER_FOOTBAR[0] + Math.sqrt((THIGH + SHIN) ** 2 - (SIT_Y - REFORMER_FOOTBAR[1]) ** 2) - 0.5);
const MASSAGE_BENT = MASSAGE_LONG - 24;

/*
 * mermaid: sitting sideways on the carriage, the legs folded, the near hand on the footbar. The trunk faces the viewer, so
 * the shoulders are drawn apart. The straight arm pushes the carriage out and the trunk bends sideways towards the bar,
 * the other arm over the head.
 */
function mermaid(a: number, bent: boolean): Pose {
  const hip: Pt = [a - 78, SIT_Y];
  const deg = bent ? 240 : 270;
  const t = trunk(hip, deg, bent ? 225 : 270);
  const spine = polar(hip, deg, 52);
  // the shoulders across the trunk: the near one on the footbar side
  const shL = polar(spine, deg - 90, 10);
  const shR = polar(spine, deg + 90, 10);
  const elL = bend(shL, REFORMER_FOOTBAR, UPPER_ARM, FOREARM, [shL[0], 200]);
  // cross-legged, seen from the front: the knees out to the sides, the shins crossed on the deck
  const kn: Pt = [hip[0] - 30, SIT_Y - 14];
  const knR: Pt = [hip[0] + 34, SIT_Y - 14];
  // the other arm: its hand resting on its knee, the arm hanging nearly straight (it comes a little towards the viewer:
  // 23 px a segment), then over the head
  const elR = bent ? polar(shR, 230, UPPER_ARM) : bend(shR, knR, 23, 23, [200, shR[1]]);
  const haR = bent ? polar(elR, 215, FOREARM) : knR;
  return side({ ...t, sh: shL, el: elL, ha: REFORMER_FOOTBAR, shR, elR, haR, kn, ft: [hip[0] + 3, SIT_Y], knR, ftR: [hip[0] - 3, SIT_Y - 3] });
}

/* teaser: from lying, the arms up in the straps and the legs long on a diagonal, roll up to balance in a V, arms along the legs */
function teaser(hipX: number, up: boolean): Pose {
  const hip: Pt = [hipX, LIE_Y];
  const t = up ? trunk(hip, 300, 300) : trunk(hip, 0, 335);
  return side({ ...t, ...arms(t.sh, up ? 213 : 272), ...legs(hip, up ? 226 : 218) });
}
const teaserDown = teaser(82, false);
const teaserUp = teaser(90, true);

/*
 * ---------- on the box: the long box along the carriage, against the shoulder rests; the short box across it ----------
 * Face down towards the risers (T pull, like the pulling straps), face down towards the footbar with the hands on the bar
 * (swan, hamstring curl), or sitting (backstroke on the long box, the short box series with the feet under the foot strap).
 */

/*
 * T pull: face down on the long box, the chest past its front edge, the straight arms reach forward and down towards the
 * straps, then open out to the sides into a T, the chest up. The arms leave the picture plane: reaching down they show
 * about 20 px a segment, clear of the box and of the carriage; open, seen a little from above as every side figure is,
 * the near arm reaches towards the viewer and shows low, the far one away and shows high (15 px a segment): the V says "wide".
 */
function tPull(hipX: number, lift: number, open: boolean): Pose {
  const hip: Pt = [hipX, BOX_Y];
  const t = trunk(hip, 360 - lift, 345 - lift);
  const kn = polar(hip, 190, THIGH);
  const body = { ...t, kn, ft: polar(kn, 190, SHIN) };
  if (!open) { const el = polar(t.sh, 42, 19.5); return side({ ...body, el, ha: polar(el, 42, 19.5) }); }
  const shR = shift(t.sh, 4, -3);
  const el = polar(t.sh, 150, 15);
  const elR = polar(shR, 210, 15);
  return side({ ...body, el, ha: polar(el, 150, 15), shR, elR, haR: polar(elR, 210, 15) });
}
const tReach = tPull(80, 0, false);
const tOpen = tPull(92, 12, true);
/** The T pull's carriage and box sit 10 px further from the risers than ride() puts them: the chest is past the box. */
const tRide = ride(tReach, tOpen).map((x) => x - 10) as [number, number];

/** Face down on the long box towards the footbar, the carriage at home: the front edge of the box under the ribs, the hands on the bar. */
function prone(hipX: number, deg: number, headDeg: number) {
  const hip: Pt = [hipX, BOX_Y];
  const t = trunk(hip, deg, headDeg);
  // the hands on the footbar; bent, the elbows drop beside the box, back towards the ribs
  const el = bend(t.sh, REFORMER_FOOTBAR, UPPER_ARM, FOREARM, [t.sh[0] + 10, 200]);
  return { ...t, el, ha: REFORMER_FOOTBAR };
}
/*
 * swan: face down on the long box towards the footbar, the lower ribs at its front edge, the hands on the bar; the arms
 * straighten, push the carriage away and the chest and the head rise. The legs stay long, a little lower than the box.
 */
function swan(hipX: number, lift: number): Pose {
  const t = prone(hipX, 182 + lift, 205 + lift);
  return side({ ...t, ...legs(t.hip, 10) });
}
const swanLow = swan(108, 0);
const swanHigh = swan(118, 26);

/* backstroke: sitting on the long box, back to the risers, rounded; knees to the chest and hands at the forehead, then arms and legs reach up */
function backstroke(hipX: number, reach: boolean): Pose {
  const hip: Pt = [hipX, BOX_Y];
  // the back rounded, leaning back 30°, the chin down
  const t = trunk(hip, 300, 272);
  if (reach) return side({ ...t, ...arms(t.sh, 240), ...legs(hip, 238) });
  // a ball: the knees pulled in to the chest, the feet off the box, the hands at the forehead
  const ha = shift(t.head, -8, -12);
  const kn = polar(hip, 256, THIGH);
  return side({ ...t, el: bend(t.sh, ha, UPPER_ARM, FOREARM, [t.sh[0] - 40, t.sh[1]]), ha, kn, ft: polar(kn, 140, SHIN) });
}
const backstrokeIn = backstroke(112, false);
const backstrokeOut = backstroke(128, true);

/*
 * the short box series: the short box across the carriage against the shoulder rests, sitting on it facing the footbar,
 * the feet flexed under the foot strap at the footbar end, the knees soft. Four springs: the carriage does not move.
 */
/** Where the hips sit on the short box, and where the ankles are held under the foot strap. */
const SHORT_HIP: Pt = [104, BOX_Y];
const STRAP_FT: Pt = [40, 158];
/** The foot strap, from the frame at the footbar end up over the instep (a fixed band, not one of the riser straps). */
const footStrap: Part = { kind: 'cable', from: [STRAP_FT[0] + 8, 178], to: 'ftL' };
/** The flexed foot under the strap, the toes up. */
const flexedFoot = (at: 'ftL' | 'ftR', ft: Pt): Prop => ({ kind: 'foot', at, toe: shift(ft, -3, -13) });
const shortLegs = () => legsTo(SHORT_HIP, STRAP_FT);

/* round back: the arms long in front, the pelvis tucks and the back rolls down into a C, the chin to the chest */
function shortBoxRound(rolled: boolean): Pose {
  const t = rolled ? trunk(SHORT_HIP, 310, 240) : trunk(SHORT_HIP, 266, 262);
  return side({ ...t, ...arms(t.sh, rolled ? 198 : 184), ...shortLegs() });
}

/* flat back: the hands behind the head, the elbows wide; the back hinges back in one straight line, the head in line */
function shortBoxFlat(deg: number): Pose {
  const t = trunk(SHORT_HIP, deg, deg);
  // the elbow wide, which shows forward of the face and a little up (short: it points at the viewer); the hand behind the head
  const el = polar(t.sh, deg - 50, 24);
  return side({ ...t, el, ha: polar(t.head, deg + 90, 9), ...shortLegs() });
}

/*
 * side reach: sitting sideways on the short box, the feet one in front of the other under the strap; the trunk faces the
 * viewer (the shoulders drawn apart), the arms long over the head. Up and over towards the footbar, then down sideways
 * towards the risers.
 */
const SIDE_HIP: Pt = [100, BOX_Y];
/** The near foot, under the strap in front of the far one. */
const SIDE_FT = shift(STRAP_FT, -6, -3);
function sideReach(deg: number, armDeg: number): Pose {
  const t = trunk(SIDE_HIP, deg, deg);
  const spine = polar(SIDE_HIP, deg, 52);
  const shL = polar(spine, deg - 90, 10);
  const shR = polar(spine, deg + 90, 10);
  const el = polar(shL, armDeg, UPPER_ARM);
  const elR = polar(shR, armDeg, UPPER_ARM);
  const far = legsTo(SIDE_HIP, shift(STRAP_FT, 10, -5));
  return side({ ...t, sh: shL, el, ha: polar(el, armDeg, FOREARM), shR, elR, haR: polar(elR, armDeg, FOREARM), ...legsTo(SIDE_HIP, SIDE_FT), knR: far.kn, ftR: far.ft });
}

/* hamstring curl: face down on the long box towards the footbar, the hands on the bar, the straps on the feet; the heels curl towards the seat */
function hamstringCurl(curled: boolean): Pose {
  const t = prone(110, 180, 205);
  const kn = polar(t.hip, 0, THIGH);
  // long, the feet a little up so that the straps pull; curled, the heels come over the knees towards the seat
  return side({ ...t, kn, ft: polar(kn, curled ? 250 : 340, SHIN) });
}


/*
 * ---------- planks, stretches, legs, side lying: the hands on the footbar, or a foot on the floor beside the machine ----------
 * The carriage cannot come nearer the footbar than its stopper (HOME): the feet against the shoulder rests sit at least
 * at HOME - REST_GAP. Pushing the carriage away from the footbar moves it right.
 */

/** The ankle of a foot pressed against the shoulder rests sits this far left of the head end of the carriage. */
const REST_GAP = REFORMER_REST_INSET + 3;
/** Where the far hand holds the footbar: just beside the near one. */
const FAR_ON_BAR = shift(REFORMER_FOOTBAR, 1.5, -1.5);
/** The value between `lo` and `hi` where f changes sign (bisection; f has opposite signs at the two ends). */
function solve(f: (v: number) => number, lo: number, hi: number): number {
  const neg = f(lo) < 0;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0 === neg) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Both hands on the footbar from the shoulder `sh`, the elbows on the side of `toward` when the arms are not straight. */
function onBar(sh: Pt, toward: Pt) {
  const shR = shift(sh, 4, -3);
  return { el: bend(sh, REFORMER_FOOTBAR, UPPER_ARM, FOREARM, toward), ha: REFORMER_FOOTBAR, shR, elR: bend(shR, FAR_ON_BAR, UPPER_ARM, FOREARM, shift(toward, 4, -3)), haR: FAR_ON_BAR };
}
/** The trunk direction from `hip` that puts the shoulder at arm's length (60 px) from the footbar, searched between lo and hi. */
const reachBar = (hip: Pt, lo: number, hi: number) => solve((deg) => Math.hypot(polar(hip, deg, 58)[0] - REFORMER_FOOTBAR[0], polar(hip, deg, 58)[1] - REFORMER_FOOTBAR[1]) - (UPPER_ARM + FOREARM), lo, hi);

/*
 * long stretch and the end of up stretch: a plank from the feet against the shoulder rests (on the balls, the heels up)
 * to the hands on the footbar, the arms straight; the body is one line at the angle that gives the arms their length.
 */
const PLANK_FT_Y = REFORMER_DECK_Y - 10;
function plank(ftX: number): Pose {
  const ft: Pt = [ftX, PLANK_FT_Y];
  const deg = solve((d) => Math.hypot(polar(ft, d, 136)[0] - REFORMER_FOOTBAR[0], polar(ft, d, 136)[1] - REFORMER_FOOTBAR[1]) - (UPPER_ARM + FOREARM), 195, 240);
  const neck = polar(ft, deg, 142);
  const sh = polar(ft, deg, 136);
  return side({ head: polar(neck, deg - 20, 14), neck, hip: polar(ft, deg, 78), sh, ...onBar(sh, [sh[0] + 20, sh[1] + 20]), kn: polar(ft, deg, 38), ft });
}

/*
 * pike (up stretch, elephant): the hips high over the feet, the trunk and the straight arms in one line down to the bar,
 * an inverted V. Elephant stands on flat feet (heels against the rests) and rounds the back, the head dropped.
 */
/** The point at distance r1 from c1 and r2 from c2, the higher of the two. */
function above(c1: Pt, r1: number, c2: Pt, r2: number): Pt {
  return bend(c1, c2, r1, r2, [(c1[0] + c2[0]) / 2, -100]);
}
function pike(ft: Pt, headDeg: number): Pose {
  const hip = above(ft, THIGH + SHIN, REFORMER_FOOTBAR, 58 + UPPER_ARM + FOREARM - 0.5);
  const deg = (Math.atan2(REFORMER_FOOTBAR[1] - hip[1], REFORMER_FOOTBAR[0] - hip[0]) * 180) / Math.PI;
  const neck = polar(hip, deg, 64);
  const sh = polar(hip, deg, 58);
  const kn = polar(hip, (Math.atan2(ft[1] - hip[1], ft[0] - hip[0]) * 180) / Math.PI, THIGH);
  return side({ head: polar(neck, headDeg, 14), neck, hip, sh, ...onBar(sh, [sh[0] + 20, sh[1] - 20]), kn, ft });
}
/** Elephant, pose B: the shoulders stay where pose A has them; the feet go back with the carriage, the hips follow them. */
function elephantBack(a: Pose, ft: Pt): Pose {
  const sh = a.shL;
  const hip = above(sh, 58, ft, THIGH + SHIN);
  const deg = (Math.atan2(sh[1] - hip[1], sh[0] - hip[0]) * 180) / Math.PI;
  const neck = polar(hip, deg, 64);
  const kn = polar(hip, (Math.atan2(ft[1] - hip[1], ft[0] - hip[0]) * 180) / Math.PI, THIGH);
  return side({ head: polar(neck, deg - 40, 14), neck, hip, sh, ...onBar(sh, [sh[0] + 20, sh[1] - 20]), kn, ft });
}
const ELEPHANT_FT_Y = REFORMER_DECK_Y - 6;
const upPike = pike([HOME - REST_GAP, PLANK_FT_Y], 160);
const upPlank = plank(HOME - REST_GAP + 20);
const elephantIn = pike([HOME - REST_GAP, ELEPHANT_FT_Y], 105);
const elephantOut = elephantBack(elephantIn, [HOME - REST_GAP + 20, ELEPHANT_FT_Y]);
const longIn = plank(HOME - REST_GAP + 21);
const longOut = plank(HOME - REST_GAP + 36);

/*
 * down stretch: kneeling, the soles against the shoulder rests, the hips pressed forward over the knees, the chest open and
 * the head up; the legs push the carriage back, the straight arms hold the bar, the trunk lowers towards it.
 */
function downStretch(a: number): Pose {
  const kn: Pt = [a - REST_GAP - SHIN, LIE_Y];
  const hip = polar(kn, 238, THIGH);
  const deg = reachBar(hip, 195, 260);
  const t = trunk(hip, deg, deg + 30);
  return side({ ...t, ...onBar(t.sh, [t.sh[0] + 20, t.sh[1] + 30]), kn, ft: [a - REST_GAP, LIE_Y] });
}

/*
 * knee stretches: kneeling on all fours, the balls of the feet against the shoulder rests, the hands on the bar. The hips
 * and the shoulders stay still; the thighs swing back from the hip and drive the carriage, the knees on the deck.
 * Round: the back hunched, the chin to the chest; arched: the back hollowed, the chest and the head up.
 */
/** Round: the hips high, the back hunched; arched: the hips a little lower, the back hollowed. */
const KNEE_HIP = { round: [102, 122.5] as Pt, arched: [105.5, 124] as Pt };
/** The shin from the knee on the deck up to the ankle against the rests. */
const KNEE_FT = polar([0, 0], 351, SHIN);
function kneeStretch(back: boolean, rounded: boolean): Pose {
  const hip = rounded ? KNEE_HIP.round : KNEE_HIP.arched;
  // the knee on the deck, in front of the hip or behind it
  const dx = Math.round(Math.sqrt(THIGH ** 2 - (LIE_Y - hip[1]) ** 2) * 2) / 2;
  const kn: Pt = [hip[0] + (back ? dx : -dx), LIE_Y];
  const deg = reachBar(hip, 190, 240);
  const t = rounded ? trunk(hip, deg, 115) : trunk(hip, deg, deg + 45);
  return side({ ...t, ...onBar(t.sh, [t.sh[0] + 20, t.sh[1] - 20]), kn, ft: shift(kn, KNEE_FT[0], KNEE_FT[1]) });
}
/** The head end of the carriage for a foot whose ankle is at x against the rests. */
const restAt = (x: number) => x + REST_GAP;

/*
 * scooter: the near foot on the floor beside the machine, the knee bent, the trunk leaning over the bar, the hands on it;
 * the far foot flat on the carriage against the shoulder rests pushes it back until the leg is nearly straight.
 */
const SCOOTER_HIP: Pt = [77, 122];
const FLOOR_FT_Y = 196;
const STAND_Y = REFORMER_DECK_Y - 4;
function scooter(a: number): Pose {
  const ft: Pt = [72, FLOOR_FT_Y];
  const t = trunk(SCOOTER_HIP, 212, 200);
  const ftR: Pt = [a - REST_GAP, STAND_Y];
  return side({
    ...t, ...onBar(t.sh, [t.sh[0] + 20, t.sh[1] + 30]),
    kn: bend(SCOOTER_HIP, ft, THIGH, SHIN, [0, SCOOTER_HIP[1]]), ft,
    knR: bend(SCOOTER_HIP, ftR, THIGH, SHIN, [SCOOTER_HIP[0], 200]), ftR,
  });
}

/*
 * lunge: the front foot on the floor beside the machine, the ball of the back foot on the carriage against the shoulder
 * rests, the trunk upright, the hands on the hips; the front knee bends, the hips go down and the carriage slides back.
 */
const LUNGE_FT: Pt = [52, FLOOR_FT_Y];
function lunge(hip: Pt, a: number): Pose {
  const t = upright(hip, -1);
  const ha = shift(hip, 3, -8);
  const ftR: Pt = [a - REST_GAP, PLANK_FT_Y];
  return side({
    ...t, el: bend(t.sh, ha, UPPER_ARM, FOREARM, [t.sh[0] + 40, t.sh[1] + 20]), ha,
    kn: bend(hip, LUNGE_FT, THIGH, SHIN, [0, hip[1]]), ft: LUNGE_FT,
    knR: bend(hip, ftR, THIGH, SHIN, [hip[0] + 10, 200]), ftR,
  });
}

/*
 * side splits (view 'front'): standing across the machine, facing the viewer, one foot on the frame at the footbar end and
 * the other on the carriage; the legs open along the machine, the carriage going with its foot, and close again. The
 * hands on the hips; the body stays centred between the feet and lowers a little as the legs open.
 */
const FRAME_FT: Pt = [44, 171];
const DECK_FT_Y = REFORMER_DECK_Y - 3.5;
function sideSplits(a: number, hipY: number): Pose {
  const ftR: Pt = [a - CARRIAGE_LEN + 30, DECK_FT_Y];
  // the frame foot is lower than the deck: the hips sit a little towards it, so that both legs stay nearly straight
  const x = (FRAME_FT[0] + ftR[0]) / 2 - 7;
  const hip: Pt = [x, hipY];
  const neck: Pt = [x, hipY - TRUNK_F];
  const shL: Pt = [x - 21, neck[1] + 6];
  const shR: Pt = [x + 21, neck[1] + 6];
  const haL: Pt = [x - 12, hipY - 12];
  const haR: Pt = [x + 12, hipY - 12];
  return {
    head: [x, neck[1] - 14], neck, hip,
    shL, elL: bend(shL, haL, UPPER_ARM_F, FOREARM_F, [x - 60, haL[1] - 10]), haL,
    shR, elR: bend(shR, haR, UPPER_ARM_F, FOREARM_F, [x + 60, haR[1] - 10]), haR,
    knL: bend(hip, FRAME_FT, THIGH_F, SHIN_F, [x - 60, 140]), ftL: FRAME_FT,
    knR: bend(hip, ftR, THIGH_F, SHIN_F, [x + 60, 140]), ftR,
  };
}

/*
 * side-lying leg press: on the side on the carriage, facing the viewer, the shoulder against the rests, the head propped on
 * the bottom hand (the elbow on the headrest), the top hand on the carriage in front of the chest. The bottom
 * leg is folded on the carriage; the top foot on the bar pushes it away. The top knee bends forward, towards the viewer:
 * it stays near the hip-to-foot line, a little below it, and the leg looks short.
 */
const SIDE_Y = LIE_Y - 4;
function sideLying(hipX: number): Pose {
  const hip: Pt = [hipX, SIDE_Y];
  const t = trunk(hip, 0, 330);
  const sh = t.sh;
  const knR = polar(hip, 172, 34);
  // the bottom elbow on the headrest past the head, the forearm up, the hand at the side of the head
  const elR: Pt = [hipX + 82, LIE_Y + 1];
  return side({
    ...t, el: [sh[0] - 14, sh[1] - 20], ha: [sh[0] - 24, LIE_Y + 1],
    shR: shift(sh, 0, 3), elR, haR: shift(elR, 0, -18),
    kn: scaledKnee(hip, REFORMER_FOOTBAR, -0.4), ft: REFORMER_FOOTBAR,
    knR, ftR: polar(knR, 354, 30),
  });
}
const sideLyingIn = sideLying(76);
const sideLyingOut = sideLying(Math.round((REFORMER_FOOTBAR[0] + Math.sqrt((THIGH + SHIN - 1) ** 2 - (SIDE_Y - REFORMER_FOOTBAR[1]) ** 2)) * 2) / 2);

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
  {
    slug: 'reformer-rowing-front', label: 'Rowing de face', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [rowingFront(HOME, false), rowingFront(HOME + 10, true)],
    parts: [...carriage(HOME, HOME + 10), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-rowing-back', label: 'Rowing de dos', view: 'side', dur: 3, scene: REFORMER,
    poses: [rowingBack(HOME, false), rowingBack(HOME + 14, true)],
    parts: [...carriage(HOME, HOME + 14), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-chest-expansion', label: 'Chest expansion à genoux', view: 'side', dur: 2.8, scene: REFORMER,
    poses: [chestExpansion(HOME, 65), chestExpansion(HOME + 10, 108)],
    parts: [...carriage(HOME, HOME + 10), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-biceps-curl', label: 'Curl biceps aux sangles', view: 'side', dur: 2.2, scene: REFORMER,
    poses: [bicepsCurl(HOME, false), bicepsCurl(HOME + 10, true)],
    parts: [...carriage(HOME, HOME + 10), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-triceps-press', label: 'Extension triceps aux sangles', view: 'side', dur: 2.2, scene: REFORMER,
    poses: [tricepsPress(HOME, false), tricepsPress(HOME + 10, true)],
    parts: [...carriage(HOME, HOME + 10), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-hug-a-tree', label: 'Hug a tree', view: 'side', dur: 2.8, scene: REFORMER,
    poses: [hugATree(HOME, false), hugATree(HOME + 10, true)],
    parts: [...carriage(HOME, HOME + 10), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-side-arm-pull', label: 'Tirage latéral d’un bras à genoux', view: 'front', dur: 2.4, scene: REFORMER,
    poses: [sideArmPull(HOME, false), sideArmPull(HOME + 8, true)],
    parts: [...carriage(HOME, HOME + 8), crossingStrap],
  },
  {
    slug: 'reformer-stomach-massage-round', label: 'Stomach massage dos rond', view: 'side', dur: 2.4, scene: REFORMER,
    poses: [stomachMassage(MASSAGE_BENT, true), stomachMassage(MASSAGE_LONG, true)],
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('ball') }],
    parts: carriage(MASSAGE_BENT - EDGE + CARRIAGE_LEN, MASSAGE_LONG - EDGE + CARRIAGE_LEN),
  },
  {
    slug: 'reformer-stomach-massage-flat', label: 'Stomach massage dos plat', view: 'side', dur: 2.4, scene: REFORMER,
    poses: [stomachMassage(MASSAGE_BENT, false), stomachMassage(MASSAGE_LONG, false)],
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('ball') }],
    parts: carriage(MASSAGE_BENT - EDGE + CARRIAGE_LEN, MASSAGE_LONG - EDGE + CARRIAGE_LEN),
  },
  {
    slug: 'reformer-mermaid', label: 'Sirène', view: 'side', dur: 3.6, scene: REFORMER,
    poses: [mermaid(HOME, false), mermaid(HOME + 34, true)],
    parts: carriage(HOME, HOME + 34),
  },
  {
    slug: 'reformer-teaser', label: 'Teaser', view: 'side', dur: 3.6, scene: REFORMER,
    poses: [teaserDown, teaserUp],
    parts: [...carriage(...ride(teaserDown, teaserUp)), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-t-pull', label: 'Tirage en T', view: 'side', dur: 2.8, scene: REFORMER,
    poses: [tReach, tOpen],
    parts: [
      ...carriage(...tRide),
      ...reformerBox(...tRide, 'long'),
      strap('haL'),
      strap('haR'),
    ],
  },
  {
    slug: 'reformer-swan', label: 'Cygne sur le box', view: 'side', dur: 3, scene: REFORMER,
    poses: [swanLow, swanHigh],
    parts: [...carriage(HOME, HOME + 10), ...reformerBox(HOME, HOME + 10, 'long')],
  },
  {
    slug: 'reformer-backstroke', label: 'Backstroke', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [backstrokeIn, backstrokeOut],
    parts: [...carriage(HOME, HOME + 16), ...reformerBox(HOME, HOME + 16, 'long'), strap('haL'), strap('haR')],
  },
  {
    slug: 'reformer-short-box-round-back', label: 'Short box dos rond', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [shortBoxRound(false), shortBoxRound(true)],
    props: [flexedFoot('ftL', STRAP_FT)],
    parts: [...carriage(HOME, HOME), ...reformerBox(HOME, HOME, 'short'), footStrap],
  },
  {
    slug: 'reformer-short-box-flat-back', label: 'Short box dos plat', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [shortBoxFlat(270), shortBoxFlat(316)],
    props: [flexedFoot('ftL', STRAP_FT)],
    parts: [...carriage(HOME, HOME), ...reformerBox(HOME, HOME, 'short'), footStrap],
  },
  {
    slug: 'reformer-short-box-side-reach', label: 'Short box inclinaison latérale', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [sideReach(256, 238), sideReach(324, 318)],
    props: [flexedFoot('ftL', SIDE_FT)],
    parts: [...carriage(HOME, HOME), ...reformerBox(HOME, HOME, 'short'), footStrap],
  },
  {
    slug: 'reformer-hamstring-curl', label: 'Leg curl sur le box', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [hamstringCurl(false), hamstringCurl(true)],
    // the hands on the footbar hold the body: the carriage stays put
    parts: [...carriage(HOME, HOME), ...reformerBox(HOME, HOME, 'long'), strap('ftL'), strap('ftR')],
  },
  {
    slug: 'reformer-long-stretch', label: 'Long stretch', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [longIn, longOut],
    parts: carriage(restAt(longIn.ftL[0]), restAt(longOut.ftL[0])),
  },
  {
    slug: 'reformer-down-stretch', label: 'Down stretch', view: 'side', dur: 2.8, scene: REFORMER,
    poses: [downStretch(HOME), downStretch(HOME + 20)],
    parts: carriage(HOME, HOME + 20),
  },
  {
    slug: 'reformer-up-stretch', label: 'Up stretch', view: 'side', dur: 3.2, scene: REFORMER,
    poses: [upPike, upPlank],
    parts: carriage(restAt(upPike.ftL[0]), restAt(upPlank.ftL[0])),
  },
  {
    slug: 'reformer-elephant', label: 'Éléphant', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [elephantIn, elephantOut],
    parts: carriage(restAt(elephantIn.ftL[0]), restAt(elephantOut.ftL[0])),
  },
  {
    slug: 'reformer-knee-stretches-round', label: 'Knee stretches dos rond', view: 'side', dur: 1.6, scene: REFORMER,
    poses: [kneeStretch(false, true), kneeStretch(true, true)],
    parts: carriage(restAt(kneeStretch(false, true).ftL[0]), restAt(kneeStretch(true, true).ftL[0])),
  },
  {
    slug: 'reformer-knee-stretches-arched', label: 'Knee stretches dos cambré', view: 'side', dur: 1.6, scene: REFORMER,
    poses: [kneeStretch(false, false), kneeStretch(true, false)],
    parts: carriage(restAt(kneeStretch(false, false).ftL[0]), restAt(kneeStretch(true, false).ftL[0])),
  },
  {
    slug: 'reformer-scooter', label: 'Scooter', view: 'side', dur: 2.2, scene: REFORMER,
    poses: [scooter(HOME), scooter(HOME + 20)],
    parts: carriage(HOME, HOME + 20),
  },
  {
    slug: 'reformer-side-splits', label: 'Grand écart latéral debout', view: 'front', dur: 3, scene: REFORMER,
    poses: [sideSplits(HOME, 103), sideSplits(HOME + 34, 110)],
    parts: carriage(HOME, HOME + 34),
  },
  {
    slug: 'reformer-lunge', label: 'Fente sur le reformer', view: 'side', dur: 3, scene: REFORMER,
    poses: [lunge([80, 124], HOME + 2), lunge([95, 140], HOME + 32)],
    parts: carriage(HOME + 2, HOME + 32),
  },
  {
    slug: 'reformer-side-lying-leg-press', label: 'Presse jambe allongé sur le côté', view: 'side', dur: 2.6, scene: REFORMER,
    poses: [sideLyingIn, sideLyingOut],
    props: [{ kind: 'foot', at: 'ftL', toe: footbarToe('heel') }],
    parts: carriage(...ride(sideLyingIn, sideLyingOut)),
  },
];
