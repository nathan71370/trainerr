/** Figures of the forearms exercises (server/src/catalog/entries/forearms.ts); slug = the catalogue slug. Helpers: core.ts, poses.ts, scenes.ts. */
import { side, sym, type Anim, type Half, type Pt, type SceneEl } from '../core';
import { HANG_FRONT, STAND_FRONT, STAND_SIDE } from '../poses';
import { FLOOR, PULLUP_BAR } from '../scenes';

/** A bench seen from its end (the figure kneels beside it): a short pad on a post. */
const BENCH_END: SceneEl[] = [
  { t: 'floor' },
  { t: 'line', x1: 60, y1: 137, x2: 94, y2: 137, w: 8, tone: 'ember' },
  { t: 'line', x1: 77, y1: 142, x2: 77, y2: 196, w: 5, tone: 'dim' },
];
/** Kneeling beside the bench, trunk leaning forward, forearms flat on the pad, the wrists just past its edge. */
const KNEEL_AT_BENCH: Half = { head: [86, 91], neck: [95, 102], hip: [132, 154], sh: [97, 106], el: [86, 129], ha: [56, 129], kn: [128, 192], ft: [166, 192] };
/** Mid-stride, one leg in front and one behind; the arms hang still with the dumbbells. */
const stride = (front: 'near' | 'far'): Parameters<typeof side>[0] => {
  const ahead = { kn: [90, 158] as Pt, ft: [82, 196] as Pt };
  const behind = { kn: [113, 157] as Pt, ft: [126, 194] as Pt };
  const [near, far] = front === 'near' ? [ahead, behind] : [behind, ahead];
  return { ...STAND_SIDE, kn: near.kn, ft: near.ft, knR: far.kn, ftR: far.ft };
};

/** Hanging with the hands shoulder-width apart. */
const NARROW_HANG: Half = { ...HANG_FRONT, el: [81, 70], ha: [80, 40] };

export const FOREARMS_ANIMS: Anim[] = [
  {
    // forearms on the bench, palms up: the dumbbells hang below the edge of the bench, then the wrists curl them up to the forearm line
    slug: 'dumbbell-wrist-curl', label: 'Curl poignet', view: 'side', dur: 2.4, scene: BENCH_END,
    parts: [{ kind: 'dumbbell', at: { per: [[53, 149], [42, 125]] }, orient: 'v', front: true }],
    poses: [side({ ...KNEEL_AT_BENCH, ha: [57, 134] }), side({ ...KNEEL_AT_BENCH, ha: [56, 127] })],
  },
  {
    // same position, palms down, slower: the dumbbells start level with the forearms and the back of the hands lifts them above that line
    slug: 'dumbbell-reverse-wrist-curl', label: 'Curl poignet inversé', view: 'side', dur: 3, scene: BENCH_END,
    parts: [{ kind: 'dumbbell', at: { per: [[42, 130], [51, 108]] }, orient: 'v', front: true }],
    poses: [side({ ...KNEEL_AT_BENCH, ha: [56, 129] }), side({ ...KNEEL_AT_BENCH, ha: [57, 123] })],
  },
  {
    // standing, EZ bar held palms down; elbows pinned to the sides, the bar goes from the thighs up to the shoulders
    slug: 'ez-bar-reverse-curl', label: 'Curl inversé', view: 'front', dur: 2.6, scene: FLOOR,
    props: [{ kind: 'barbell', at: 'haL', view: 'front', len: 48 }],
    poses: [
      sym({ ...STAND_FRONT, ha: [74, 130] }),
      sym({ ...STAND_FRONT, ha: [75, 79] }),
    ],
  },
  {
    // walking with a heavy dumbbell in each hand: the legs alternate in short steps, trunk and arms stay still
    slug: 'farmer-walk', label: 'Marche du fermier', view: 'side', dur: 1.8, scene: FLOOR,
    props: [{ kind: 'dumbbell', at: 'haL', orient: 'v' }, { kind: 'dumbbell', at: 'haR', orient: 'v' }],
    poses: [side(stride('near')), side(stride('far'))],
  },
  {
    // hanging at arm's length, feet off the floor: a hold, the shoulders barely engage and release
    slug: 'dead-hang', label: 'Suspension à la barre', view: 'front', dur: 3.2, scene: PULLUP_BAR,
    poses: [
      sym(NARROW_HANG),
      sym({ ...NARROW_HANG, head: [100, 78], neck: [100, 92], sh: [82, 98], hip: [100, 148], kn: [94, 173], ft: [92, 194] }),
    ],
  },
];
