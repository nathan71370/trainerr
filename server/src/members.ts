/** Members list with the week's activity and the streak. Read only. */
import type { DatabaseSync } from 'node:sqlite';
import { levelFor } from './xp.ts';
import { addDays, weekBounds } from './weekly.ts';

export interface MemberCard {
  id: number;
  name: string;
  level: number;
  sessions: number;
  weekSessions: number;
  streakWeeks: number;
}

/**
 * Consecutive Monday–Sunday weeks with at least one session, ending at the current week, or at last week when
 * the current one has none yet (the week is not over: the streak is not broken yet); 0 otherwise.
 * `dates` and `today` are local YYYY-MM-DD.
 */
export function streakWeeks(dates: string[], today: string): number {
  const weeks = new Set(dates.map((d) => weekBounds(d).start));
  let monday = weekBounds(today).start;
  if (!weeks.has(monday)) monday = addDays(monday, -7);
  let n = 0;
  while (weeks.has(monday)) {
    n++;
    monday = addDays(monday, -7);
  }
  return n;
}

/** One card per member (everyone, also those without a session), most active this week first, then by name. */
export function memberCards(db: DatabaseSync, date: string, only?: number): MemberCard[] {
  const users = db
    .prepare(`SELECT u.id, u.name, COALESCE(SUM(s.xp), 0) AS xp, COUNT(s.id) AS n FROM users u LEFT JOIN sessions s ON s.user_id = u.id ${only === undefined ? '' : 'WHERE u.id = ?'} GROUP BY u.id`)
    .all(...(only === undefined ? [] : [only])) as { id: number; name: string; xp: number; n: number }[];
  const datesOf = db.prepare('SELECT local_date FROM sessions WHERE user_id = ?');
  const week = weekBounds(date);
  const cards = users.map((u): MemberCard => {
    const dates = (datesOf.all(u.id) as { local_date: string }[]).map((r) => r.local_date);
    return {
      id: u.id,
      name: u.name,
      level: levelFor(u.xp).level,
      sessions: u.n,
      weekSessions: dates.filter((d) => d >= week.start && d <= week.end).length,
      streakWeeks: streakWeeks(dates, date),
    };
  });
  return cards.sort((a, b) => b.weekSessions - a.weekSessions || a.name.localeCompare(b.name) || a.id - b.id);
}
