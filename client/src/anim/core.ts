/**
 * Animated figures, the shared part: an articulated figure (13 joints) described by two poses in a
 * 200×200 box; the SVG interpolates between the two (SMIL), back and forth.
 * Front view: x = 100 is the axis of symmetry. Side view: the figure looks to the left.
 * Coordinates: x to the right, y DOWN (SVG); the floor is the line y = 198.
 */
export type Pt = [number, number];
export const JOINTS = ['head', 'neck', 'hip', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'knL', 'ftL', 'knR', 'ftR'] as const;
export type Joint = (typeof JOINTS)[number];
export type Pose = Record<Joint, Pt>;
export type Hand = 'haL' | 'haR';

/** Segments drawn (polylines). The "R" limbs go behind in side view. */
export const SEGMENTS: Joint[][] = [
  ['hip', 'knR', 'ftR'],
  ['neck', 'shR', 'elR', 'haR'],
  ['neck', 'hip'],
  ['hip', 'knL', 'ftL'],
  ['neck', 'shL', 'elL', 'haL'],
];
export const FAR_SEGMENTS = new Set([0, 1]);

/**
 * Where a moving part is attached, resolved in each pose:
 * - a joint name: follows the joint;
 * - a point [x, y]: fixed (a pulley, a pivot, an anchor);
 * - { j, off }: a joint plus a fixed offset (a plate resting on the hips: { j: 'hip', off: [0, -10] });
 * - { along: [j1, j2, t] }: the point t of the way from j1 to j2 (t = 0.5: the middle of the hands);
 * - { per: [a, b] }: one point given per pose (a dumbbell held against the chest that moves with it).
 */
export type Anchor = Joint | Pt | { j: Joint; off: Pt } | { along: [Joint, Joint, number] } | { per: [Pt, Pt] };

/** Things held in a hand (`at` is always a hand; the drawn foot is the one exception). */
export type Prop =
  | {
      kind: 'dumbbell';
      at: Hand;
      /** 'h': dumbbell seen from the front (horizontal bar); 'v': seen from the side (disc) */
      orient: 'h' | 'v';
    }
  /** ab wheel seen from the side, the axle in the hand */
  | { kind: 'wheel'; at: Hand }
  /** drawn foot: a line from the ankle (the `ft` point, here the heel) to a toe tip that does not move */
  | { kind: 'foot'; at: 'ftL' | 'ftR'; toe: Pt }
  /** kettlebell: the handle in the hand, the bell continues the forearm (elbow → hand) */
  | { kind: 'kettlebell'; at: Hand }
  /**
   * barbell. 'side': a big plate (r 13) at the hand `at`. 'front': a bar through BOTH hands
   * (whatever `at` says), centred between them, `len` from the centre to each end (84 by default:
   * a full bar; about 50 for an EZ bar), with a plate near each end.
   */
  | { kind: 'barbell'; at: Hand; view: 'front' | 'side'; len?: number }
  /**
   * handle of a cable or a machine (lat bar, triceps bar, rope, grips). 'side': a yellow knob at the
   * hand. 'front': a short bar through both hands, `len` from their middle to each end
   * (default: 10 past each hand).
   */
  | { kind: 'handle'; at: Hand; view: 'front' | 'side'; len?: number };

/**
 * Moving equipment that is not a hand-held object: machine arms, sleds, pads, cables, bands, a plate
 * on the hips, a ball… Each end follows an Anchor. Drawn behind the figure unless `front` is set.
 */
export type Part =
  /** a straight piece of equipment between two anchors; strong (yellow, default) or dim (structure), w = 6 by default */
  | { kind: 'line'; a: Anchor; b: Anchor; w?: number; tone?: 'strong' | 'dim'; front?: boolean }
  /** cable, band or strap: a thin line from a fixed point to a joint (or between two joints) */
  | { kind: 'cable'; from: Anchor; to: Anchor; front?: boolean }
  /** a disc: a plate (fill + hole), a ball or a roller (fill: false → an outline), r in px */
  | { kind: 'disc'; at: Anchor; r: number; fill?: boolean; hole?: boolean; tone?: 'strong' | 'dim'; w?: number; front?: boolean }
  /** a dumbbell anywhere (held against the chest, resting on the thighs…) */
  | { kind: 'dumbbell'; at: Anchor; orient: 'h' | 'v'; front?: boolean }
  /** a kettlebell held by the handle at the anchor, the bell hanging below it */
  | { kind: 'kettlebell'; at: Anchor; front?: boolean };

