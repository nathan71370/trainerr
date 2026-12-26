import { describe, expect, it } from 'vitest';
import { deltaTone, fmtBest, fmtDelta, fmtNum, fmtWeekRange, shiftDate, trendTag } from './weekly';

describe('weekly review: formatting', () => {
  it('shifts a date by a week, even across two months or two years', () => {
    expect(shiftDate('2026-12-07', -7)).toBe('2026-11-30');
    expect(shiftDate('2026-12-28', 7)).toBe('2027-01-04');
    expect(shiftDate('2026-03-29', 7)).toBe('2026-04-05'); // switch to summer time
  });

  it('names the week without repeating the month or the year when they are shared', () => {
    expect(fmtWeekRange('2026-12-07', '2026-12-13')).toBe('du 7 au 13 décembre');
    expect(fmtWeekRange('2026-11-30', '2026-12-06')).toBe('du 30 novembre au 6 décembre');
    expect(fmtWeekRange('2026-12-28', '2027-01-03')).toBe('du 28 décembre 2026 au 3 janvier 2027');
    expect(fmtWeekRange('2026-06-01', '2026-06-07')).toBe('du 1er au 7 juin');
  });

  it('writes the deltas as a percentage, or as a raw value when starting from zero', () => {
    expect(fmtDelta({ abs: 35, pct: 17.5 })).toBe('+17,5 %');
    expect(fmtDelta({ abs: -13, pct: -24.1 })).toBe('−24,1 %');
    expect(fmtDelta({ abs: 160, pct: null }, 'kg')).toBe('+160 kg');
    expect(fmtDelta({ abs: 0, pct: 0 })).toBe('=');
    expect(fmtDelta({ abs: 0, pct: null })).toBe('=');
    expect([deltaTone({ abs: 2, pct: 1 }), deltaTone({ abs: -2, pct: -1 }), deltaTone({ abs: 0, pct: 0 })]).toEqual(['up', 'down', 'flat']);
    expect(fmtNum(1234.56)).toBe('1234,6');
  });

  it('writes the best set according to the type of exercise', () => {
    expect(fmtBest({ weight: 10, reps: 8, seconds: null })).toBe('10 kg × 8');
    expect(fmtBest({ weight: 7.5, reps: 10, seconds: null })).toBe('7,5 kg × 10');
    expect(fmtBest({ weight: null, reps: 9, seconds: null })).toBe('9 reps');
    expect(fmtBest({ weight: null, reps: null, seconds: 40 })).toBe('40 s');
    expect(fmtBest(null)).toBe('–');
  });

  it('off strength: the springs beside the repetitions, the bike in minutes, never kilograms', () => {
    expect(fmtBest({ weight: null, reps: 8, seconds: null, springs: 3 }, 'pilates')).toBe('8 reps · 3 ressorts');
    expect(fmtBest({ weight: null, reps: null, seconds: 60, springs: 1 }, 'pilates')).toBe('60 s · 1 ressort');
    expect(fmtBest({ weight: null, reps: null, seconds: 1200 }, 'cardio')).toBe('20 min');
    expect(fmtBest({ weight: 10, reps: 8, seconds: null }, 'strength')).toBe('10 kg × 8');
    expect(fmtBest({ weight: null, reps: 8, seconds: null }, 'pilates')).toBe('8 reps');
  });

  it('a trend badge on strength only: Pilates and the bike show new or missed, never progress, stable or a step back', () => {
    expect(trendTag({ tendance: 'progression', discipline: 'strength' })).toBe('progression');
    expect(trendTag({ tendance: 'recul', discipline: 'strength' })).toBe('recul');
    expect(trendTag({ tendance: 'stable', discipline: 'strength' })).toBe('stable');
    for (const discipline of ['pilates', 'cardio'] as const) {
      for (const tendance of ['progression', 'stable', 'recul'] as const) expect(trendTag({ tendance, discipline })).toBeNull();
      expect(trendTag({ tendance: 'nouveau', discipline })).toBe('nouveau');
      expect(trendTag({ tendance: 'absent', discipline })).toBe('absent');
    }
  });
});
