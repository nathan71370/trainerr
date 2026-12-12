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
