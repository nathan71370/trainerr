import { plural } from './format';
import { WEEKDAYS_SHORT } from './types';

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
