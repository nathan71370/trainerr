/**
 * Base poses for set authors: spread one, move what changes, then build the Pose with `side(...)`
 * (side view, looks left) or `sym(...)` (front view, mirrored around x = 100).
 *   side({ ...STAND_SIDE, el: [100, 90], ha: [82, 66] })
 * Each one fits the scene named in its comment and keeps the reference proportions (PROPORTIONS in core.ts).
 * Side-view feet stand at y = 196, front-view feet at y = 198.
 */
import type { Half, Pt } from './core';

/* ---------- side view (looks left) ---------- */

/** Standing, arms along the body, FLOOR (from the standing curl). */
export const STAND_SIDE: Half = { head: [96, 40], neck: [98, 54], hip: [102, 118], sh: [98, 60], el: [100, 90], ha: [98, 120], kn: [100, 158], ft: [98, 196] };

/** Seated upright on UPRIGHT_SEAT, back against the rest, thighs horizontal, hands on the thighs. */
export const SEAT_SIDE: Half = { head: [118, 76], neck: [120, 90], hip: [120, 154], sh: [120, 96], el: [118, 126], ha: [91, 138], kn: [81, 158], ft: [80, 196] };

/** Lying on the back on BENCH, head at the left end, feet flat on the floor, arms straight up (bench-press top). */
export const LIE_BENCH_SIDE: Half = { head: [32, 150], neck: [46, 150], hip: [110, 150], sh: [50, 148], el: [52, 118], ha: [54, 88], kn: [148, 160], ft: [152, 196] };

/** Lying on the back on the floor, knees bent, feet flat, arms along the body (crunch, glute bridge start). */
export const LIE_FLOOR_SIDE: Half = { head: [30, 191], neck: [44, 192], hip: [108, 192], sh: [48, 190], el: [78, 192], ha: [108, 191], kn: [132.5, 160.5], ft: [146, 196] };

/** Lying face down on LYING_LEG_CURL, knees on the pivot at the end of the pad, shins along it, hands on the handles under the front of the pad. */
export const LIE_PRONE_PAD_SIDE: Half = { head: [30, 138], neck: [44, 139], hip: [108, 139], sh: [48, 140], el: [44, 168], ha: [30, 192], kn: [148, 138], ft: [186, 136] };

/** Lying face down on the floor, arms along the body (superman start; the arms do not fit overhead lying flat: raise them). */
export const PRONE_FLOOR_SIDE: Half = { head: [34, 190], neck: [48, 192], hip: [112, 192], sh: [52, 192], el: [82, 192], ha: [112, 191], kn: [152, 192], ft: [190, 192] };

/** High plank on the hands, arms straight under the shoulders, FLOOR (push-up top). */
export const PLANK_SIDE: Half = { head: [34, 130], neck: [48, 134], hip: [105.5, 162], sh: [52, 136], el: [52, 166], ha: [52, 196], kn: [141.5, 179.5], ft: [176, 196] };

/** Tall kneeling, shins on the floor behind, arms hanging, FLOOR (cable crunch, Pallof press kneeling). */
export const KNEEL_SIDE: Half = { head: [98, 74], neck: [100, 88], hip: [100, 152], sh: [100, 94], el: [100, 124], ha: [99, 154], kn: [100, 192], ft: [138, 192] };

/** On all fours, hands under the shoulders, knees under the hips, FLOOR (bird dog, donkey kick). */
export const QUADRUPED_SIDE: Half = { head: [39.5, 129.5], neck: [52.5, 134.5], hip: [114, 152], sh: [54, 137], el: [54, 166.5], ha: [54, 196], kn: [114, 192], ft: [152, 192] };

/** Hip hinge: trunk tipped forward about 25° above horizontal, knees soft, arms hanging (bent-over row start), FLOOR. */
export const HINGE_SIDE: Half = { head: [51.5, 91], neck: [64, 97], hip: [122, 124], sh: [66, 100], el: [66, 130], ha: [66, 160], kn: [106, 160], ft: [100, 196] };

/** Bottom of a squat, thighs parallel, trunk leaning forward, arms forward, FLOOR. */
export const SQUAT_SIDE: Half = { head: [81, 93.5], neck: [88, 105.5], hip: [120, 161], sh: [90, 109], el: [60, 109], ha: [30, 109], kn: [80, 161.5], ft: [96, 196] };

/** Bottom of a lunge: near (front) leg forward, far (rear) knee just above the floor, trunk upright, arms hanging. Pass knR/ftR to side(). */
export const LUNGE_SIDE: Half & { knR: [number, number]; ftR: [number, number] } = {
  head: [97, 74], neck: [98, 88], hip: [100, 152], sh: [98, 94], el: [99, 124], ha: [99, 154], kn: [62, 157], ft: [60, 195], knR: [108, 190], ftR: [145, 186],
};

