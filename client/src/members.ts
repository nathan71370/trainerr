import { fmtShortDate, plural } from './format';
import { WEEKDAYS_SHORT, type Member } from './types';

/** « Pas encore cette semaine », « 1 séance cette semaine », « 3 séances cette semaine » */
export function weekLabel(weekSessions: number): string {
  return weekSessions > 0 ? `${plural(weekSessions, 'séance')} cette semaine` : 'Pas encore cette semaine';
}

/** « 5 semaines d’affilée », only from 2 weeks in a row (one week is not a streak yet). */
export function streakLabel(streakWeeks: number): string | null {
  return streakWeeks >= 2 ? `${streakWeeks} semaines d’affilée` : null;
}

/** The line under a member's name: this week, then the streak when there is one. */
export function memberLine(m: { weekSessions: number; streakWeeks: number }): string {
  const streak = streakLabel(m.streakWeeks);
  return streak ? `${weekLabel(m.weekSessions)} · ${streak}` : weekLabel(m.weekSessions);
}

/** Days of the week (Monday = index 0) a workout is planned on: « Lun, Jeu ». */
export function programDays(schedule: (number | null)[], workoutId: number): string {
  return schedule
    .map((id, i) => (id === workoutId ? WEEKDAYS_SHORT[i] : null))
    .filter(Boolean)
    .join(', ');
}

/** What the weekly ranking can be sorted by. */
export const RANK_KEYS = ['xp', 'sessions', 'records'] as const;
export type RankKey = (typeof RANK_KEYS)[number];
export const RANK_LABELS: Record<RankKey, string> = { xp: 'XP', sessions: 'Séances', records: 'Records' };

type Week = Pick<Member, 'weekSessions' | 'weekXp' | 'weekRecords'>;
const VALUE: Record<RankKey, (m: Week) => number> = { xp: (m) => m.weekXp, sessions: (m) => m.weekSessions, records: (m) => m.weekRecords };

export const rankValue = (m: Week, by: RankKey): number => VALUE[by](m);

/** « 540 XP », « 2 séances », « 1 record » */
export function rankFigure(m: Week, by: RankKey): string {
  return by === 'xp' ? `${m.weekXp} XP` : by === 'sessions' ? plural(m.weekSessions, 'séance') : plural(m.weekRecords, 'record');
}

/**
 * The ranking of the current week: the members who trained since Monday, best first on `by` (the two other
 * figures then the name break a tie in the order; the same figure gives the same rank: 1, 1, 3), and under them
 * the ones who have not trained yet this week, by name and without a rank.
 */
export function weekRanking<M extends Week & Pick<Member, 'id' | 'name'>>(members: M[], by: RankKey): { ranked: { rank: number; member: M }[]; idle: M[] } {
  const byName = (a: M, b: M) => a.name.localeCompare(b.name) || a.id - b.id;
  const others = RANK_KEYS.filter((k) => k !== by);
  const active = members
    .filter((m) => m.weekSessions > 0)
    .sort((a, b) => rankValue(b, by) - rankValue(a, by) || rankValue(b, others[0]) - rankValue(a, others[0]) || rankValue(b, others[1]) - rankValue(a, others[1]) || byName(a, b));
  const ranked: { rank: number; member: M }[] = [];
  active.forEach((member, i) => {
    const before = ranked[i - 1];
    ranked.push({ rank: before && rankValue(before.member, by) === rankValue(member, by) ? before.rank : i + 1, member });
  });
  return { ranked, idle: members.filter((m) => m.weekSessions === 0).sort(byName) };
}

/** The line under a ranked member: the two figures the ranking is not sorted by, then the streak when there is one. */
export function rankLine(m: Week & { streakWeeks: number }, by: RankKey): string {
  const parts = RANK_KEYS.filter((k) => k !== by).map((k) => rankFigure(m, k));
  const streak = streakLabel(m.streakWeeks);
  return (streak ? [...parts, streak] : parts).join(' · ');
}

/** Monday and Sunday of the week of a local YYYY-MM-DD date. */
export function weekOf(date: string): { start: string; end: string } {
  const [y, mo, d] = date.split('-').map(Number);
  const day = new Date(y, mo - 1, d, 12);
  const iso = (offset: number) => {
    const x = new Date(day);
    x.setDate(day.getDate() - ((day.getDay() + 6) % 7) + offset);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  return { start: iso(0), end: iso(6) };
}

/** « Du lundi 21 au dimanche 27 déc. », « Du lundi 28 déc. au dimanche 3 janv. » */
export function weekRangeLabel(date: string): string {
  const { start, end } = weekOf(date);
  const [a, b] = [fmtShortDate(start), fmtShortDate(end)];
  return `Du lundi ${a.day}${a.month === b.month ? '' : ` ${a.month}`} au dimanche ${b.day} ${b.month}`;
}
