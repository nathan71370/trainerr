/**
 * Static scenes (equipment that does not move). `tone: 'ember'` = the yellow "equipment" tone, for what
 * the body touches (bench pads, bars, handles); `dim` = muted structure (uprights, frames, columns).
 * Every scene must stay readable at 44 px wide: few, bold lines.
 * Side view: the figure looks to the LEFT. The floor is y = 198; side-view feet stand at y = 196.
 */
import type { Pt, SceneEl } from './core';

/** Just the floor. */
export const FLOOR: SceneEl[] = [{ t: 'floor' }];

/* ---------- legacy scenes (unchanged) ---------- */

/** Front view: pull-up bar at y = 40, hands from x = 44 to 156. */
export const BAR: SceneEl[] = [
  { t: 'line', x1: 30, y1: 40, x2: 170, y2: 40, w: 6, tone: 'ember' },
  { t: 'line', x1: 44, y1: 8, x2: 44, y2: 40, w: 4, tone: 'dim' },
  { t: 'line', x1: 156, y1: 8, x2: 156, y2: 40, w: 4, tone: 'dim' },
];
/** Side view: incline bench, seat y = 132 from x = 54 to 108, backrest up to (152, 60); sit with the back on it, head at the top right. */
export const INCLINE_BENCH: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 54, y1: 132, x2: 108, y2: 132, w: 8, tone: 'ember' },
  { t: 'line', x1: 108, y1: 132, x2: 152, y2: 60, w: 8, tone: 'ember' },
  { t: 'line', x1: 66, y1: 134, x2: 66, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 100, y1: 134, x2: 118, y2: 196, w: 4, tone: 'dim' },
];
/** Side view: HIGH flat bench (y = 120, x 18 → 112), to kneel or lean on (one-arm row). To lie on, use BENCH. */
export const FLAT_BENCH: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 18, y1: 120, x2: 112, y2: 120, w: 8, tone: 'ember' },
  { t: 'line', x1: 28, y1: 122, x2: 28, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 102, y1: 122, x2: 102, y2: 196, w: 4, tone: 'dim' },
];
/** Front view: stool, seat y = 142 from x = 62 to 138; the hip sits at (100, 138). */
export const SEAT: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 62, y1: 142, x2: 138, y2: 142, w: 8, tone: 'ember' },
  { t: 'line', x1: 70, y1: 144, x2: 70, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 130, y1: 144, x2: 130, y2: 196, w: 4, tone: 'dim' },
];
/** Front view: dip bars at y = 95, hands around x = 64 and 136. */
export const DIP_TOWER: SceneEl[] = [
  { t: 'line', x1: 62, y1: 198, x2: 62, y2: 95, w: 6, tone: 'dim' },
  { t: 'line', x1: 138, y1: 198, x2: 138, y2: 95, w: 6, tone: 'dim' },
  { t: 'line', x1: 44, y1: 95, x2: 82, y2: 95, w: 6, tone: 'ember' },
  { t: 'line', x1: 118, y1: 95, x2: 156, y2: 95, w: 6, tone: 'ember' },
];
/** Side view: incline bench seen from the other side, you lie on it face down, head at the top left (chest-supported row). */
export const PRONE_BENCH: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 120, y1: 140, x2: 170, y2: 140, w: 8, tone: 'ember' },
  { t: 'line', x1: 120, y1: 140, x2: 68, y2: 99, w: 8, tone: 'ember' },
  { t: 'line', x1: 164, y1: 142, x2: 164, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 126, y1: 142, x2: 110, y2: 196, w: 4, tone: 'dim' },
];
/** Side view: an upright and the handle (y = 100, x 28 → 92) you hang under (inverted row). */
export const ROW_TOWER: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 28, y1: 198, x2: 28, y2: 60, w: 6, tone: 'dim' },
  { t: 'line', x1: 28, y1: 100, x2: 92, y2: 100, w: 6, tone: 'ember' },
];
/** Front view: pull-up bar with a stool on the right, to get back up without pulling. */
export const BAR_AND_STOOL: SceneEl[] = [
  ...BAR,
  { t: 'line', x1: 146, y1: 152, x2: 188, y2: 152, w: 5, tone: 'dim' },
  { t: 'line', x1: 151, y1: 154, x2: 151, y2: 198, w: 3, tone: 'dim' },
  { t: 'line', x1: 183, y1: 154, x2: 183, y2: 198, w: 3, tone: 'dim' },
];
/** Side view: low bench behind the figure (top y = 150, x 150 → 196): the rear foot rests on it (Bulgarian split squat). */
export const LOW_BENCH: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 150, y1: 154, x2: 196, y2: 154, w: 8, tone: 'ember' },
  { t: 'line', x1: 158, y1: 158, x2: 158, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 190, y1: 158, x2: 190, y2: 196, w: 4, tone: 'dim' },
];
/** Side view: step (top y = 184, x 44 → 100): the front of the foot on it, the heel in the air on the right. */
export const STEP: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 44, y1: 188, x2: 100, y2: 188, w: 8, tone: 'ember' },
  { t: 'line', x1: 97, y1: 192, x2: 97, y2: 197, w: 4, tone: 'dim' },
];
/** Side view: low handle of the power tower (y = 177, x 42 → 62): the hands about twenty cm above the floor. */
export const PUSHUP_HANDLE: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 52, y1: 196, x2: 52, y2: 180, w: 4, tone: 'dim' },
  { t: 'line', x1: 42, y1: 177, x2: 62, y2: 177, w: 5, tone: 'ember' },
];