export type SceneEl =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w?: number; tone?: 'ember' | 'dim' }
  /** a static circle: pulley wheel, stability ball, pivot, stored plate. fill → yellow disc; otherwise an outline */
  | { t: 'circle'; cx: number; cy: number; r: number; w?: number; tone?: 'ember' | 'dim'; fill?: boolean }
  | { t: 'floor' };

export interface Anim {
  /** for every new animation: the slug of its catalogue entry */
  slug: string;
  /** the French name of the exercise */
  label: string;
  view: 'front' | 'side';
  /** duration of one back-and-forth, in seconds */
  dur: number;
  poses: [Pose, Pose];
  props?: Prop[];
  parts?: Part[];
  scene?: SceneEl[];
  /** share of the cycle spent going from pose A to pose B (0.5 by default: symmetric back-and-forth) */
  split?: number;
}

export function pointsOf(pose: Pose, joints: readonly Joint[]): string {
  return joints.map((j) => `${pose[j][0]},${pose[j][1]}`).join(' ');
}

/** Half a figure: the trunk and ONE side (the left / near one). */
export type Half = { head: Pt; neck: Pt; hip: Pt; sh: Pt; el: Pt; ha: Pt; kn: Pt; ft: Pt };
export type SideHalf = Half & Partial<Pick<Pose, 'shR' | 'elR' | 'haR' | 'knR' | 'ftR'>>;

/** Mirror of a point around x = 100. */
export const mx = ([x, y]: Pt): Pt => [200 - x, y];
/** Symmetric front view: the left side is described, the right one is its mirror. */
export function sym(h: Half): Pose {
  return {
    head: h.head, neck: h.neck, hip: h.hip,
    shL: h.sh, elL: h.el, haL: h.ha, shR: mx(h.sh), elR: mx(h.el), haR: mx(h.ha),
    knL: h.kn, ftL: h.ft, knR: mx(h.kn), ftR: mx(h.ft),
  };
}
/** A point moved by (dx, dy). */
export const shift = ([x, y]: Pt, dx: number, dy: number): Pt => [x + dx, y + dy];
/** Side view: the far limb copies the near one, slightly offset (override shR… ftR to move it on its own). */
export function side(h: SideHalf, off: Pt = [4, -3]): Pose {
  const [dx, dy] = off;
  return {
    head: h.head, neck: h.neck, hip: h.hip,
    shL: h.sh, elL: h.el, haL: h.ha,
    shR: h.shR ?? shift(h.sh, dx, dy), elR: h.elR ?? shift(h.el, dx, dy), haR: h.haR ?? shift(h.ha, dx, dy),
    knL: h.kn, ftL: h.ft,
    knR: h.knR ?? shift(h.kn, dx, dy), ftR: h.ftR ?? shift(h.ft, dx, dy),
  };
}
/** Moves a whole half figure by (dx, dy). */
export function moveHalf<T extends Partial<Record<string, Pt>>>(h: T, dx: number, dy: number): T {
  return Object.fromEntries(Object.entries(h).map(([k, p]) => [k, p ? shift(p, dx, dy) : p])) as T;
}
/** The point at `len` px from `from`, in direction `deg` (0 = right, 90 = down, 180 = left, 270 = up). Rounded to 0.5. */
export function polar(from: Pt, deg: number, len: number): Pt {
  const r = (deg * Math.PI) / 180;
  const round = (v: number) => Math.round(v * 2) / 2;
  return [round(from[0] + Math.cos(r) * len), round(from[1] + Math.sin(r) * len)];
}
export const lerpPt = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The pose t of the way from a to b (what the SVG shows at that moment, timing aside). */
export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return Object.fromEntries(JOINTS.map((j) => [j, lerpPt(a[j], b[j], t)])) as Pose;
}

/* ---------- proportions ---------- */

