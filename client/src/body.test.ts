import { describe, expect, it } from 'vitest';
import { bodyView, changeText, changeTone, chartMetrics, hasComposition, lastMeasureText, metricText, NOT_ENOUGH, zoneScale } from './body';
import type { BodySummary } from './types';

describe('body: change written out', () => {
  it('uses the French comma and a real minus sign', () => {
    expect(changeText('weight', 0.4)).toBe('+0,4');
    expect(changeText('fat', -0.6)).toBe('−0,6');
    expect(changeText('muscle', 1.26)).toBe('+1,3');
    expect(changeText('weight', -2)).toBe('−2,0');
  });

  it('says = under half the display step', () => {
    expect(changeText('weight', 0.04)).toBe('=');
    expect(changeText('fat', -0.049)).toBe('=');
    expect(changeText('fat', 0.05)).toBe('+0,1');
    expect(changeText('visceral', 0.4)).toBe('=');
    expect(changeText('visceral', -0.5)).toBe('−1');
    expect(changeText('visceral', 2)).toBe('+2');
    expect(changeText('weight', 0)).toBe('=');
  });

  it('is empty without a change', () => {
    expect(changeText('weight', null)).toBe('');
    expect(NOT_ENOUGH).toBe('Pas encore assez de pesées');
  });
});

describe('body: which change is better', () => {
  it('fat down and muscle up are better', () => {
    expect(changeTone('fat', -0.6)).toBe('better');
    expect(changeTone('fat', 0.6)).toBe('none');
    expect(changeTone('muscle', 0.7)).toBe('better');
    expect(changeTone('muscle', -0.7)).toBe('none');
  });

  it('never judges the weight nor the water; visceral only when it goes down', () => {
    expect(changeTone('weight', -3)).toBe('none');
    expect(changeTone('weight', 3)).toBe('none');
    expect(changeTone('water', 2)).toBe('none');
    expect(changeTone('water', -2)).toBe('none');
    expect(changeTone('visceral', -1)).toBe('better');
    expect(changeTone('visceral', 1)).toBe('none');
  });

  it('judges nothing that reads as =, nor a missing change', () => {
    expect(changeTone('fat', -0.04)).toBe('none');
    expect(changeTone('muscle', 0.04)).toBe('none');
    expect(changeTone('visceral', -0.4)).toBe('none');
    expect(changeTone('fat', null)).toBe('none');
  });
});

describe('body: figures', () => {
  it('writes kg and % with one decimal, the visceral level bare', () => {
    expect(metricText('weight', 66.24)).toBe('66,2 kg');
    expect(metricText('muscle', 53)).toBe('53,0 kg');
    expect(metricText('fat', 14.85)).toBe('14,9 %');
    expect(metricText('water', 55.1)).toBe('55,1 %');
    expect(metricText('visceral', 4.4)).toBe('4');
  });

  it('dates the last weigh-in in days', () => {
    const today = new Date(2026, 11, 26, 9, 0).getTime();
    expect(lastMeasureText(new Date(2026, 11, 26, 7, 12).getTime(), today)).toBe('aujourd’hui');
    expect(lastMeasureText(new Date(2026, 11, 25, 23, 50).getTime(), today)).toBe('hier');
    expect(lastMeasureText(new Date(2026, 11, 23, 7, 0).getTime(), today)).toBe('il y a 3 jours');
    expect(lastMeasureText(new Date(2026, 10, 30, 7, 0).getTime(), today)).toBe('il y a 26 jours');
  });
});

const metric = (values: number[], latest: number | null = null) => ({
  values: values.map((value, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, value })),
  trend: [],
  latest,
  change: null,
});
const summary = (o: Partial<BodySummary['metrics']> = {}): BodySummary => ({
  from: '2026-12-01',
  to: '2026-12-26',
  metrics: { weight: metric([70, 71], 70.5), fat: metric([]), muscle: metric([]), water: metric([]), visceral: metric([]), ...o },
  zones: [],
  uncountedSets: 0,
  lastMeasureAt: null,
});

describe('body: what is shown', () => {
  it('a member with body weights only keeps the weight chart', () => {
    expect(hasComposition(summary())).toBe(false);
    expect(hasComposition(summary({ fat: metric([15]) }))).toBe(true);
    expect(hasComposition(summary({ visceral: metric([4]) }))).toBe(true);
  });

  it('lists as chips only the metrics that have values', () => {
    expect(chartMetrics(summary({ muscle: metric([52, 53]), visceral: metric([4]) }))).toEqual(['weight', 'muscle']);
    expect(chartMetrics(summary({ weight: metric([]), fat: metric([15]), water: metric([55]) }))).toEqual(['fat', 'water']);
  });

  it('frames a zone line on at least a few percent of its mass, so noise stays flat', () => {
    const [lo, hi] = zoneScale([6.3, 6.32, 6.31]);
    expect(lo).toBeLessThanOrEqual(6.3);
    expect(hi).toBeGreaterThanOrEqual(6.32);
    expect(hi - lo).toBeGreaterThanOrEqual(0.6 - 1e-9);
    const [lo2, hi2] = zoneScale([24, 27]);
    expect([lo2, hi2]).toEqual([24, 27]);
  });
});

describe('body: what the Stats tab loads', () => {
  const weights = [{ date: '2026-12-02', kg: 70.4, source: 'manual' }];
  const failing = () => Promise.reject(new Error('500'));

  it('shows the « Corps » block when the period has a scale measure', async () => {
    const s = summary({ fat: metric([15]) });
    expect(await bodyView('2026-12-01', '2026-12-26', { body: async () => s, bodyWeights: failing })).toEqual({ block: s });
  });

  it('draws the weight chart from the summary when there is no scale measure', async () => {
    expect(await bodyView('2026-12-01', '2026-12-26', { body: async () => summary(), bodyWeights: failing })).toEqual({
      weights: [{ date: '2026-12-01', kg: 70 }, { date: '2026-12-02', kg: 71 }],
    });
  });

  it('falls back to the body weights of the period when the summary fails', async () => {
    const asked: (string | null | undefined)[][] = [];
    const view = await bodyView('2026-12-01', '2026-12-26', { body: failing, bodyWeights: async (from, to) => (asked.push([from, to]), weights) });
    expect(view).toEqual({ weights: [{ date: '2026-12-02', kg: 70.4 }] });
    expect(asked).toEqual([['2026-12-01', '2026-12-26']]);
  });

  it('shows nothing when both fail', async () => {
    expect(await bodyView('2026-12-01', '2026-12-26', { body: failing, bodyWeights: failing })).toBeNull();
  });
});