/* ---------- new scenes ---------- */

/** Alias of BAR: front-view pull-up bar (also the dead hang). */
export const PULLUP_BAR = BAR;
/** Alias of DIP_TOWER: front-view dip bars. */
export const DIP_BARS = DIP_TOWER;

/** Side view: LOW flat bench to lie on (pad top y = 154, x 24 → 124). Pose LIE_BENCH_SIDE: head at the left end, feet on the floor at the right. */
export const BENCH: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 24, y1: 158, x2: 124, y2: 158, w: 8, tone: 'ember' },
  { t: 'line', x1: 36, y1: 162, x2: 36, y2: 196, w: 4, tone: 'dim' },
  { t: 'line', x1: 112, y1: 162, x2: 112, y2: 196, w: 4, tone: 'dim' },
];

/** Side view: seat (top y = 156, x 98 → 146) with an upright backrest (x = 131, up to y = 84). Pose SEAT_SIDE: hip at (120, 154), back against the rest. */
export const UPRIGHT_SEAT: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 98, y1: 160, x2: 146, y2: 160, w: 8, tone: 'ember' },
  { t: 'line', x1: 132, y1: 158, x2: 132, y2: 84, w: 8, tone: 'ember' },
  { t: 'line', x1: 122, y1: 164, x2: 122, y2: 196, w: 5, tone: 'dim' },
];

/** Pulley points of the cable towers (cable: a part { kind: 'cable', from: CABLE_L_HIGH, to: 'haL' }). */
export const CABLE_L_HIGH: Pt = [24, 18];
export const CABLE_L_LOW: Pt = [24, 186];
export const CABLE_R_HIGH: Pt = [176, 18];
export const CABLE_R_LOW: Pt = [176, 186];
const tower = (x: number, px: number): SceneEl[] => [
  { t: 'floor' },
  { t: 'line', x1: x, y1: 6, x2: x, y2: 198, w: 8, tone: 'dim' },
  { t: 'circle', cx: px, cy: CABLE_L_HIGH[1], r: 6, w: 4, tone: 'dim' },
  { t: 'circle', cx: px, cy: CABLE_L_LOW[1], r: 6, w: 4, tone: 'dim' },
];
/** Side view: cable tower on the LEFT, pulleys CABLE_L_HIGH / CABLE_L_LOW: the figure stands to the right and faces it (pushdown, cable row, face pull). */
export const CABLE_TOWER_L: SceneEl[] = tower(12, CABLE_L_HIGH[0]);
/** Side view: cable tower on the RIGHT, pulleys CABLE_R_HIGH / CABLE_R_LOW: the figure stands to the left with its back to it (overhead extension, pull-through, cable crunch kneeling facing away). */
export const CABLE_TOWER_R: SceneEl[] = tower(188, CABLE_R_HIGH[0]);

/** Pulley points of the front-view crossover station. */
export const CROSS_L_HIGH: Pt = [18, 18];
export const CROSS_R_HIGH: Pt = [182, 18];
export const CROSS_L_LOW: Pt = [18, 186];
export const CROSS_R_LOW: Pt = [182, 186];
/** Front view: two cable columns at the edges (pulleys CROSS_*): crossover, front-view cable lateral raise; the figure stands in the middle. */
export const CABLE_CROSSOVER: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 6, y1: 6, x2: 6, y2: 198, w: 8, tone: 'dim' },
  { t: 'line', x1: 194, y1: 6, x2: 194, y2: 198, w: 8, tone: 'dim' },
  { t: 'circle', cx: CROSS_L_HIGH[0], cy: CROSS_L_HIGH[1], r: 6, w: 4, tone: 'dim' },
  { t: 'circle', cx: CROSS_R_HIGH[0], cy: CROSS_R_HIGH[1], r: 6, w: 4, tone: 'dim' },
  { t: 'circle', cx: CROSS_L_LOW[0], cy: CROSS_L_LOW[1], r: 6, w: 4, tone: 'dim' },
  { t: 'circle', cx: CROSS_R_LOW[0], cy: CROSS_R_LOW[1], r: 6, w: 4, tone: 'dim' },
];

