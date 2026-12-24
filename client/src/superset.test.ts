import { describe, expect, it } from 'vitest';
import { canLink, link, move, pairLinks, places, remove, unlink } from './superset';

const list = (...links: number[]) => ['a', 'b', 'c', 'd'].map((id, i) => ({ id, superset: links.includes(i) }));
const show = (items: { id: string; superset?: boolean }[]) => items.map((it) => (it.superset ? `${it.id}+` : it.id)).join(' ');

describe('supersets', () => {
  it('only pairs hold: never the last exercise, never three in a row', () => {
    expect(pairLinks(list(1))).toEqual([false, true, false, false]);
    expect(pairLinks(list(0, 1, 2, 3))).toEqual([true, false, true, false]);
    expect(pairLinks(list(3))).toEqual([false, false, false, false]);
    expect(pairLinks([{}, { superset: true }, {}])).toEqual([false, true, false]);
    expect(places(list(1))).toEqual(['alone', 'first', 'second', 'alone']);
  });

  it('two exercises can be linked when both are free', () => {
    expect(canLink(list(), 0)).toBe(true);
    expect(canLink(list(), 3)).toBe(false);
    expect(canLink(list(1), 0)).toBe(false);
    expect(canLink(list(1), 2)).toBe(false);
    expect(canLink(list(0), 2)).toBe(true);
    expect(show(link(list(), 1))).toBe('a b+ c d');
    expect(show(link(list(1), 0))).toBe('a b+ c d');
  });

  it('a superset is undone from either of its exercises', () => {
    expect(show(unlink(list(1), 1))).toBe('a b c d');
    expect(show(unlink(list(1), 2))).toBe('a b c d');
    expect(show(unlink(list(1), 0))).toBe('a b+ c d');
  });

  it('the two exercises of a superset trade places and stay linked', () => {
    expect(show(move(list(1), 1, 1))).toBe('a c+ b d');
    expect(show(move(list(1), 2, -1))).toBe('a c+ b d');
  });

  it('moving an exercise out of a superset, or one into it, undoes it; other supersets stay', () => {
    expect(show(move(list(1), 1, -1))).toBe('b a c d');
    expect(show(move(list(1), 2, 1))).toBe('a b d c');
    expect(show(move(list(1), 3, -1))).toBe('a b d c');
    expect(show(move(list(2), 0, 1))).toBe('b a c+ d');
    expect(show(move(list(0, 2), 1, 1))).toBe('a c b d');
    expect(show(move(list(), 0, -1))).toBe('a b c d');
  });

  it('removing an exercise undoes its superset', () => {
    expect(show(remove(list(1), 1))).toBe('a c d');
    expect(show(remove(list(1), 2))).toBe('a b d');
    expect(show(remove(list(1), 0))).toBe('b+ c d');
    expect(show(remove(list(1), 3))).toBe('a b+ c');
  });
});
