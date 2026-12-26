import { describe, expect, test } from 'vitest';
import { ANIMS, ANIM_LIST, JOINTS, SEGMENTS, pointsOf, type Pose } from './catalog';

/** slugs set by the server seed (server/src/seed.ts) */
const SEEDED = ['pullup', 'negative-pullup', 'chinup', 'chest-row', 'reverse-fly', 'incline-curl', 'leg-raise', 'dip', 'incline-press', 'shoulder-press', 'lateral-raise', 'plank', 'inverted-row', 'standing-curl', 'ab-wheel',
  'hammer-curl', 'triceps-extension', 'deficit-pushup', 'long-plank', 'bulgarian-split-squat', 'rdl', 'goblet-squat', 'calf-raise'];

describe('catalogue', () => {
  test('every seeded exercise has its animation', () => {
    for (const slug of SEEDED) expect(ANIMS[slug], slug).toBeDefined();
  });

  test('every animation has two complete poses and a duration', () => {
    for (const a of ANIM_LIST) {
      expect(a.poses).toHaveLength(2);
      for (const pose of a.poses) for (const j of JOINTS) expect(pose[j], `${a.slug}.${j}`).toHaveLength(2);
      expect(a.dur).toBeGreaterThan(0);
      expect(a.label.length).toBeGreaterThan(0);
    }
  });

  test('the out/back split, when given, stays strictly between 0 and 1', () => {
    for (const a of ANIM_LIST) if (a.split !== undefined) {
      expect(a.split, a.slug).toBeGreaterThan(0);
      expect(a.split, a.slug).toBeLessThan(1);
    }
    // negatives: the way down (pose A → B) takes more than half of the cycle
    expect(ANIMS['negative-pullup'].split).toBeGreaterThan(0.5);
  });

  test('props are attached to a hand, the drawn foot to an ankle', () => {
    for (const a of ANIM_LIST) for (const p of a.props ?? []) {
      expect(p.kind === 'foot' ? ['ftL', 'ftR'] : ['haL', 'haR'], `${a.slug}.${p.kind}`).toContain(p.at);
    }
  });

  test('all coordinates stay inside the 200×200 box', () => {
    for (const a of ANIM_LIST) for (const pose of a.poses) for (const j of JOINTS) {
      const [x, y] = pose[j];
      expect(x, `${a.slug}.${j}.x`).toBeGreaterThanOrEqual(0);
      expect(x, `${a.slug}.${j}.x`).toBeLessThanOrEqual(200);
      expect(y, `${a.slug}.${j}.y`).toBeGreaterThanOrEqual(0);
      expect(y, `${a.slug}.${j}.y`).toBeLessThanOrEqual(200);
    }
  });
});

describe('postures', () => {
  test('the reverse fly is done bent over, in side view, and does not copy the lateral raises', () => {
    const a = ANIMS['reverse-fly'];
    expect(a.view).toBe('side');
    for (const pose of a.poses) {
      const [nx, ny] = pose.neck;
      const [hx, hy] = pose.hip;
      // the trunk is closer to horizontal than to vertical
      expect(Math.abs(ny - hy)).toBeLessThan(Math.abs(nx - hx) * 0.6);
    }
    expect(a.poses).not.toEqual(ANIMS['lateral-raise'].poses);
  });

  test('the plank is held facing the floor: forearms towards the head, knee towards the floor', () => {
    const a = ANIMS['plank'];
    for (const pose of a.poses) {
      const [headX] = pose.head;
      const [hipX, hipY] = pose.hip;
      const [elX, elY] = pose.elL;
      const [haX, haY] = pose.haL;
      const [knX, knY] = pose.knL;
      const [ftX, ftY] = pose.ftL;
      const forward = Math.sign(headX - hipX); // direction of the gaze
      expect(Math.sign(haX - elX), 'forearm pointing towards the head').toBe(forward);
      expect(Math.abs(haY - elY), 'forearm resting on the floor').toBeLessThanOrEqual(2);
      // the knee is on the hip→foot line or slightly towards the floor (never towards the sky)
      const lineY = hipY + ((knX - hipX) / (ftX - hipX)) * (ftY - hipY);
      expect(knY).toBeGreaterThanOrEqual(lineY - 0.5);
    }
  });
});

describe('postures', () => {
  test('the wheel is done kneeling, in side view: knee on the floor, the hands roll forward and the hips open', () => {
    const a = ANIMS['ab-wheel'];
    expect(a.view).toBe('side');
    expect(a.props?.some((p) => p.kind === 'wheel')).toBe(true);
    const [start, out] = a.poses;
    for (const pose of a.poses) {
      expect(pose.knL[1], 'knee on the floor').toBeGreaterThanOrEqual(186);
      expect(pose.haL[1], 'wheel on the floor').toBeGreaterThanOrEqual(184);
    }
    const forward = Math.sign(start.head[0] - start.hip[0]); // direction of the gaze
    expect(Math.sign(out.haL[0] - start.haL[0]), 'the hands move forward').toBe(forward);
    expect(Math.abs(out.haL[0] - start.haL[0])).toBeGreaterThan(40);
    // at the end of the movement, the hips are lower and further in front of the knee
    expect(out.hip[1]).toBeGreaterThan(start.hip[1]);
    expect(Math.abs(out.hip[0] - out.knL[0])).toBeGreaterThan(Math.abs(start.hip[0] - start.knL[0]));
  });
});

