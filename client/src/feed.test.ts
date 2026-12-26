import { describe, expect, it } from 'vitest';
import { applyLike, mergePage, relativeDay, sessionShape } from './feed';
import { feedFigures } from './components/FeedCard';
import type { FeedItem } from './types';

const item = (id: number, over: Partial<FeedItem> = {}): FeedItem => ({
  id,
  member: { id: 1, name: 'Membre', level: 3 },
  workoutName: `Séance ${id}`,
  date: '2026-12-14',
  finishedAt: 1_000_000 - id,
  durationSeconds: 2400,
  setsDone: 12,
  volume: 1200,
  exercises: 4,
  strengthOnly: true,
  xp: 180,
  records: 0,
  likes: 0,
  liked: false,
  mine: false,
  ...over,
});

describe('feed: pages', () => {
  it('appends the next page in order', () => {
    const merged = mergePage([item(9), item(8)], [item(7), item(6)]);
    expect(merged.map((i) => i.id)).toEqual([9, 8, 7, 6]);
  });

  it('drops what is already shown when two pages overlap, keeping the first copy and the order', () => {
    const merged = mergePage([item(9), item(8, { likes: 2, liked: true })], [item(8), item(7), item(7), item(6)]);
    expect(merged.map((i) => i.id)).toEqual([9, 8, 7, 6]);
    expect(merged[1].likes).toBe(2);
  });

  it('starts from an empty list', () => {
    expect(mergePage([], [item(2), item(1)]).map((i) => i.id)).toEqual([2, 1]);
  });
});

describe('feed: optimistic like', () => {
  it('likes: count up by one, marked liked; the others untouched', () => {
    const items = [item(2, { likes: 3 }), item(1, { likes: 1 })];
    const next = applyLike(items, 2, true);
    expect(next[0]).toMatchObject({ id: 2, likes: 4, liked: true });
    expect(next[1]).toBe(items[1]);
    expect(items[0].likes).toBe(3); // not mutated
  });

  it('unlikes: count down by one, never below 0', () => {
    const next = applyLike([item(2, { likes: 1, liked: true })], 2, false);
    expect(next[0]).toMatchObject({ likes: 0, liked: false });
    expect(applyLike([item(2, { likes: 0, liked: true })], 2, false)[0].likes).toBe(0);
  });

  it('does nothing when the state does not change (a second tap before the answer)', () => {
    const items = [item(2, { likes: 4, liked: true })];
    expect(applyLike(items, 2, true)[0].likes).toBe(4);
    expect(applyLike([item(2, { likes: 4 })], 2, false)[0].likes).toBe(4);
  });

  it('ignores an unknown session', () => {
    const items = [item(2)];
    expect(applyLike(items, 99, true)).toEqual(items);
  });
});

describe('feed: relative day', () => {
  it('today and yesterday', () => {
    expect(relativeDay('2026-12-14', '2026-12-14')).toBe('Aujourd’hui');
    expect(relativeDay('2026-12-13', '2026-12-14')).toBe('Hier');
  });

  it('any other day: short weekday, day, short month', () => {
    expect(relativeDay('2026-12-12', '2026-12-14')).toBe('sam. 12 déc.');
    expect(relativeDay('2026-12-07', '2026-12-14')).toBe('lun. 7 déc.');
    expect(relativeDay('2026-11-01', '2026-12-14')).toBe('dim. 1er nov.');
  });

  it('across the new year: yesterday is still yesterday, an older year is written out', () => {
    expect(relativeDay('2026-12-31', '2027-01-01')).toBe('Hier');
    expect(relativeDay('2026-12-30', '2027-01-01')).toBe('mer. 30 déc. 2026');
    expect(relativeDay('2027-01-01', '2027-01-01')).toBe('Aujourd’hui');
  });

  it('across a month end and a summer-time change', () => {
    expect(relativeDay('2026-11-30', '2026-12-01')).toBe('Hier');
    expect(relativeDay('2026-03-28', '2026-03-29')).toBe('Hier');
    expect(relativeDay('2026-10-24', '2026-10-25')).toBe('Hier');
  });
});

describe('feed: figures of a card', () => {
  it('a Pilates session counts its exercises, never kilograms', () => {
    expect(feedFigures(item(1, { durationSeconds: 2520, setsDone: 8, volume: 0, exercises: 6, strengthOnly: false, xp: 130 }))).toEqual(['42 min', '8 séries', '6 exercices', '+130 XP']);
  });
  it('a mixed session shows the kilograms of its strength sets', () => {
    expect(feedFigures(item(1, { durationSeconds: 2520, setsDone: 4, volume: 400, exercises: 2, strengthOnly: false, xp: 90 }))).toEqual(['42 min', '4 séries', '400 kg', '+90 XP']);
  });
  it('a bodyweight strength session is unchanged: no exercise figure', () => {
    expect(feedFigures(item(1, { durationSeconds: 1800, setsDone: 6, volume: 0, exercises: 2, strengthOnly: true, xp: 110 }))).toEqual(['30 min', '6 séries', '+110 XP']);
  });
});

describe('feed: a session opened alone', () => {
  const s = (exerciseId: number | null, over: object = {}) => ({ exerciseId, exerciseName: `Exo ${exerciseId}`, setIndex: 0, reps: 10, seconds: null, weight: null, springs: null, doneAt: null, ...over });
  it('counts the kilograms of the strength sets, the exercises, and whether it is strength only', () => {
    expect(sessionShape([s(1, { weight: 20 }), s(1, { weight: 20 }), s(2, { springs: 3, discipline: 'pilates' }), s(2, { springs: 3, discipline: 'pilates' })])).toEqual({ volume: 400, exercises: 2, strengthOnly: false });
    expect(sessionShape([s(3, { reps: null, seconds: 1200, discipline: 'cardio' })])).toEqual({ volume: 0, exercises: 1, strengthOnly: false });
    // an answer cached before the discipline: strength, as before
    expect(sessionShape([s(1), s(null, { exerciseName: 'Ancien' })])).toEqual({ volume: 0, exercises: 2, strengthOnly: true });
  });
});