/** Segments whose length is checked; `side: false` = ignored in side view (the shoulders overlap there). */
export const LIMBS = [
  { name: 'neck', a: 'head', b: 'neck' },
  { name: 'trunk', a: 'neck', b: 'hip' },
  { name: 'shoulder', a: 'neck', b: 'shL', side: false },
  { name: 'upperArm', a: 'shL', b: 'elL' },
  { name: 'forearm', a: 'elL', b: 'haL' },
  { name: 'upperArmR', a: 'shR', b: 'elR' },
  { name: 'forearmR', a: 'elR', b: 'haR' },
  { name: 'thigh', a: 'hip', b: 'knL' },
  { name: 'shin', a: 'knL', b: 'ftL' },
  { name: 'thighR', a: 'hip', b: 'knR' },
  { name: 'shinR', a: 'knR', b: 'ftR' },
] as const satisfies readonly { name: string; a: Joint; b: Joint; side?: boolean }[];
export type LimbName = (typeof LIMBS)[number]['name'];

/**
 * Reference lengths, in px, of the figure (taken from the standing figures of the legacy set).
 * Side view: every segment in the plane of the picture. Front view: the hip is a single point in
 * the middle, so the thigh starts there; the shoulder is the neck → shoulder offset.
 */
export const PROPORTIONS = {
  side: { neck: 14, trunk: 64, upperArm: 30, forearm: 30, thigh: 40, shin: 38 },
  front: { neck: 14, trunk: 60, shoulder: 21, upperArm: 28, forearm: 27, thigh: 36, shin: 33 },
} as const;

/** Reference length of a segment for a view, or undefined when it is not checked in that view. */
export function refLength(view: 'front' | 'side', limb: LimbName): number | undefined {
  const base = limb.replace(/R$/, '') as keyof (typeof PROPORTIONS)['front'];
  return (PROPORTIONS[view] as Record<string, number>)[base];
}

/** Length of every segment of a pose, rounded to 0.1 px: the dev-time check of a figure. */
export function limbLengths(pose: Pose): Record<LimbName, number> {
  return Object.fromEntries(LIMBS.map((l) => [l.name, Math.round(Math.hypot(pose[l.a][0] - pose[l.b][0], pose[l.a][1] - pose[l.b][1]) * 10) / 10])) as Record<LimbName, number>;
}

/* ---------- drawing of props and parts ---------- */

/** A primitive drawn for a prop or a part; the same list (same order, same kinds) for both poses, so it can be animated. */
export type Shape =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w?: number; cls: string }
  | { t: 'circle'; cx: number; cy: number; r: number; w?: number; cls: string; fill?: 'none' };