describe('postures of the reinforced program', () => {
  const FLOOR = 198;
  test('the hammer curl alternates arms and does not copy the standing curl', () => {
    const [a, b] = ANIMS['hammer-curl'].poses;
    expect(a.haL[1]).toBeLessThan(a.haR[1] - 30); // left arm up, right arm down
    expect(b.haR[1]).toBeLessThan(b.haL[1] - 30); // then the reverse
    expect(ANIMS['hammer-curl'].poses).not.toEqual(ANIMS['standing-curl'].poses);
  });

  test('the triceps extension keeps the elbow overhead, only the hand moves', () => {
    const [down, up] = ANIMS['triceps-extension'].poses;
    for (const pose of [down, up]) expect(pose.elL[1]).toBeLessThan(pose.shL[1] - 20);
    expect(down.elL).toEqual(up.elL);
    expect(up.haL[1]).toBeLessThan(up.elL[1] - 20); // arm straight towards the ceiling
    expect(down.haL[1]).toBeGreaterThan(up.haL[1] + 25); // dumbbell lowered behind the head
  });

  test('push-ups on handles lower the chest to hand level, hands raised and fixed', () => {
    const [top, bottom] = ANIMS['deficit-pushup'].poses;
    expect(top.haL).toEqual(bottom.haL);
    expect(top.haL[1], 'hands on the handles, not on the floor').toBeLessThanOrEqual(FLOOR - 20);
    expect(top.ftL).toEqual(bottom.ftL);
    expect(bottom.shL[1], 'top of the arm at hand level at the bottom').toBeGreaterThanOrEqual(bottom.haL[1] - 6);
    expect(top.shL[1]).toBeLessThan(bottom.shL[1] - 40);
  });

  test('the long-lever plank puts the elbows further forward than the plank does', () => {
    for (const pose of ANIMS['long-plank'].poses) {
      const forward = Math.sign(pose.head[0] - pose.hip[0]);
      expect((pose.elL[0] - pose.shL[0]) * forward).toBeGreaterThan(12);
      expect(Math.abs(pose.haL[1] - pose.elL[1])).toBeLessThanOrEqual(2);
    }
    const plank = ANIMS['plank'].poses[0];
    expect(Math.abs(plank.elL[0] - plank.shL[0])).toBeLessThanOrEqual(2);
  });

  test('the Bulgarian split squat keeps the rear foot on the bench and the front foot on the floor while the hip goes down', () => {
    const a = ANIMS['bulgarian-split-squat'];
    expect(a.view).toBe('side');
    const [up, down] = a.poses;
    for (const pose of [up, down]) {
      expect(pose.ftL[1], 'front foot on the floor').toBeGreaterThanOrEqual(194);
      expect(pose.ftR[1], 'rear foot raised').toBeLessThanOrEqual(160);
    }
    expect(up.ftL).toEqual(down.ftL);
    expect(up.ftR).toEqual(down.ftR);
    expect(down.hip[1]).toBeGreaterThan(up.hip[1] + 20);
  });

  test('the stiff-leg deadlift is a hip hinge: the trunk tips over, the hips do not go down', () => {
    const [up, hinge] = ANIMS['rdl'].poses;
    expect(Math.abs(hinge.hip[1] - up.hip[1])).toBeLessThanOrEqual(8);
    expect(hinge.neck[1]).toBeGreaterThan(up.neck[1] + 30);
    expect(hinge.haL[1]).toBeGreaterThan(up.haL[1] + 30);
    expect(Math.abs(hinge.knL[1] - up.knL[1])).toBeLessThanOrEqual(6); // knees barely bent
  });

  test('the goblet squat lowers the hips to knee height, feet fixed, dumbbell against the chest', () => {
    const a = ANIMS['goblet-squat'];
    const [up, down] = a.poses;
    expect(up.ftL).toEqual(down.ftL);
    expect(down.hip[1]).toBeGreaterThan(up.hip[1] + 25);
    expect(Math.abs(down.hip[1] - down.knL[1])).toBeLessThanOrEqual(8);
    for (const pose of [up, down]) expect(Math.abs(pose.haL[1] - pose.shL[1])).toBeLessThanOrEqual(20);
    expect(a.props).toHaveLength(1);
  });

  test('calf raises keep the toes on the step: the heel goes below then above', () => {
    const a = ANIMS['calf-raise'];
    const [low, high] = a.poses;
    const foot = a.props?.find((p) => p.kind === 'foot');
    expect(foot, 'a drawn foot, otherwise the figure floats above the step').toBeDefined();
    if (foot?.kind !== 'foot') return;
    const [toeX, toeY] = foot.toe;
    const step = a.scene?.find((el) => el.t === 'line' && el.tone === 'ember');
    if (step?.t !== 'line') throw new Error('marche absente du décor');
    expect(toeX, 'toes above the step').toBeGreaterThanOrEqual(Math.min(step.x1, step.x2));
    expect(toeX).toBeLessThanOrEqual(Math.max(step.x1, step.x2));
    expect(Math.abs(toeY - (step.y1 - (step.w ?? 6) / 2)), 'toes resting on top of the step').toBeLessThanOrEqual(2);
    expect(low[foot.at][0], 'heel in the air, past the edge').toBeGreaterThan(Math.max(step.x1, step.x2));
    expect(low[foot.at][1], 'heel below the toes at the bottom').toBeGreaterThan(toeY + 3);
    expect(high[foot.at][1], 'heel well above at the top').toBeLessThan(toeY - 10);
    expect(low.hip[1] - high.hip[1]).toBeGreaterThan(10); // the whole body rises with the heel
    // the foot keeps roughly its length
    const len = ([x, y]: number[]) => Math.hypot(x - toeX, y - toeY);
    expect(Math.abs(len(low[foot.at]) - len(high[foot.at]))).toBeLessThanOrEqual(3);
  });
});

describe('pointsOf', () => {
  test('serialises a segment as a list of SVG points', () => {
    const pose = Object.fromEntries(JOINTS.map((j) => [j, [1, 2]])) as Pose;
    pose.neck = [10, 20];
    pose.hip = [30, 40.5];
    expect(pointsOf(pose, ['neck', 'hip'])).toBe('10,20 30,40.5');
    expect(SEGMENTS.some((s) => s[0] === 'neck' && s[1] === 'hip')).toBe(true);
  });
});