/** Leg press, knees at 90°, on LEG_PRESS (feet at LEG_PRESS_RAIL[0]; legs straight: ft at LEG_PRESS_RAIL[1], kn about [84, 150]). */
export const LEG_PRESS_SIDE: Half = { head: [183.5, 119.5], neck: [172.5, 127.5], hip: [120, 164], sh: [170, 130], el: [155, 156], ha: [130, 166], kn: [103, 128], ft: [68.5, 144] };

/** Seated at the PREACHER bench, upper arms on the pad, forearms hanging almost straight (bottom of the curl; top: ha about [80, 78]). */
export const PREACHER_SIDE: Half = { head: [110, 68], neck: [114, 82], hip: [126, 146], sh: [112, 86], el: [90, 106.5], ha: [67, 125.5], kn: [88, 156], ft: [86, 194] };

/** Top of a 45° back extension on HYPEREXTENSION: body in one line, arms crossed on the chest. */
export const HYPEREXTENSION_SIDE: Half = { head: [46, 76], neck: [56, 86], hip: [94.5, 124.5], sh: [58, 90], el: [44, 112], ha: [36, 98], kn: [123, 153], ft: [150, 180] };

/** In the CAPTAINS_CHAIR: back on the pad, forearms on the rest, legs hanging. */
export const CAPTAINS_CHAIR_SIDE: Half = { head: [116, 44], neck: [118, 58], hip: [120, 122], sh: [118, 64], el: [112, 96], ha: [86, 92], kn: [118, 160], ft: [116, 196] };

/** Wall sit against WALL: back on the wall, thighs horizontal, shins vertical. */
export const WALL_SIT_SIDE: Half = { head: [140, 80], neck: [142, 94], hip: [144, 158], sh: [142, 100], el: [140, 130], ha: [126, 152], kn: [104, 158], ft: [104, 196] };

/* ---------- front view (mirrored around x = 100) ---------- */

/** Standing, arms along the body, FLOOR (from the lateral raise). */
export const STAND_FRONT: Half = { head: [100, 56], neck: [100, 70], hip: [100, 130], sh: [80, 76], el: [74, 104], ha: [72, 130], kn: [92, 165], ft: [90, 198] };

/** Seated on SEAT (the stool), hands on the thighs (from the shoulder press). */
export const SEAT_FRONT: Half = { head: [100, 70], neck: [100, 84], hip: [100, 138], sh: [80, 90], el: [76, 118], ha: [80, 144], kn: [82, 156], ft: [82, 196] };

/** Hanging from BAR at arm's length (from the pull-ups; the legs are short so that the feet stay in the box). */
export const HANG_FRONT: Half = { head: [100, 81], neck: [100, 95], hip: [100, 150], sh: [82, 100], el: [76, 70], ha: [72, 40], kn: [94, 175], ft: [92, 196] };

/** Bottom of a squat, knees open over the feet, FLOOR (from the goblet squat, arms hanging). */
export const SQUAT_FRONT: Half = { head: [100, 88], neck: [100, 102], hip: [100, 160], sh: [80, 108], el: [74, 134], ha: [74, 160], kn: [64, 164], ft: [80, 198] };

/* ---------- helper ---------- */

/**
 * The middle joint of a two-segment limb (a knee, an elbow) whose ends are `a` and `c`, segments `l1` (from a) and `l2`
 * (to c), on the side of `toward` (the two possible joints mirror each other across a→c). Rounded to 0.5. When a and c
 * are too far apart the limb is straight, pointing at c; when they coincide there is no direction, and the joint is c.
 * Keeps the reference lengths exact while the ends are where the exercise needs them (feet on a bar, hands on a handlebar):
 *   kn: bend(hip, ft, 40, 38, [hip[0], 0])  // the knee up
 */
export function bend(a: Pt, c: Pt, l1: number, l2: number, toward: Pt): Pt {
  const round = (v: number) => Math.round(v * 2) / 2;
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const d = Math.hypot(dx, dy);
  if (d === 0) return [round(c[0]), round(c[1])];
  const ux = dx / d;
  const uy = dy / d;
  if (d >= l1 + l2) return [round(a[0] + ux * l1), round(a[1] + uy * l1)];
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const mid: Pt = [a[0] + ux * along, a[1] + uy * along];
  const [p, q]: Pt[] = [[mid[0] - uy * off, mid[1] + ux * off], [mid[0] + uy * off, mid[1] - ux * off]];
  const closer = Math.hypot(p[0] - toward[0], p[1] - toward[1]) <= Math.hypot(q[0] - toward[0], q[1] - toward[1]) ? p : q;
  return [round(closer[0]), round(closer[1])];
}
