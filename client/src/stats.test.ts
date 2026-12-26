import { describe, expect, it } from 'vitest';
import { betterSet, bucketLabel, bucketTitle, fmtHours, fmtInt, fmtRealLoad, metricsFor, realLoadKg, monthStart, mondayOf, niceRange, niceTicks, isolatedTrend, periodRange } from './stats';

describe('stats: periods', () => {
  it('starts on a whole week or month and ends today', () => {
    // Saturday 12 December 2026
    expect(mondayOf('2026-12-12')).toBe('2026-12-07');
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(periodRange('4w', '2026-12-12')).toEqual({ from: '2026-11-16', to: '2026-12-12' });
    expect(periodRange('3m', '2026-12-12')).toEqual({ from: '2026-09-14', to: '2026-12-12' });
    expect(periodRange('6m', '2026-12-12')).toEqual({ from: '2026-07-01', to: '2026-12-12' });
    expect(periodRange('1y', '2026-12-12')).toEqual({ from: '2026-01-01', to: '2026-12-12' });
    expect(periodRange('all', '2026-12-12')).toEqual({ from: null, to: '2026-12-12' });
  });

  it('goes back over a year end', () => {
    expect(monthStart('2027-02-28', 5)).toBe('2026-09-01');
    expect(monthStart('2027-03-31', 11)).toBe('2026-04-01');
    expect(monthStart('2027-03-31', 0)).toBe('2027-03-01');
  });
});

describe('stats: labels', () => {
  it('names a bucket, with its exact days when it is cut', () => {
    const week = { start: '2026-11-16', end: '2026-11-22', partial: false };
    expect(bucketLabel(week, 'week')).toBe('16 nov.');
    expect(bucketTitle(week, 'week')).toBe('semaine du 16 au 22 novembre');
    expect(bucketTitle({ start: '2026-12-07', end: '2026-12-12', partial: true }, 'week')).toBe('du 7 au 12 décembre');
    const month = { start: '2026-11-01', end: '2026-11-30', partial: false };
    expect(bucketLabel(month, 'month')).toBe('nov.');
    expect(bucketTitle(month, 'month')).toBe('novembre 2026');
    expect(bucketTitle({ start: '2026-12-01', end: '2026-12-12', partial: true }, 'month')).toBe('du 1er au 12 décembre');
    expect(bucketTitle({ start: '2026-12-01', end: '2026-12-01', partial: true }, 'month')).toBe('1er déc.');
  });

  it('writes numbers and durations the French way', () => {
    expect(fmtInt(980)).toBe('980');
    expect(fmtInt(12480.4)).toBe('12 480');
    expect(fmtInt(1234567)).toBe('1 234 567');
    expect(fmtHours(2700)).toBe('45 min');
    expect(fmtHours(43500)).toBe('12 h 05');
  });
});

describe('stats: scales', () => {
  it('finds round ticks from zero', () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(3, 3, true)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(1, 3, true)).toEqual([0, 1]);
    expect(niceTicks(4200)).toEqual([0, 2000, 4000, 6000]);
    expect(niceTicks(170)).toEqual([0, 100, 200]);
  });

  it('finds round ticks around a range that does not start at zero', () => {
    expect(niceRange(8, 12)).toEqual([8, 10, 12]);
    expect(niceRange(7.5, 11)).toEqual([6, 8, 10, 12]);
    expect(niceRange(10, 10)).toEqual([9, 10, 11]);
    expect(niceRange(0, 0)).toEqual([0, 0.5, 1]);
  });
});

describe('stats: isolated trend days', () => {
  it('flags a point with no neighbour within one day on either side', () => {
    expect(isolatedTrend([{ t: 1 }, { t: 2 }, { t: 3 }, { t: 6 }, { t: 9 }, { t: 10 }])).toEqual([3]);
  });
  it('flags nothing for an empty or single series (a single point is drawn anyway)', () => {
    expect(isolatedTrend([])).toEqual([]);
    expect(isolatedTrend([{ t: 4 }])).toEqual([]);
  });
  it('flags both ends of a gap when each stands alone', () => {
    expect(isolatedTrend([{ t: 1 }, { t: 5 }])).toEqual([0, 1]);
  });
});

describe('stats: exercises', () => {
  it('follows the weight when there is one, otherwise reps or seconds', () => {
    const point = { date: '2026-12-08', sessionId: 1, sets: 2, reps: 17, seconds: 0, volumeKg: 170, best: { weight: 10, reps: 9, seconds: null } };
    expect(metricsFor('charge').map((m) => [m.key, m.value(point)])).toEqual([['weight', 10], ['volume', 170], ['reps', 17]]);
    expect(metricsFor('reps').map((m) => [m.key, m.value({ ...point, best: { weight: null, reps: 6, seconds: null } })])).toEqual([['best', 6], ['total', 17]]);
    expect(metricsFor('temps').map((m) => [m.key, m.value({ ...point, seconds: 75, best: { weight: null, reps: null, seconds: 40 } })])).toEqual([['best', 40], ['total', 75]]);
    // every set failed: nothing to plot for the best set
    expect(metricsFor('reps')[0].value({ ...point, best: null })).toBeNull();
  });

  it('compares two best sets', () => {
    expect(betterSet({ weight: 10, reps: 8, seconds: null }, { weight: 8, reps: 12, seconds: null })).toBe(true);
    expect(betterSet({ weight: null, reps: 6, seconds: null }, { weight: null, reps: 6, seconds: null })).toBe(false);
    expect(betterSet({ weight: 10, reps: 8, seconds: null }, null)).toBe(false);
  });
});

describe('stats: real load of the exercises where the body is lifted', () => {
  const set = (reps: number | null, weight: number | null = null) => ({ weight, reps, seconds: null });

  it('adds the body weight to the added load', () => {
    expect(realLoadKg(set(5, 5), 73)).toBe(78);
    expect(realLoadKg(set(8), 72.4)).toBe(72.4);
    expect(fmtRealLoad(set(5, 5), 73)).toBe('5 reps · 78 kg (corps 73 + 5)');
    expect(fmtRealLoad(set(8), 72.4)).toBe('8 reps · 72,4 kg (corps 72,4)');
    expect(fmtRealLoad(set(6, 2.5), 72.4)).toBe('6 reps · 74,9 kg (corps 72,4 + 2,5)');
  });

  it('says nothing without a body weight or a successful set', () => {
    expect(realLoadKg(set(5, 5), undefined)).toBeNull();
    expect(realLoadKg(null, 73)).toBeNull();
    expect(realLoadKg(set(0), 73)).toBeNull();
    expect(fmtRealLoad(set(5, 5), undefined)).toBeNull();
  });

  it('is a metric of its own, only where the body is lifted', () => {
    expect(metricsFor('reps').map((m) => m.key)).toEqual(['best', 'total']);
    expect(metricsFor('reps', true).map((m) => m.label)).toEqual(['Meilleure série', 'Charge réelle', 'Total']);
    expect(metricsFor('charge', true).map((m) => m.label)).toEqual(['Charge réelle', 'Lest', 'Volume', 'Reps']);
    expect(metricsFor('charge').map((m) => m.label)).toEqual(['Charge', 'Volume', 'Reps']);
    const point = { date: '2026-12-08', sessionId: 1, sets: 1, reps: 6, seconds: 0, volumeKg: 30, best: set(6, 5), bodyKg: 72.4 };
    expect(metricsFor('charge', true)[0].value(point)).toBe(77.4);
    expect(metricsFor('charge', true)[0].value({ ...point, bodyKg: undefined })).toBeNull();
  });
});