/* ---------- the sets: structure, drawing, proportions, link with the catalogue ---------- */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseAnim } from './ExerciseAnim';
import { ANIM_SETS } from './catalog';
import { LIMBS, limbLengths, refLength, shapePoints, shapesOf, type Anim, type Pt } from './core';
import { CATALOG } from '../../../server/src/catalog/index.ts';

const inBox = ([x, y]: Pt) => x >= 0 && x <= 200 && y >= 0 && y <= 200;
const ARM = /Arm|forearm/;

/** Legacy figures drawn before the proportions were fixed; new figures never go in here. */
const PROPORTION_EXEMPT: Record<string, string> = {
  'ab-wheel': 'short trunk, long forearms',
  chinup: 'forearms stretched at the top',
  dip: 'wide shoulders',
  'incline-curl': 'long shins (high bench)',
  'incline-press': 'long shins (high bench)',
  'inverted-row': 'short thighs',
  'long-plank': 'long upper arms',
  plank: 'long upper arms',
  'reverse-fly': 'long neck',
  row: 'kneeling leg drawn long, far shin short',
  'shoulder-press': 'long shins (high stool)',
};
/** Legacy figures whose segments change length between the poses (arms swinging out of the picture plane). */
const STRETCH_EXEMPT: Record<string, string> = {
  chinup: 'the upper arms point at the viewer at the top',
  'reverse-fly': 'the arms open out of the picture plane',
};

/** The problems of a figure's proportions, empty when it is fine (the check every set author relies on). */
function proportionProblems(a: Anim): string[] {
  const out: string[] = [];
  const [la, lb] = a.poses.map(limbLengths);
  for (const l of LIMBS) {
    const ref = refLength(a.view, l.name);
    if (ref === undefined) continue;
    if (!STRETCH_EXEMPT[a.slug] && Math.abs(la[l.name] - lb[l.name]) > 0.25 * Math.max(la[l.name], lb[l.name])) out.push(`${l.name} changes length between the poses (${la[l.name]} → ${lb[l.name]})`);
    if (PROPORTION_EXEMPT[a.slug]) continue;
    // a limb can look shorter (it points towards the viewer), never longer
    const min = ARM.test(l.name) || a.view === 'front' ? (l.name === 'trunk' || l.name === 'neck' ? 0.75 : 0.5) : 0.75;
    for (const [i, len] of [la[l.name], lb[l.name]].entries()) {
      if (len > ref * 1.25) out.push(`${l.name} too long in pose ${'AB'[i]} (${len}, reference ${ref})`);
      if (len < ref * min) out.push(`${l.name} too short in pose ${'AB'[i]} (${len}, reference ${ref})`);
    }
  }
  return out;
}

describe('animation sets', () => {
  test('slugs are unique across all the sets, and ANIM_LIST is the sets in order', () => {
    const all = Object.values(ANIM_SETS).flat();
    expect(new Set(all.map((a) => a.slug)).size).toBe(all.length);
    expect(ANIM_LIST.map((a) => a.slug)).toEqual(all.map((a) => a.slug));
    expect(ANIM_SETS.legacy).toHaveLength(24);
  });

  test('every animation renders, still and animated, with all its props, parts and scene', () => {
    for (const a of ANIM_LIST) {
      for (const frame of [undefined, 0, 0.5, 1]) {
        const html = renderToStaticMarkup(createElement(ExerciseAnim, { slug: a.slug, frame }));
        expect(html, a.slug).toContain('<svg');
        expect(html, a.slug).not.toContain('NaN');
      }
    }
  });

  test('props and parts give the same shapes in both poses (otherwise they cannot be animated)', () => {
    for (const a of ANIM_LIST) {
      const sa = shapesOf(a, a.poses[0], 0);
      const sb = shapesOf(a, a.poses[1], 1);
      for (const k of ['back', 'props', 'front'] as const) expect(sb[k].map((s) => s.t + s.cls), `${a.slug}.${k}`).toEqual(sa[k].map((s) => s.t + s.cls));
    }
  });

  test('props, parts and scene elements stay inside the 200×200 box', () => {
    for (const a of ANIM_LIST) {
      for (const [i, pose] of a.poses.entries()) {
        const s = shapesOf(a, pose, i as 0 | 1);
        for (const shape of [...s.back, ...s.props, ...s.front]) for (const p of shapePoints(shape)) expect(inBox(p), `${a.slug} ${shape.cls} ${p}`).toBe(true);
      }
      for (const el of a.scene ?? []) {
        if (el.t === 'line') expect(inBox([el.x1, el.y1]) && inBox([el.x2, el.y2]), `${a.slug} scene line`).toBe(true);
        if (el.t === 'circle') expect(inBox([el.cx - el.r, el.cy - el.r]) && inBox([el.cx + el.r, el.cy + el.r]), `${a.slug} scene circle`).toBe(true);
      }
    }
  });

  test('proportions: every segment keeps its length between the poses and stays close to the reference figure', () => {
    const problems = ANIM_LIST.map((a) => [a.slug, proportionProblems(a)] as const).filter(([, p]) => p.length > 0);
    expect(Object.fromEntries(problems)).toEqual({});
  });

  test('the exemption lists only name legacy figures', () => {
    for (const slug of [...Object.keys(PROPORTION_EXEMPT), ...Object.keys(STRETCH_EXEMPT)]) expect(ANIM_SETS.legacy.map((a) => a.slug)).toContain(slug);
  });

  test('every catalogue entry that names a figure names one that exists', () => {
    const missing = CATALOG.filter((e) => e.anim !== null && !ANIMS[e.anim]).map((e) => `${e.slug} → ${e.anim}`);
    expect(missing).toEqual([]);
    // new figures take the slug of their catalogue entry
    for (const [set, list] of Object.entries(ANIM_SETS)) if (set !== 'legacy') for (const a of list) {
      const entry = CATALOG.find((e) => e.slug === a.slug);
      expect(entry, `${a.slug} has a catalogue entry of the same slug`).toBeDefined();
      expect(entry?.anim, `${a.slug}: its entry points to it`).toBe(a.slug);
      expect(entry?.name, `${a.slug}: the label is the French name of the exercise`).toBe(a.label);
      // set `pilates` holds the Pilates figures, set `cardio` the cardio ones, every other set the strength figures of its group
      const discipline = entry?.discipline ?? 'strength';
      const home = discipline === 'strength' ? entry?.group : discipline;
      expect(home, `${a.slug} is in the set of its ${discipline === 'strength' ? 'group' : 'discipline'} (${home})`).toBe(set);
    }
  });
});

