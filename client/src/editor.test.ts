import { describe, expect, test } from 'vitest';
import { allowsMax, FLOW_RANGE, MAX_MINUTES, newItem, noFailure, notePlaceholder, restChoices } from './editor';
import { FLOW_RANGE as SERVER_FLOW_RANGE, MAX_SECONDS as SERVER_MAX_SECONDS } from '../../server/src/programme.ts';
import type { Exercise } from './types';

const ex = (patch: Partial<Exercise>): Exercise => ({
  id: 1, name: 'x', muscles: '', mode: 'reps', weighted: false, unilateral: false, notes: '', media: null, anim: null,
  builtin: true, slug: 's1', group: 'core', equipment: [], discipline: 'strength', load: 'none', defaultSprings: null, ...patch,
});
const springs = ex({ discipline: 'pilates', load: 'springs', defaultSprings: 3, equipment: ['reformer'] });
const hundred = ex({ discipline: 'pilates', load: 'springs', defaultSprings: 2, mode: 'time', equipment: ['reformer'] });
const bike = ex({ discipline: 'cardio', load: 'none', mode: 'time', equipment: ['exercise-bike'] });
const barbell = ex({ weighted: true, load: 'kg', equipment: ['barbell'] });
const plank = ex({ mode: 'time', equipment: ['bodyweight'] });

describe('a new item of the editor', () => {
  test('a springs exercise in reps: 1 × 6–10 on its default springs, straight on', () => {
    expect(newItem(springs)).toEqual({ sets: 1, targetMin: 6, targetMax: 10, weight: null, springs: 3, restSeconds: 0 });
  });
  test('a timed springs exercise: 1 × 60 s', () => {
    expect(newItem(hundred)).toEqual({ sets: 1, targetMin: 60, targetMax: 60, weight: null, springs: 2, restSeconds: 0 });
  });
  test('the bike: 1 × 20 min, general rest', () => {
    expect(newItem(bike)).toEqual({ sets: 1, targetMin: 1200, targetMax: 1200, weight: null, springs: null, restSeconds: null });
  });
  test('anything else: today’s values', () => {
    expect(newItem(barbell)).toEqual({ sets: 3, targetMin: 8, targetMax: 12, weight: null, springs: null, restSeconds: null });
    expect(newItem(plank)).toEqual({ sets: 3, targetMin: 30, targetMax: 45, weight: null, springs: null, restSeconds: null });
  });
});

describe('the rest choices of an item', () => {
  const TODAY = [30, 45, 60, 90, 120, 150, 180, 240, 300];
  test('a strength exercise never gets 0', () => {
    expect(restChoices(barbell, null)).toEqual(TODAY);
    expect(restChoices(barbell, 75)).toEqual([30, 45, 60, 75, 90, 120, 150, 180, 240, 300]);
  });
  test('a Pilates or cardio exercise gets 0 first', () => {
    expect(restChoices(springs, null)).toEqual([0, ...TODAY]);
    expect(restChoices(bike, 60)).toEqual([0, ...TODAY]);
  });
  test('a strength item already resting 0 keeps it', () => {
    expect(restChoices(barbell, 0)).toEqual([0, ...TODAY]);
  });
});

describe('"Au max" (to failure) is for strength only', () => {
  const maxed = { sets: 3, targetMin: null, targetMax: null };
  test('the switch is offered on strength only', () => {
    expect(allowsMax(barbell)).toBe(true);
    expect(allowsMax(ex({}))).toBe(true);
    expect(allowsMax(springs)).toBe(false);
    expect(allowsMax(bike)).toBe(false);
  });
  test('off strength, repetitions to failure become a range', () => {
    expect(noFailure(maxed, springs)).toEqual({ sets: 3, targetMin: 6, targetMax: 10 });
    expect(noFailure({ ...maxed, targetMin: 12 }, springs)).toEqual({ sets: 3, targetMin: 12, targetMax: null });
    expect(noFailure({ ...maxed, targetMin: 8, targetMax: 12 }, springs)).toEqual({ sets: 3, targetMin: 8, targetMax: 12 });
  });
  test('a strength item, or a timed one, is unchanged', () => {
    const item = { ...maxed };
    expect(noFailure(item, barbell)).toBe(item);
    expect(noFailure(item, ex({}))).toBe(item);
    expect(noFailure(item, hundred)).toBe(item);
  });
});

test('the flowing range is the same on the client and on the server', () => {
  expect([FLOW_RANGE.targetMin, FLOW_RANGE.targetMax]).toEqual([SERVER_FLOW_RANGE.min, SERVER_FLOW_RANGE.max]);
});

describe('the note and the duration of an item', () => {
  test('the note placeholder fits the discipline; strength keeps its example', () => {
    expect(notePlaceholder(barbell)).toBe('Pieds surélevés, avec un sac lesté…');
    expect(notePlaceholder(plank)).toBe('Pieds surélevés, avec un sac lesté…');
    expect(notePlaceholder(springs)).toBe('Barre en position basse, sangles courtes…');
    expect(notePlaceholder(hundred)).toBe('Barre en position basse, sangles courtes…');
    expect(notePlaceholder(bike)).toBe('Résistance 5, cadence régulière…');
  });
  test('a duration in minutes stops at the bound of the server (10 h)', () => {
    expect(MAX_MINUTES * 60).toBe(SERVER_MAX_SECONDS);
    expect(MAX_MINUTES).toBe(600);
  });
});