export function resolveAnchor(pose: Pose, at: Anchor, which: 0 | 1): Pt {
  if (typeof at === 'string') return pose[at];
  if (Array.isArray(at)) return at;
  if ('j' in at) return shift(pose[at.j], at.off[0], at.off[1]);
  if ('along' in at) return lerpPt(pose[at.along[0]], pose[at.along[1]], at.along[2]);
  return at.per[which];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const line = (a: Pt, b: Pt, cls: string, w?: number): Shape => ({ t: 'line', x1: r2(a[0]), y1: r2(a[1]), x2: r2(b[0]), y2: r2(b[1]), w, cls });
const circle = ([cx, cy]: Pt, r: number, cls: string): Shape => ({ t: 'circle', cx: r2(cx), cy: r2(cy), r, cls });
function unit(from: Pt, to: Pt, fallback: Pt): Pt {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const d = Math.hypot(dx, dy);
  return d < 0.01 ? fallback : [dx / d, dy / d];
}
const along = (p: Pt, u: Pt, k: number): Pt => [p[0] + u[0] * k, p[1] + u[1] * k];

function dumbbell(p: Pt, orient: 'h' | 'v'): Shape[] {
  return orient === 'h'
    ? [line(shift(p, -11, 0), shift(p, 11, 0), 'prop', 4), circle(shift(p, -10, 0), 5, 'prop-fill'), circle(shift(p, 10, 0), 5, 'prop-fill')]
    : [circle(p, 7, 'prop-fill'), circle(p, 2, 'prop-hole')];
}
function kettlebell(handle: Pt, dir: Pt): Shape[] {
  const bell = along(handle, dir, 11);
  return [line(handle, bell, 'prop', 4), circle(bell, 8, 'prop-fill')];
}
/** A bar of half-length len centred between the two hands, with optional plates near the ends. */
function frontBar(pose: Pose, len: number, plate: number): Shape[] {
  const c = lerpPt(pose.haL, pose.haR, 0.5);
  const u = unit(pose.haL, pose.haR, [1, 0]);
  const n: Pt = [-u[1], u[0]];
  const shapes = [line(along(c, u, -len), along(c, u, len), 'prop', 4)];
  if (plate > 0) for (const s of [-1, 1]) {
    const at = along(c, u, s * (len - 7));
    shapes.push(line(along(at, n, -plate), along(at, n, plate), 'prop', 7));
  }
  return shapes;
}

function propShapes(p: Prop, pose: Pose): Shape[] {
  switch (p.kind) {
    case 'dumbbell':
      return dumbbell(pose[p.at], p.orient);
    case 'wheel':
      return [circle(pose[p.at], 9, 'prop-fill'), circle(pose[p.at], 3, 'prop-hole')];
    case 'foot':
      return [line(pose[p.at], p.toe, 'limb')];
    case 'kettlebell': {
      const el = p.at === 'haL' ? pose.elL : pose.elR;
      return kettlebell(pose[p.at], unit(el, pose[p.at], [0, 1]));
    }
    case 'barbell':
      if (p.view === 'side') return [circle(pose[p.at], 13, 'prop-fill'), circle(pose[p.at], 3, 'prop-hole')];
      return frontBar(pose, p.len ?? 84, (p.len ?? 84) >= 70 ? 13 : 9);
    case 'handle': {
      if (p.view === 'side') return [circle(pose[p.at], 5.5, 'prop-fill')];
      const half = Math.hypot(pose.haR[0] - pose.haL[0], pose.haR[1] - pose.haL[1]) / 2;
      return frontBar(pose, p.len ?? half + 10, 0);
    }
  }
}

function partShapes(p: Part, pose: Pose, which: 0 | 1): Shape[] {
  const tone = (t?: 'strong' | 'dim') => (t === 'dim' ? 'scene-dim' : 'scene-strong');
  switch (p.kind) {
    case 'line':
      return [line(resolveAnchor(pose, p.a, which), resolveAnchor(pose, p.b, which), tone(p.tone), p.w ?? 6)];
    case 'cable':
      return [line(resolveAnchor(pose, p.from, which), resolveAnchor(pose, p.to, which), 'cable', 3)];
    case 'disc': {
      const at = resolveAnchor(pose, p.at, which);
      if (p.fill === false) return [{ ...circle(at, p.r, tone(p.tone)), w: p.w ?? 4, fill: 'none' }] as Shape[];
      return p.hole === false ? [circle(at, p.r, 'prop-fill')] : [circle(at, p.r, 'prop-fill'), circle(at, Math.max(2, Math.round(p.r / 4)), 'prop-hole')];
    }
    case 'dumbbell':
      return dumbbell(resolveAnchor(pose, p.at, which), p.orient);
    case 'kettlebell':
      return kettlebell(resolveAnchor(pose, p.at, which), [0, 1]);
  }
}

/** Everything drawn besides the figure and the static scene, for one pose, in three layers. */
export function shapesOf(anim: Anim, pose: Pose, which: 0 | 1): { back: Shape[]; props: Shape[]; front: Shape[] } {
  const parts = anim.parts ?? [];
  return {
    back: parts.filter((p) => !p.front).flatMap((p) => partShapes(p, pose, which)),
    props: (anim.props ?? []).flatMap((p) => propShapes(p, pose)),
    front: parts.filter((p) => p.front).flatMap((p) => partShapes(p, pose, which)),
  };
}

/** Every coordinate of a shape (for the "inside the box" checks). */
export function shapePoints(s: Shape): Pt[] {
  return s.t === 'line' ? [[s.x1, s.y1], [s.x2, s.y2]] : [[s.cx - s.r, s.cy - s.r], [s.cx + s.r, s.cy + s.r]];
}
