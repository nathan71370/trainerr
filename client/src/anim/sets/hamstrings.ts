/** Figures of the hamstrings exercises (server/src/catalog/entries/hamstrings.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { moveHalf, polar, side, type Anim, type Part, type Pt, type SceneEl } from '../core';
import { LIE_PRONE_PAD_SIDE, SEAT_SIDE, STAND_SIDE } from '../poses';
import { BENCH, CABLE_L_LOW, CABLE_TOWER_L, FLOOR, KNEE_PIVOT, LEG_EXTENSION, LYING_LEG_CURL, PRONE_KNEE_PIVOT } from '../scenes';

/** Head, neck and shoulder of a trunk leaving `hip` in direction `deg` (270 = upright, 180 = flat, head to the left). */
function trunk(hip: Pt, deg: number, headDeg = deg) {
  const neck = polar(hip, deg, 64);
  return { hip, neck, head: polar(neck, headDeg, 14), sh: polar(hip, deg, 58) };
}
/** A vector turned by `deg` (same direction convention as polar), rounded to 0.5. */
function rot([x, y]: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  const round = (v: number) => Math.round(v * 2) / 2;
  return [round(x * Math.cos(r) - y * Math.sin(r)), round(x * Math.sin(r) + y * Math.cos(r))];
}
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];

/** Machine arm from a knee pivot down the shin, with its roller near the ankle. */
const curlArm = (pivot: Pt): Part[] => [
  { kind: 'line', a: pivot, b: { along: ['knL', 'ftL', 0.9] }, tone: 'dim', w: 4 },
  { kind: 'disc', at: { along: ['knL', 'ftL', 0.9] }, r: 6, hole: false, front: true },
];

/** Barbell on the upper back: trunk direction `deg`, the hands hold the bar just behind the shoulders, elbows under it. */
function barOnBack(hip: Pt, deg: number, headDeg: number) {
  const t = trunk(hip, deg, headDeg);
  return { ...t, el: add(t.neck, rot([9, 32], deg - 270)), ha: add(t.neck, rot([8, 9], deg - 270)) };
}

/** Seated leg curl: the leg-extension seat plus the pad that locks the thighs. */
const SEATED_LEG_CURL: SceneEl[] = [
  ...LEG_EXTENSION,
  { t: 'line', x1: 82, y1: 143, x2: 104, y2: 143, w: 7, tone: 'ember' },
];

/** Nordic curl: a padded bar over the ankles, at the right. */
const NORDIC_ANCHOR: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 166, y1: 182, x2: 192, y2: 182, w: 6, tone: 'ember' },
  { t: 'line', x1: 192, y1: 182, x2: 192, y2: 197, w: 4, tone: 'dim' },
];

/** Standing close to the tower on the left, hands on it. */
const atTower = { ...moveHalf(STAND_SIDE, -28, 0), el: [46, 80] as Pt, ha: [20, 84] as Pt };

/** Romanian deadlift bottom: hips far back, flat back, the bar in front of the shins. */
const rdlBottom = trunk([126, 124], 185, 195);

/** Single-leg deadlift bottom: trunk and rear leg in one line, pivoting on the standing hip. */
const slBottom = trunk([106, 118], 192, 200);
const slRearKnee = polar([106, 118], 10, 40);

const proneKnee = LIE_PRONE_PAD_SIDE.kn;
/** Lying face down on BENCH, head past the front end, knees just past the rear end, hands gripping the front of the pad. */
const proneBench = { head: [20, 148] as Pt, neck: [34, 150] as Pt, hip: [98, 150] as Pt, sh: [38, 151] as Pt, el: [52, 172] as Pt, ha: [30, 162] as Pt, kn: [138, 150] as Pt };

/** Nordic curl: knees on the floor, ankles under the anchor. */
const nordicKnee: Pt = [140, 192];
const nordicLow = trunk(polar(nordicKnee, 215, 40), 215, 205);

