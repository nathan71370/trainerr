import { describe, expect, it } from 'vitest';
import { memberLine, programDays, streakLabel, weekLabel } from './members';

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