/** Pulley of the lat-pulldown station (front view). */
export const PULLDOWN_PULLEY: Pt = [100, 14];
/** Front view: lat-pulldown station, a frame with the pulley at the top centre and the stool (SEAT, hip at (100, 138); pose SEAT_FRONT). Cable from PULLDOWN_PULLEY to { along: ['haL', 'haR', 0.5] }. */
export const LAT_PULLDOWN: SceneEl[] = [
  ...SEAT,
  { t: 'line', x1: 24, y1: 8, x2: 176, y2: 8, w: 5, tone: 'dim' },
  { t: 'line', x1: 24, y1: 8, x2: 24, y2: 198, w: 5, tone: 'dim' },
  { t: 'line', x1: 176, y1: 8, x2: 176, y2: 198, w: 5, tone: 'dim' },
  { t: 'circle', cx: PULLDOWN_PULLEY[0], cy: PULLDOWN_PULLEY[1], r: 6, w: 4, tone: 'dim' },
];

/** Side view: squat rack, two uprights (x = 34 and 166) and a top beam; the figure stands in the middle, the bar is a 'barbell' side prop at the hand. */
export const SQUAT_RACK: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 34, y1: 10, x2: 34, y2: 198, w: 5, tone: 'dim' },
  { t: 'line', x1: 166, y1: 10, x2: 166, y2: 198, w: 5, tone: 'dim' },
  { t: 'line', x1: 34, y1: 10, x2: 166, y2: 10, w: 5, tone: 'dim' },
];
/** Side view: Smith machine guide rail at x (the bar, a 'barbell' side prop at the hand, travels up and down along it: keep the hand on x). Combine: [...BENCH, ...smith(56)]. */
export function smith(x: number): SceneEl[] {
  return [
    { t: 'floor' },
    { t: 'line', x1: x, y1: 6, x2: x, y2: 198, w: 5, tone: 'dim' },
  ];
}

/** Rail of the leg press: the feet (and the sled) travel along it, from LEG_PRESS_RAIL[0] (knees at 90°, pose LEG_PRESS_SIDE) to LEG_PRESS_RAIL[1] (legs straight). */
export const LEG_PRESS_RAIL: [Pt, Pt] = [[68.5, 144], [49.5, 136]];
/**
 * Side view: leg press, reclined seat at the bottom right (hip at (120, 164), back up to the right), the rail going up to the
 * left under the feet. The sled is a part: a line across the rail at the feet,
 * { kind: 'line', a: { j: 'ftL', off: [-8, 10] }, b: { j: 'ftL', off: [0, -13] }, w: 7 }.
 */
export const LEG_PRESS: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 100, y1: 172, x2: 132, y2: 172, w: 8, tone: 'ember' },
  { t: 'line', x1: 132, y1: 172, x2: 184, y2: 136, w: 8, tone: 'ember' },
  { t: 'line', x1: 116, y1: 176, x2: 116, y2: 196, w: 5, tone: 'dim' },
  { t: 'line', x1: 16, y1: 128, x2: 96, y2: 159, w: 5, tone: 'dim' },
  { t: 'line', x1: 96, y1: 159, x2: 96, y2: 196, w: 5, tone: 'dim' },
];

/** Pivot of the leg-extension / seated leg-curl arm: at the knee of SEAT_SIDE. */
export const KNEE_PIVOT: Pt = [81, 158];
/** Side view: UPRIGHT_SEAT plus the pivot of the machine arm at the knee (leg extension, seated leg curl). The arm and its pad are parts: { kind: 'line', a: KNEE_PIVOT, b: { along: ['knL', 'ftL', 0.9] }, tone: 'dim', w: 4 } and a disc at the ankle. */
export const LEG_EXTENSION: SceneEl[] = [
  ...UPRIGHT_SEAT,
  { t: 'circle', cx: KNEE_PIVOT[0], cy: KNEE_PIVOT[1], r: 5, fill: true },
];

/** Pivot of the lying leg curl arm, at the knee of LIE_PRONE_PAD_SIDE. */
export const PRONE_KNEE_PIVOT: Pt = [148, 138];
/** Side view: lying leg-curl machine, a flat pad (top y = 142, x 34 → 150) on a frame; lie face down, knees at the right end on the pivot PRONE_KNEE_PIVOT. */
export const LYING_LEG_CURL: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 34, y1: 146, x2: 142, y2: 146, w: 8, tone: 'ember' },
  { t: 'line', x1: 50, y1: 150, x2: 50, y2: 196, w: 5, tone: 'dim' },
  { t: 'line', x1: 130, y1: 150, x2: 130, y2: 196, w: 5, tone: 'dim' },
  { t: 'circle', cx: PRONE_KNEE_PIVOT[0], cy: PRONE_KNEE_PIVOT[1], r: 5, fill: true },
];