export const HAMSTRINGS_ANIMS: Anim[] = [
  {
    // hip hinge with a barbell: the hips go back, the flat back tips over, the bar slides down the front of the legs to mid-shin
    slug: 'barbell-romanian-deadlift', label: 'Soulevé de terre roumain', view: 'side', dur: 3, split: 0.55, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...STAND_SIDE, el: [96, 90], ha: [92, 119] }),
      side({ ...rdlBottom, el: [77, 147.5], ha: [86, 176], kn: [110, 160], ft: [98, 196] }),
    ],
  },
  {
    // standing on the near leg: the trunk tips forward while the far leg rises behind, in one line; the dumbbell hangs from the far hand
    slug: 'single-leg-romanian-deadlift', label: 'Soulevé de terre sur une jambe', view: 'side', dur: 3.2, split: 0.55, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [
      side({ ...STAND_SIDE, el: [101, 90], ha: [102, 118], shR: [100, 58], elR: [100, 88], haR: [98, 118], knR: [104, 157], ftR: [104, 195] }),
      side({
        ...slBottom, el: polar(slBottom.sh, 12, 30), ha: [106, 118], kn: [104, 157], ft: [98, 196],
        shR: [53, 103], elR: [53, 133], haR: [53, 163], knR: slRearKnee, ftR: polar(slRearKnee, 8, 38),
      }),
    ],
  },
  {
    // face down on the machine: only the shins move, the roller comes from straight legs up towards the glutes
    slug: 'lying-leg-curl', label: 'Leg curl allongé', view: 'side', dur: 2.6, scene: LYING_LEG_CURL,
    parts: curlArm(PRONE_KNEE_PIVOT),
    poses: [
      side({ ...LIE_PRONE_PAD_SIDE, ft: polar(proneKnee, 355, 38) }, [3, -2]),
      side({ ...LIE_PRONE_PAD_SIDE, ft: polar(proneKnee, 265, 38) }, [3, -2]),
    ],
  },
  {
    // seated, thighs locked under the pad: the shins push the roller from straight in front down and back under the seat
    slug: 'seated-leg-curl', label: 'Leg curl assis', view: 'side', dur: 2.6, scene: SEATED_LEG_CURL,
    parts: curlArm(KNEE_PIVOT),
    poses: [
      side({ ...SEAT_SIDE, ft: polar(KNEE_PIVOT, 165, 38) }),
      side({ ...SEAT_SIDE, ft: polar(KNEE_PIVOT, 72, 38) }),
    ],
  },
  {
    // facing the low pulley, hands on the tower, strap at the ankle: the thigh stays still, the heel comes up towards the glute
    slug: 'cable-standing-leg-curl', label: 'Leg curl debout à la poulie', view: 'side', dur: 2.6, scene: CABLE_TOWER_L,
    parts: [
      { kind: 'cable', from: CABLE_L_LOW, to: 'ftL' },
      { kind: 'disc', at: { j: 'ftL', off: [0, -3] }, r: 5, hole: false, front: true },
    ],
    poses: [
      side({ ...atTower, knR: [74, 157], ftR: [73, 195] }),
      side({ ...atTower, ft: polar(atTower.kn, 352, 38), knR: [74, 157], ftR: [73, 195] }),
    ],
  },
  {
    // face down on a flat bench, a dumbbell squeezed between the feet: the shins go from straight to vertical
    slug: 'dumbbell-leg-curl', label: 'Leg curl haltère', view: 'side', dur: 2.8, scene: BENCH,
    parts: [{ kind: 'dumbbell', at: { along: ['ftL', 'ftR', 0.5] }, orient: 'v', front: true }],
    poses: [
      side({ ...proneBench, ft: polar(proneBench.kn, 355, 38) }, [3, -2]),
      side({ ...proneBench, ft: polar(proneBench.kn, 268, 38) }, [3, -2]),
    ],
  },
  {
    // on the back, hips in a bridge, heels on a towel: the heels slide from far out back under the knees, the hips rise
    slug: 'slider-leg-curl', label: 'Leg curl glissé au sol', view: 'side', dur: 2.8, scene: FLOOR,
    parts: [{ kind: 'line', a: { j: 'ftL', off: [-9, 3] }, b: { j: 'ftL', off: [9, 3] }, w: 4 }],
    poses: [
      side({ head: [30, 191], neck: [44, 192], hip: [106.5, 178.5], sh: [48, 190], el: [78, 192], ha: [108, 191], kn: [145, 184], ft: [184, 194] }, [3, -2]),
      side({ head: [30, 191], neck: [44, 192], hip: [102, 165], sh: [48, 190], el: [78, 192], ha: [108, 191], kn: [136, 152], ft: [146, 194] }, [3, -2]),
    ],
  },
  {
    // kneeling, ankles locked: the body, straight from the knees to the head, falls slowly forward until the hands catch the floor
    slug: 'nordic-curl', label: 'Nordic curl', view: 'side', dur: 3.6, split: 0.65, scene: NORDIC_ANCHOR,
    poses: [
      side({ head: [138, 74], neck: [140, 88], hip: [140, 152], sh: [140, 94], el: [133, 123], ha: [112, 108], kn: nordicKnee, ft: [178, 192] }),
      side({ ...nordicLow, el: [48, 164], ha: [44, 193], kn: nordicKnee, ft: [178, 192] }),
    ],
  },
  {
    // bar on the upper back: the hips go back and the flat back tips forward, knees barely bent, then back up
    slug: 'good-morning', label: 'Good morning', view: 'side', dur: 3, split: 0.55, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'side' }],
    poses: [
      side({ ...barOnBack([102, 118], 266, 262), kn: [100, 158], ft: [98, 196] }),
      side({ ...barOnBack([116, 120], 200, 208), kn: [106, 158], ft: [98, 196] }),
    ],
  },
];
