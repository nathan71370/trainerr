import { describe, expect, it } from 'vitest';
import { memberLine, programDays, rankFigure, rankLine, streakLabel, weekLabel, weekOf, weekRangeLabel, weekRanking } from './members';

describe('weekLabel', () => {
  it('says « Pas encore cette semaine » at 0', () => {
    expect(weekLabel(0)).toBe('Pas encore cette semaine');
  });
  it('is singular at 1, plural above', () => {
    expect(weekLabel(1)).toBe('1 séance cette semaine');
    expect(weekLabel(3)).toBe('3 séances cette semaine');
  });
});

describe('streakLabel', () => {
  it('is hidden below 2 weeks', () => {
    expect(streakLabel(0)).toBeNull();
    expect(streakLabel(1)).toBeNull();
  });
  it('counts the weeks in a row from 2, with a curly apostrophe', () => {
    expect(streakLabel(2)).toBe('2 semaines d’affilée');
    expect(streakLabel(5)).toBe('5 semaines d’affilée');
  });
});

describe('memberLine', () => {
  it('joins the week and the streak', () => {
    expect(memberLine({ weekSessions: 3, streakWeeks: 5 })).toBe('3 séances cette semaine · 5 semaines d’affilée');
  });
  it('drops a streak of one week', () => {
    expect(memberLine({ weekSessions: 1, streakWeeks: 1 })).toBe('1 séance cette semaine');
  });
  it('keeps a streak when nothing is done yet this week', () => {
    expect(memberLine({ weekSessions: 0, streakWeeks: 4 })).toBe('Pas encore cette semaine · 4 semaines d’affilée');
  });
});

describe('programDays', () => {
  it('lists the days of a workout, Monday first', () => {
    expect(programDays([7, null, 8, 7, null, null, null], 7)).toBe('Lun, Jeu');
  });
  it('is empty when the workout is not in the week', () => {
    expect(programDays([null, null, null, null, null, null, null], 7)).toBe('');
  });
});

describe('weekly ranking', () => {
  const m = (id: number, name: string, weekSessions: number, weekXp: number, weekRecords: number) => ({ id, name, weekSessions, weekXp, weekRecords });
  const all = [m(1, 'Ada', 2, 540, 1), m(2, 'Bob', 3, 480, 0), m(3, 'Cleo', 0, 0, 0), m(4, 'Dan', 2, 540, 3), m(5, 'Abel', 0, 0, 0)];
  const order = (by: 'xp' | 'sessions' | 'records') => weekRanking(all, by).ranked.map((r) => `${r.rank}.${r.member.name}`);

  it('ranks the ones who trained this week on the chosen figure; the same figure shares the rank', () => {
    // Ada and Dan have the same XP: Dan first on the records, both first, Bob third
    expect(order('xp')).toEqual(['1.Dan', '1.Ada', '3.Bob']);
    expect(order('sessions')).toEqual(['1.Bob', '2.Dan', '2.Ada']);
    expect(order('records')).toEqual(['1.Dan', '2.Ada', '3.Bob']);
  });

  it('keeps the ones who have not trained yet under the ranking, by name and without a rank', () => {
    expect(weekRanking(all, 'xp').idle.map((x) => x.name)).toEqual(['Abel', 'Cleo']);
    expect(weekRanking([m(3, 'Cleo', 0, 0, 0)], 'xp')).toEqual({ ranked: [], idle: [m(3, 'Cleo', 0, 0, 0)] });
  });

  it('writes the figures in full, singular and plural', () => {
    expect(rankFigure(all[0], 'xp')).toBe('540 XP');
    expect(rankFigure(all[0], 'sessions')).toBe('2 séances');
    expect(rankFigure(all[0], 'records')).toBe('1 record');
    expect(rankFigure(all[1], 'records')).toBe('0 record');
    expect(rankLine({ ...all[0], streakWeeks: 5 }, 'xp')).toBe('2 séances · 1 record · 5 semaines d’affilée');
    expect(rankLine({ ...all[0], streakWeeks: 1 }, 'records')).toBe('540 XP · 2 séances');
  });

  it('runs from Monday to Sunday, across months and years', () => {
    expect(weekOf('2026-12-24')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
    expect(weekOf('2026-12-21')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
    expect(weekOf('2026-12-27')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
    expect(weekOf('2026-12-28')).toEqual({ start: '2026-12-28', end: '2027-01-03' });
    expect(weekRangeLabel('2026-12-24')).toBe('Du lundi 21 au dimanche 27 déc.');
    expect(weekRangeLabel('2026-12-31')).toBe('Du lundi 28 déc. au dimanche 3 janv.');
  });
});