/* ---------- the reformer and the bike ---------- */

import { BIKE, BIKE_CRANK, BIKE_HANDLEBAR, BIKE_PEDAL_R, BIKE_SADDLE, REFORMER, REFORMER_BOX_H, REFORMER_DECK_Y, REFORMER_FOOTBAR, REFORMER_RISER, footbarToe, reformerRole } from './scenes';
import type { Part } from './core';

describe('reformer and bike', () => {
  const pilates = CATALOG.filter((e) => e.discipline === 'pilates');
  const figure = (slug: string) => ANIMS[slug];
  const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  /** the shapes of the parts of one role, in pose A and pose B */
  const roleShapes = (a: Anim, role: 'carriage' | 'box' | 'strap') => {
    const parts = (a.parts ?? []).filter((p) => reformerRole(p) === role);
    const only = { ...a, parts, props: [] };
    return [0, 1].map((i) => { const s = shapesOf(only, a.poses[i], i as 0 | 1); return [...s.back, ...s.front]; });
  };

  test('every Pilates figure stands on the reformer', () => {
    expect(pilates.length).toBeGreaterThan(0);
    for (const e of pilates) {
      const a = figure(e.slug);
      expect(a.scene, e.slug).toBe(REFORMER);
      expect((a.parts ?? []).some((p) => reformerRole(p) === 'carriage'), `${e.slug} has a carriage`).toBe(true);
      // two figures face the viewer across the machine: the side splits, and the side arm pull kneeling sideways
      expect(a.view, e.slug).toBe(['reformer-side-splits', 'reformer-side-arm-pull'].includes(e.slug) ? 'front' : 'side');
    }
  });

  test('a figure has the box if and only if its entry needs it', () => {
    for (const e of pilates) {
      const hasBox = (figure(e.slug).parts ?? []).some((p) => reformerRole(p) === 'box');
      expect(hasBox, e.slug).toBe(e.equipment.includes('reformer-box'));
    }
  });

  test('no two Pilates figures are the same drawing', () => {
    const drawings = pilates.map((e) => { const a = figure(e.slug); return JSON.stringify({ view: a.view, poses: a.poses, props: a.props, parts: a.parts }); });
    expect(new Set(drawings).size).toBe(drawings.length);
  });

  test('a part not made by the reformer helpers has no role', () => {
    const plain: Part = { kind: 'line', a: [0, 0], b: [10, 10] };
    expect(reformerRole(plain)).toBeUndefined();
  });

  test('footwork: the feet stay on the footbar and the carriage carries the hips', () => {
    const a = figure('reformer-footwork-heels');
    const [p, q] = a.poses;
    expect(p.ftL).toEqual(q.ftL);
    expect(dist(p.ftL, REFORMER_FOOTBAR)).toBeLessThanOrEqual(3);
    const dx = q.hip[0] - p.hip[0];
    expect(Math.abs(dx)).toBeGreaterThan(20);
    expect(Math.abs(q.hip[1] - p.hip[1])).toBeLessThanOrEqual(2);
    const [sa, sb] = roleShapes(a, 'carriage');
    expect(sa.length).toBeGreaterThan(0);
    for (const [i, s] of sa.entries()) {
      const [from, to] = [shapePoints(s), shapePoints(sb[i])];
      for (const k of [0, 1]) {
        expect(Math.abs(to[k][0] - from[k][0] - dx), `carriage shape ${i}`).toBeLessThanOrEqual(1);
        expect(to[k][1], `carriage shape ${i} stays on the rails`).toBe(from[k][1]);
      }
    }
  });

  /** the head end of the carriage in pose A and pose B (its deck is the first carriage shape) */
  const carriageEnds = (a: Anim) => roleShapes(a, 'carriage').map((s) => Math.max(...shapePoints(s[0]).map(([x]) => x)));
  /** how far the knee of the near leg stands off the hip→foot line */
  const kneeOff = (pose: Pose) => {
    const [[hx, hy], [kx, ky], [fx, fy]] = [pose.hip, pose.knL, pose.ftL];
    return Math.abs((fx - hx) * (hy - ky) - (hx - kx) * (fy - hy)) / Math.hypot(fx - hx, fy - hy);
  };

  test('the footwork variations keep the feet on the footbar', () => {
    for (const slug of ['reformer-footwork-heels', 'reformer-footwork-toes', 'reformer-footwork-v', 'reformer-footwork-wide']) {
      const a = figure(slug);
      const [p, q] = a.poses;
      expect(p.ftL, slug).toEqual(q.ftL);
      expect(dist(p.ftL, REFORMER_FOOTBAR), slug).toBeLessThanOrEqual(3);
      const dx = q.hip[0] - p.hip[0];
      expect(Math.abs(dx), slug).toBeGreaterThan(20);
      expect(Math.abs(q.hip[1] - p.hip[1]), slug).toBeLessThanOrEqual(2);
      const [sa, sb] = roleShapes(a, 'carriage');
      expect(sa.length, slug).toBeGreaterThan(0);
      for (const [i, s] of sa.entries()) {
        const [from, to] = [shapePoints(s), shapePoints(sb[i])];
        for (const k of [0, 1]) {
          expect(Math.abs(to[k][0] - from[k][0] - dx), `${slug} carriage shape ${i}`).toBeLessThanOrEqual(1);
          expect(to[k][1], `${slug} carriage shape ${i} stays on the rails`).toBe(from[k][1]);
        }
      }
    }
  });

  test('single-leg footwork: one foot on the bar, the other leg off it', () => {
    const a = figure('reformer-footwork-single-leg');
    for (const pose of a.poses) {
      expect(dist(pose.ftL, REFORMER_FOOTBAR)).toBeLessThanOrEqual(3);
      expect(dist(pose.ftR, REFORMER_FOOTBAR)).toBeGreaterThan(15);
    }
    const [p, q] = a.poses;
    expect(Math.abs(q.hip[0] - p.hip[0]), 'the working leg pushes the carriage').toBeGreaterThan(20);
  });

  test('calf raises: legs straight, the carriage moves a little', () => {
    const a = figure('reformer-calf-raises');
    for (const pose of a.poses) expect(kneeOff(pose)).toBeLessThanOrEqual(4);
    const [ca, cb] = carriageEnds(a);
    expect(cb - ca).toBeGreaterThanOrEqual(4);
    expect(cb - ca).toBeLessThanOrEqual(14);
  });

  test('bridges: shoulders on the deck, feet on the bar, the hips rise', () => {
    for (const slug of ['reformer-bridge', 'reformer-single-leg-bridge']) {
      const a = figure(slug);
      const [p, q] = a.poses;
      expect(p.hip[1] - q.hip[1], `${slug}: the hip rises`).toBeGreaterThanOrEqual(20);
      for (const pose of a.poses) {
        expect(Math.abs(pose.neck[1] - REFORMER_DECK_Y), `${slug}: the shoulders stay on the deck`).toBeLessThanOrEqual(6);
        expect(dist(pose.ftL, REFORMER_FOOTBAR), `${slug}: a foot on the bar`).toBeLessThanOrEqual(3);
      }
    }
    for (const pose of figure('reformer-bridge').poses) expect(dist(pose.ftR, REFORMER_FOOTBAR), 'both feet on the bar').toBeLessThanOrEqual(8);
    for (const pose of figure('reformer-single-leg-bridge').poses) {
      expect(dist(pose.ftR, REFORMER_FOOTBAR), 'one leg off the bar').toBeGreaterThan(15);
      expect(REFORMER_DECK_Y - pose.ftR[1], 'that leg in the air').toBeGreaterThan(40);
    }
  });

  test('the footwork feet are placed from the footbar', () => {
    expect(footbarToe('heel')).toEqual([REFORMER_FOOTBAR[0] - 5, REFORMER_FOOTBAR[1] - 13]);
    expect(footbarToe('ball')).toEqual([REFORMER_FOOTBAR[0] - 10, REFORMER_FOOTBAR[1] + 9]);
    const toe = (slug: string) => (figure(slug).props ?? []).find((p) => p.kind === 'foot');
    for (const slug of ['reformer-footwork-heels', 'reformer-footwork-wide', 'reformer-footwork-single-leg']) expect(toe(slug), slug).toEqual({ kind: 'foot', at: 'ftL', toe: footbarToe('heel') });
    for (const slug of ['reformer-footwork-toes', 'reformer-footwork-v', 'reformer-bridge', 'reformer-single-leg-bridge']) expect(toe(slug), slug).toEqual({ kind: 'foot', at: 'ftL', toe: footbarToe('ball') });
  });

  /** the strap parts of a figure that end at `to` */
  const strapsTo = (a: Anim, to: string) => (a.parts ?? []).filter((p) => reformerRole(p) === 'strap' && p.kind === 'cable' && p.to === to);
  /** the head of the footwork figure, lying flat on the carriage */
  const lyingHead = () => figure('reformer-footwork-heels').poses[0].head;

  test('straps on the feet: a strap ends at a foot', () => {
    for (const slug of ['reformer-frog', 'reformer-leg-circles', 'reformer-leg-lowers', 'reformer-short-spine']) expect(strapsTo(figure(slug), 'ftL').length, slug).toBeGreaterThan(0);
  });

  test('straps in the hands: a strap ends at a hand', () => {
    for (const slug of ['reformer-hundred', 'reformer-coordination', 'reformer-supine-arm-pulls', 'reformer-supine-arm-circles']) expect(strapsTo(figure(slug), 'haL').length, slug).toBeGreaterThan(0);
  });

  test('the hundred and coordination lift the head and shoulders', () => {
    const head = lyingHead();
    for (const [i, pose] of figure('reformer-hundred').poses.entries()) expect(head[1] - pose.head[1], `hundred pose ${'AB'[i]}`).toBeGreaterThanOrEqual(8);
    expect(head[1] - figure('reformer-coordination').poses[1].head[1], 'coordination pose B').toBeGreaterThanOrEqual(8);
  });

  test('short spine rolls the hips over the shoulders', () => {
    const b = figure('reformer-short-spine').poses[1];
    expect(b.neck[1] - b.hip[1]).toBeGreaterThan(30);
  });

  test('seated and kneeling arm work: a strap in the hand, the trunk upright', () => {
    for (const slug of ['reformer-rowing-front', 'reformer-rowing-back', 'reformer-chest-expansion', 'reformer-biceps-curl', 'reformer-triceps-press', 'reformer-hug-a-tree', 'reformer-side-arm-pull']) {
      const a = figure(slug);
      expect(strapsTo(a, 'haL').length, `${slug}: a strap to the hand`).toBeGreaterThan(0);
      const p = a.poses[0];
      expect(Math.abs(p.neck[0] - p.hip[0]), `${slug}: upright in pose A`).toBeLessThan(Math.abs(p.neck[1] - p.hip[1]));
    }
  });

  test('kneeling ones kneel', () => {
    for (const slug of ['reformer-chest-expansion', 'reformer-side-arm-pull']) {
      for (const [i, pose] of figure(slug).poses.entries()) {
        expect(Math.abs(pose.knL[1] - REFORMER_DECK_Y), `${slug} pose ${'AB'[i]}: the knee on the carriage`).toBeLessThanOrEqual(6);
        expect(REFORMER_DECK_Y - pose.hip[1], `${slug} pose ${'AB'[i]}: the hip up`).toBeGreaterThan(30);
      }
    }
  });

  test('stomach massage: seated at the front, feet on the bar', () => {
    const trunkDeg = (p: Pose) => (Math.atan2(p.neck[1] - p.hip[1], p.neck[0] - p.hip[0]) * 180) / Math.PI;
    const [round, flat] = [figure('reformer-stomach-massage-round'), figure('reformer-stomach-massage-flat')];
    for (const a of [round, flat]) {
      // the foot end of the carriage: the left end of its deck (the first carriage shape)
      const footEnds = roleShapes(a, 'carriage').map((s) => Math.min(...shapePoints(s[0]).map(([x]) => x)));
      for (const [i, pose] of a.poses.entries()) {
        expect(dist(pose.ftL, REFORMER_FOOTBAR), `${a.slug} pose ${'AB'[i]}: near foot on the bar`).toBeLessThanOrEqual(3);
        expect(dist(pose.ftR, REFORMER_FOOTBAR), `${a.slug} pose ${'AB'[i]}: far foot on the bar`).toBeLessThanOrEqual(3);
        expect(pose.hip[0] - footEnds[i], `${a.slug} pose ${'AB'[i]}: seated at the front of the carriage`).toBeLessThanOrEqual(20);
      }
      expect(a.poses[1].hip[0] - a.poses[0].hip[0], `${a.slug}: the legs push the carriage out`).toBeGreaterThan(20);
    }
    for (const i of [0, 1]) expect(Math.abs(trunkDeg(round.poses[i]) - trunkDeg(flat.poses[i])), `pose ${'AB'[i]}`).toBeGreaterThan(10);
  });

  test('mermaid bends sideways, teaser balances in a V', () => {
    const [ma, mb] = figure('reformer-mermaid').poses;
    for (const pose of [ma, mb]) expect(dist(pose.haL, REFORMER_FOOTBAR), 'mermaid: a hand on the footbar').toBeLessThanOrEqual(4);
    expect(Math.abs(ma.neck[0] - ma.hip[0]), 'mermaid: upright in pose A').toBeLessThan(10);
    expect(mb.hip[0] - mb.neck[0], 'mermaid: bends towards the footbar in pose B').toBeGreaterThan(20);
    expect(mb.haR[1], 'mermaid: the other arm over the head').toBeLessThan(mb.head[1]);
    // pose A: the other hand rests on its knee, the arm hanging nearly straight (no loop of the elbow out to the side)
    expect(dist(ma.haR, ma.knR), 'mermaid: the other hand on the knee in pose A').toBeLessThanOrEqual(4);
    const elbowOut = Math.abs((ma.haR[0] - ma.shR[0]) * (ma.elR[1] - ma.shR[1]) - (ma.haR[1] - ma.shR[1]) * (ma.elR[0] - ma.shR[0])) / dist(ma.shR, ma.haR);
    expect(elbowOut, 'mermaid: the resting arm nearly straight in pose A').toBeLessThanOrEqual(8);
    const b = figure('reformer-teaser').poses[1];
    expect(b.head[1], 'teaser: the head above the hip').toBeLessThan(b.hip[1]);
    expect(b.ftL[1], 'teaser: the feet above the hip').toBeLessThan(b.hip[1]);
    expect(strapsTo(figure('reformer-teaser'), 'haL').length, 'teaser: a strap to the hand').toBeGreaterThan(0);
  });

  /** the figures of Task 8: on the long box, then on the short box across the carriage */
  const LONG_BOX = ['reformer-t-pull', 'reformer-swan', 'reformer-backstroke', 'reformer-hamstring-curl'];
  const SHORT_BOX = ['reformer-short-box-round-back', 'reformer-short-box-flat-back', 'reformer-short-box-side-reach'];
  /** how far the box reaches along the carriage, in pose A */
  const boxLength = (a: Anim) => { const xs = roleShapes(a, 'box')[0].flatMap((s) => shapePoints(s).map(([x]) => x)); return Math.max(...xs) - Math.min(...xs); };

  test('box exercises lie or sit on the box', () => {
    for (const slug of [...LONG_BOX, ...SHORT_BOX]) {
      const lift = REFORMER_DECK_Y - figure(slug).poses[0].hip[1];
      expect(Math.abs(lift - REFORMER_BOX_H), `${slug}: the hip on the box in pose A`).toBeLessThanOrEqual(6);
    }
    for (const slug of LONG_BOX) expect(boxLength(figure(slug)), `${slug}: the long box`).toBeGreaterThan(REFORMER_BOX_H * 2);
  });

  test('T pull opens the arms, swan lifts the chest', () => {
    const tPull = figure('reformer-t-pull');
    const [ta, tb] = tPull.poses;
    // pose A: the arms reach forward and down past the front edge of the box, clear of the box and of the carriage
    const boxFront = Math.max(...roleShapes(tPull, 'box')[0].flatMap((s) => shapePoints(s).map(([x]) => x)));
    const carriageHead = Math.max(...roleShapes(tPull, 'carriage')[0].flatMap((s) => shapePoints(s).map(([x]) => x)));
    for (const j of ['elL', 'haL', 'elR', 'haR'] as const) expect(ta[j][0], `T pull: ${j} past the front edge of the box in pose A`).toBeGreaterThan(boxFront + 4);
    expect(ta.haL[0], 'T pull: the hands past the head end of the carriage in pose A').toBeGreaterThan(carriageHead);
    expect(ta.haL[1] - ta.shL[1], 'T pull: the arms reach down in pose A').toBeGreaterThan(20);
    expect(tb.shL[0] - tb.haL[0], 'T pull: the arms open back towards the hips in pose B').toBeGreaterThan(15);
    expect(ta.head[0], 'T pull: face down, the head towards the risers').toBeGreaterThan(ta.hip[0]);
    expect(strapsTo(figure('reformer-t-pull'), 'haL').length, 'T pull: a strap to the hand').toBeGreaterThan(0);
    const [sa, sb] = figure('reformer-swan').poses;
    expect(sa.head[1] - sb.head[1], 'swan: the head rises').toBeGreaterThanOrEqual(20);
    for (const pose of [sa, sb]) expect(dist(pose.haL, REFORMER_FOOTBAR), 'swan: the hands on the footbar').toBeLessThanOrEqual(4);
  });

  test('the short box series does not move the carriage', () => {
    for (const slug of SHORT_BOX) {
      const a = figure(slug);
      const [ca, cb] = roleShapes(a, 'carriage');
      expect(ca.map(shapePoints), slug).toEqual(cb.map(shapePoints));
      // across the carriage: the box shows its width, shorter than twice its height
      expect(boxLength(a), `${slug}: the short box`).toBeLessThan(REFORMER_BOX_H * 2);
    }
  });

  test('hamstring curl bends the knees against a strap', () => {
    const a = figure('reformer-hamstring-curl');
    expect(strapsTo(a, 'ftL').length, 'a strap to the foot').toBeGreaterThan(0);
    const knee = (p: Pose) => {
      const u = [p.hip[0] - p.knL[0], p.hip[1] - p.knL[1]];
      const v = [p.ftL[0] - p.knL[0], p.ftL[1] - p.knL[1]];
      return (Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]))) * 180) / Math.PI;
    };
    const [p, q] = a.poses;
    expect(knee(p) - knee(q), 'the knee angle closes').toBeGreaterThan(40);
  });

  test('side arm pull: the strap crosses to the far hand, which pulls away from the risers', () => {
    const a = figure('reformer-side-arm-pull');
    const [p, q] = a.poses;
    expect(strapsTo(a, 'haL').length, 'a strap to the far hand').toBeGreaterThan(0);
    expect(p.haL[0], 'pose A: the hand across the body, on the risers side').toBeGreaterThan(p.neck[0]);
    expect(q.haL[0], 'pose B: the hand out on the footbar side').toBeLessThan(q.neck[0]);
    expect(q.haL[1], 'pose B: the hand up near the shoulder').toBeLessThan(q.shL[1] + 10);
    expect(dist(q.haL, REFORMER_RISER) - dist(p.haL, REFORMER_RISER), 'the hand pulls away from the risers').toBeGreaterThan(40);
  });

  /** how far the hip stands off the neck→foot line */
  const hipOff = (pose: Pose) => {
    const [[nx, ny], [hx, hy], [fx, fy]] = [pose.neck, pose.hip, pose.ftL];
    return Math.abs((fx - nx) * (ny - hy) - (nx - hx) * (fy - ny)) / Math.hypot(fx - nx, fy - ny);
  };
  /** both hands on the footbar */
  const handsOnBar = (slug: string) => {
    for (const [i, pose] of figure(slug).poses.entries()) for (const ha of [pose.haL, pose.haR]) expect(dist(ha, REFORMER_FOOTBAR), `${slug} pose ${'AB'[i]}: the hands on the footbar`).toBeLessThanOrEqual(4);
  };
  /** the carriage slides between the poses */
  const slides = (slug: string, min = 15) => {
    const [ca, cb] = carriageEnds(figure(slug));
    expect(cb - ca, `${slug}: the carriage moves`).toBeGreaterThanOrEqual(min);
  };

  test('long stretch is a plank on the carriage, hands on the footbar', () => {
    handsOnBar('reformer-long-stretch');
    for (const [i, pose] of figure('reformer-long-stretch').poses.entries()) expect(hipOff(pose), `pose ${'AB'[i]}: neck, hip and foot in one line`).toBeLessThanOrEqual(8);
    slides('reformer-long-stretch');
  });

  test('down stretch kneels with the chest open, up stretch and elephant pike the hips', () => {
    for (const slug of ['reformer-down-stretch', 'reformer-up-stretch', 'reformer-elephant']) { handsOnBar(slug); slides(slug); }
    for (const [i, pose] of figure('reformer-down-stretch').poses.entries()) {
      expect(Math.abs(pose.knL[1] - (REFORMER_DECK_Y - 4)), `down stretch pose ${'AB'[i]}: the knee on the carriage`).toBeLessThanOrEqual(6);
      expect(pose.hip[1] - pose.neck[1], `down stretch pose ${'AB'[i]}: the chest up`).toBeGreaterThan(20);
      expect(pose.head[1], `down stretch pose ${'AB'[i]}: the head lifted`).toBeLessThan(pose.neck[1]);
    }
    for (const slug of ['reformer-up-stretch', 'reformer-elephant']) {
      const p = figure(slug).poses[0];
      expect(p.hip[1], `${slug}: the hip above the neck in pose A`).toBeLessThan(p.neck[1]);
    }
    const [ea, eb] = figure('reformer-elephant').poses;
    expect(eb.hip[1], 'elephant: the hips stay high in pose B').toBeLessThan(eb.neck[1]);
    expect(ea.head[1], 'elephant: the back rounded, the head drops below the neck').toBeGreaterThan(ea.neck[1]);
    const ub = figure('reformer-up-stretch').poses[1];
    expect(hipOff(ub), 'up stretch: a plank in pose B').toBeLessThanOrEqual(8);
  });

  test('the two knee stretches differ by the back', () => {
    for (const slug of ['reformer-knee-stretches-round', 'reformer-knee-stretches-arched']) {
      handsOnBar(slug);
      slides(slug);
      for (const pose of figure(slug).poses) expect(Math.abs(pose.knL[1] - (REFORMER_DECK_Y - 4)), `${slug}: the knee on the carriage`).toBeLessThanOrEqual(6);
      const [p, q] = figure(slug).poses;
      expect(q.knL[0] - p.knL[0], `${slug}: the knees drive the carriage back`).toBeGreaterThan(15);
      expect(dist(p.shL, q.shL), `${slug}: the shoulders stay over the bar`).toBeLessThanOrEqual(3);
    }
    for (const pose of figure('reformer-knee-stretches-round').poses) expect(pose.head[1], 'round: the head drops below the neck').toBeGreaterThan(pose.neck[1]);
    for (const pose of figure('reformer-knee-stretches-arched').poses) expect(pose.head[1], 'arched: the head lifts above the neck').toBeLessThan(pose.neck[1] - 5);
  });

  test('scooter and lunge keep one foot on the floor', () => {
    for (const slug of ['reformer-scooter', 'reformer-lunge']) {
      for (const [i, pose] of figure(slug).poses.entries()) {
        expect(pose.ftL[1], `${slug} pose ${'AB'[i]}: the near foot on the floor`).toBeGreaterThanOrEqual(194);
        expect(Math.abs(pose.ftR[1] - (REFORMER_DECK_Y - 4)), `${slug} pose ${'AB'[i]}: the far foot on the carriage`).toBeLessThanOrEqual(6);
      }
      expect(figure(slug).poses[0].ftL, `${slug}: the floor foot does not move`).toEqual(figure(slug).poses[1].ftL);
      slides(slug);
    }
    handsOnBar('reformer-scooter');
    const lunge = figure('reformer-lunge').poses;
    expect(lunge[1].hip[1] - lunge[0].hip[1], 'lunge: the hips go down').toBeGreaterThan(10);
    for (const pose of lunge) expect(Math.abs(pose.neck[0] - pose.hip[0]), 'lunge: the trunk upright').toBeLessThan(12);
  });

  test('side splits stand astride, one foot on the frame and one on the carriage', () => {
    const a = figure('reformer-side-splits');
    expect(a.view).toBe('front');
    const [p, q] = a.poses;
    expect(dist(q.ftL, q.ftR) - dist(p.ftL, p.ftR), 'the legs open').toBeGreaterThanOrEqual(30);
    expect(p.ftL, 'the frame foot does not move').toEqual(q.ftL);
    const [ca, cb] = carriageEnds(a);
    expect(Math.abs(cb - ca - (q.ftR[0] - p.ftR[0])), 'the carriage moves with the foot on it').toBeLessThanOrEqual(1);
    for (const pose of a.poses) {
      expect(pose.ftR[1], 'the carriage foot on the deck').toBeLessThan(REFORMER_DECK_Y);
      expect(pose.ftL[1], 'the other foot on the frame, lower than the deck').toBeGreaterThan(REFORMER_DECK_Y);
      expect(pose.head[1], 'standing').toBeLessThan(pose.hip[1] - 50);
    }
  });

  test('side-lying leg press: one foot on the bar', () => {
    const a = figure('reformer-side-lying-leg-press');
    for (const [i, pose] of a.poses.entries()) {
      expect(dist(pose.ftL, REFORMER_FOOTBAR), `pose ${'AB'[i]}: the top foot on the bar`).toBeLessThanOrEqual(3);
      expect(dist(pose.ftR, REFORMER_FOOTBAR), `pose ${'AB'[i]}: the bottom leg off the bar`).toBeGreaterThan(15);
      expect(Math.abs(pose.neck[1] - pose.hip[1]), `pose ${'AB'[i]}: lying`).toBeLessThanOrEqual(6);
    }
    expect(a.poses[1].hip[0] - a.poses[0].hip[0], 'the leg pushes the carriage').toBeGreaterThan(15);
    slides('reformer-side-lying-leg-press');
  });

  test('pulling straps: prone on the long box, a strap in each drawn hand, the hands travel towards the hips', () => {
    const a = figure('reformer-pulling-straps');
    const straps = (a.parts ?? []).filter((p) => reformerRole(p) === 'strap');
    expect(straps.some((p) => p.kind === 'cable' && p.to === 'haL')).toBe(true);
    for (const pose of a.poses) {
      const lift = REFORMER_DECK_Y - pose.hip[1];
      expect(lift, 'the hip lies on the box').toBeGreaterThanOrEqual(REFORMER_BOX_H);
      expect(lift).toBeLessThanOrEqual(REFORMER_BOX_H + 8);
      // face down: the head is the end of the body nearest the risers, at the hip's height or above
      expect(pose.head[0]).toBeGreaterThan(pose.hip[0]);
    }
    const [p, q] = a.poses;
    expect(Math.abs(p.haL[0] - p.hip[0]) - Math.abs(q.haL[0] - q.hip[0])).toBeGreaterThan(20);
    const [ca, cb] = roleShapes(a, 'carriage');
    expect(shapePoints(cb[0])[0][0], 'the carriage moves towards the risers').toBeGreaterThan(shapePoints(ca[0])[0][0]);
    // the box is long: along the carriage, longer than it is high
    const [box] = roleShapes(a, 'box');
    const xs = box.flatMap((s) => shapePoints(s).map(([x]) => x));
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(REFORMER_BOX_H * 2);
  });

  test('the bike: seated, hands on the handlebar, the feet turn around the crank', () => {
    const a = figure('exercise-bike');
    expect(a.scene).toBe(BIKE);
    expect(a.view).toBe('side');
    for (const pose of a.poses) {
      expect(dist(pose.hip, BIKE_SADDLE)).toBeLessThanOrEqual(4);
      expect(dist(pose.haL, BIKE_HANDLEBAR)).toBeLessThanOrEqual(4);
      for (const ft of [pose.ftL, pose.ftR]) expect(Math.abs(dist(ft, BIKE_CRANK) - BIKE_PEDAL_R)).toBeLessThanOrEqual(2);
      // opposite sides: the crank is about halfway between the two feet
      expect(dist([(pose.ftL[0] + pose.ftR[0]) / 2, (pose.ftL[1] + pose.ftR[1]) / 2], BIKE_CRANK)).toBeLessThanOrEqual(3);
    }
    const [p, q] = a.poses;
    expect(dist(p.ftL, q.ftR)).toBeLessThanOrEqual(2);
    expect(dist(p.ftR, q.ftL)).toBeLessThanOrEqual(2);
  });
});