/** Side view: preacher bench, seat on the right (hip at (126, 146), pose PREACHER_SIDE) and a pad sloping down to the left under the upper arms, from (116, 96) to (86, 128). */
export const PREACHER: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 112, y1: 152, x2: 150, y2: 152, w: 8, tone: 'ember' },
  { t: 'line', x1: 116, y1: 96, x2: 86, y2: 128, w: 8, tone: 'ember' },
  { t: 'line', x1: 104, y1: 112, x2: 104, y2: 196, w: 5, tone: 'dim' },
  { t: 'line', x1: 132, y1: 156, x2: 132, y2: 196, w: 5, tone: 'dim' },
];

/** Side view: 45° hyperextension bench, the hip pad at the top left (around (92, 132)) and the heels against a foot plate at the bottom right (around (150, 184)); the trunk hangs down to the left; pose HYPEREXTENSION_SIDE (top). */
export const HYPEREXTENSION: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 86, y1: 136, x2: 102, y2: 152, w: 9, tone: 'ember' },
  { t: 'line', x1: 158, y1: 176, x2: 146, y2: 188, w: 7, tone: 'ember' },
  { t: 'line', x1: 98, y1: 150, x2: 166, y2: 196, w: 5, tone: 'dim' },
];

/** Side view: box in front of the figure (top y = 146, x 22 → 82), for step-ups and box squats. */
export const BOX: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 22, y1: 150, x2: 82, y2: 150, w: 8, tone: 'ember' },
  { t: 'line', x1: 26, y1: 154, x2: 26, y2: 196, w: 5, tone: 'dim' },
  { t: 'line', x1: 78, y1: 154, x2: 78, y2: 196, w: 5, tone: 'dim' },
];

/** Side view: one parallel bar (y = 96, x 44 → 156) on two posts; hands on it, the body between or beside the bars. */
export const PARALLEL_BARS: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 56, y1: 98, x2: 56, y2: 198, w: 5, tone: 'dim' },
  { t: 'line', x1: 144, y1: 98, x2: 144, y2: 198, w: 5, tone: 'dim' },
  { t: 'line', x1: 44, y1: 96, x2: 156, y2: 96, w: 6, tone: 'ember' },
];

/** Side view: captain's chair (power tower), back pad (x = 128, y 60 → 140) and the forearm rest (y = 96, x 84 → 128); forearms on the rest, back against the pad, legs hanging; pose CAPTAINS_CHAIR_SIDE. */
export const CAPTAINS_CHAIR: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 140, y1: 40, x2: 140, y2: 198, w: 6, tone: 'dim' },
  { t: 'line', x1: 130, y1: 60, x2: 130, y2: 140, w: 8, tone: 'ember' },
  { t: 'line', x1: 84, y1: 96, x2: 130, y2: 96, w: 7, tone: 'ember' },
];

/** Side view: a wall at the right (x = 150); stand or sit with the back against it, looking left; pose WALL_SIT_SIDE. */
export const WALL: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 154, y1: 10, x2: 154, y2: 198, w: 8, tone: 'dim' },
];

/** Anchor point of a strap / rings / band hung from above (side view, in front of the figure). */
export const HIGH_ANCHOR_PT: Pt = [44, 14];
/** Side view: a beam at the top with an anchor at HIGH_ANCHOR_PT; straps are cables from it to the hands. */
export const HIGH_ANCHOR: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 10, y1: 8, x2: 120, y2: 8, w: 5, tone: 'dim' },
  { t: 'circle', cx: HIGH_ANCHOR_PT[0], cy: HIGH_ANCHOR_PT[1], r: 4, fill: true },
];
/** Anchor point of a band tied low in front of the figure (door anchor, rack foot). */
export const LOW_ANCHOR_PT: Pt = [16, 150];
/** Side view: a post at the left with a band anchor at LOW_ANCHOR_PT (band rows, band presses facing away use a mirrored anchor). */
export const LOW_ANCHOR: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 10, y1: 60, x2: 10, y2: 198, w: 6, tone: 'dim' },
  { t: 'circle', cx: LOW_ANCHOR_PT[0], cy: LOW_ANCHOR_PT[1], r: 4, fill: true },
];

/** Pivot of the landmine on the floor, at the right. */
export const LANDMINE_PIVOT: Pt = [188, 192];
/** Side view: landmine pivot at the bottom right; the bar is a part line from LANDMINE_PIVOT to the hands, with a plate disc near the hands (T-bar row). */
export const LANDMINE: SceneEl[] = [
  { t: 'floor' },
  { t: 'circle', cx: LANDMINE_PIVOT[0], cy: LANDMINE_PIVOT[1], r: 5, fill: true },
];
