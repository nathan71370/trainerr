/** Activity feed: pages, optimistic likes and the day of each card. Pure functions, the screen is in screens/Feed.tsx. */
import { fmtDay } from './stats';
import { shiftDate } from './weekly';
import type { FeedItem } from './types';

/** Next page appended after what is shown; a session already shown (pages that overlap) is not repeated. */
export function mergePage(items: FeedItem[], page: FeedItem[]): FeedItem[] {
  const seen = new Set(items.map((i) => i.id));
  const out = items.slice();
  for (const i of page) {
    if (seen.has(i.id)) continue;
    seen.add(i.id);
    out.push(i);
  }
  return out;
}

/** Like (or unlike) shown before the server answers: count ±1, never below 0, nothing when the state is already that. */
export function applyLike(items: FeedItem[], id: number, liked: boolean): FeedItem[] {
  return items.map((i) => (i.id !== id || i.liked === liked ? i : { ...i, liked, likes: Math.max(0, i.likes + (liked ? 1 : -1)) }));
}

const WEEKDAYS_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

/** « Aujourd’hui », « Hier », else « lun. 7 déc. » (with the year when it is not this year). Both local YYYY-MM-DD. */
export function relativeDay(date: string, today: string): string {
  if (date === today) return 'Aujourd’hui';
  if (date === shiftDate(today, -1)) return 'Hier';
  const [y, m, d] = date.split('-').map(Number);
  // noon, so that a summer-time change never moves the day
  const weekday = WEEKDAYS_SHORT[new Date(y, m - 1, d, 12).getDay()];
  const year = date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${y}`;
  return `${weekday} ${fmtDay(date)}${year}`;
}
