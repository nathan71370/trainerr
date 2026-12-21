/**
 * The weekly review that comes by itself: when it is due for a member, and the one run a week it starts.
 * Nothing here applies anything: a run only stores a report, whose suggestions wait for the member.
 */
import type { DatabaseSync } from 'node:sqlite';
import { scheduleOf } from '../programme.ts';
import { notifyReviewReady, type PushSender } from '../push.ts';
import { addDays, weekBounds } from '../weekly.ts';
import { aiCode, type AiCode, type Ask } from './ask.ts';
import { programmeView, runAnalysis } from './analysis.ts';
import {
  lastReviewedWeek, localClock, markReviewedWeek, readReviewError, readReviewSettings, retryWeek, reviewMembers, setRetryWeek, setReviewError,
  type ReviewSettings,
} from './reviewSettings.ts';

/** How often `tick` is meant to be called. */
export const REVIEW_TICK_MS = 5 * 60_000;
/** A slot found later than this (the server was down) is skipped. */
export const LATE_SLOT_MS = 6 * 3_600_000;
/** A session saved longer after its end than this (history sent late) starts nothing. */
export const FRESH_SESSION_MS = 12 * 3_600_000;
/** When a member's last planned session was skipped: Sunday, 18:00 in their time zone. */
const FALLBACK = { weekday: 6, hour: 18 };
/** Failures that may pass by themselves: one more call at the next tick, never a third. */
const PASSING: readonly AiCode[] = ['unreachable', 'quota', 'limit'];

/** What a run reviews: the Monday of the week, and the date given to the model as "today". */
type Target = { week: string; date: string };

/**
 * The latest weekly slot (weekday, Monday = 0, and hour of the member's clock) at or before `nowMs`, when it is
 * at most 6 hours old: its local date. null otherwise.
 */
export function dueSlot(nowMs: number, timeZone: string, weekday: number, hour: number): string | null {
  const clock = localClock(nowMs, timeZone);
  let daysAgo = (clock.weekday - weekday + 7) % 7;
  if (daysAgo === 0 && clock.minutes < hour * 60) daysAgo = 7;
  const lateMinutes = daysAgo * 1440 + clock.minutes - hour * 60;
  return lateMinutes * 60_000 <= LATE_SLOT_MS ? addDays(clock.date, -daysAgo) : null;
}

/** A fixed slot from Monday to Wednesday looks back at the week that just ended; later in the week, at the one under way. */
export function fixedTarget(slotDate: string, weekday: number): Target {
  const monday = weekBounds(slotDate).start;
  return weekday <= 2 ? { week: addDays(monday, -7), date: addDays(monday, -1) } : { week: monday, date: slotDate };
}

export function createReviewer(o: { db: DatabaseSync; ask: Ask; now: () => number; push?: () => PushSender | undefined }) {
  const { db, ask, now } = o;
  const sessionsIn = (userId: number, week: string): number =>
    (db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND local_date BETWEEN ? AND ?').get(userId, week, addDays(week, 6)) as { n: number }).n;

  /** One call to the member's service for that week; the outcome is stored either way. Never rejects. */
  async function attempt(userId: number, t: Target, first: boolean): Promise<void> {
    try {
      const report = await runAnalysis(db, ask, userId, { date: t.date, trigger: 'auto', week: t.week, now });
      // the programme or the sessions went away during the wait: nothing to review, nothing to report
      if (!report) return;
      setReviewError(db, userId, null);
      const sender = o.push?.();
      if (sender) await notifyReviewReady(db, sender, userId, report.suggestions.length, now());
    } catch (err) {
      const code = aiCode(err);
      if (!code) {
        // never the error itself: it could carry a piece of the request
        console.error(`weekly review: run failed (${err instanceof Error ? err.name : 'error'})`);
        return;
      }
      setReviewError(db, userId, { code, at: now(), week: t.week });
      if (first && PASSING.includes(code)) setRetryWeek(db, userId, t.week);
    }
  }

  /**
   * Starts the review of that week unless one was already started for it (or for a later one), or there is nothing to
   * review. The week is remembered before the call: a crash or a slow answer never gives a second one.
   */
  async function review(userId: number, t: Target): Promise<void> {
    const last = lastReviewedWeek(db, userId);
    if (last !== null && last >= t.week) return;
    if (sessionsIn(userId, t.week) === 0 || programmeView(db, userId).length === 0) return;
    markReviewedWeek(db, userId, t.week);
    setRetryWeek(db, userId, null);
    await attempt(userId, t, true);
  }

  /** The second and last call of a week whose first one failed for a passing reason. */
  async function retry(userId: number, settings: ReviewSettings, nowMs: number): Promise<void> {
    const week = retryWeek(db, userId);
    if (week === null) return;
    // forgotten before the call: whatever happens, there is no third one
    setRetryWeek(db, userId, null);
    const failed = readReviewError(db, userId);
    if (settings.mode === 'off' || lastReviewedWeek(db, userId) !== week || !failed || nowMs - failed.at > LATE_SLOT_MS) return;
    // the same "today" as the first call: the end of the reviewed week, or the member's date when it is not over
    const today = localClock(nowMs, settings.timeZone).date;
    const sunday = addDays(week, 6);
    await attempt(userId, { week, date: today < sunday ? today : sunday }, false);
  }

  return {
    /**
     * A session was just saved (never a replay). In `after_last` mode the review starts when it was the last of the
     * week: as many sessions that week as planned days, or the session of the last planned weekday. Never rejects.
     */
    async sessionSaved(userId: number, session: { date: string; finishedAt: number }): Promise<void> {
      try {
        if (readReviewSettings(db, userId).mode !== 'after_last') return;
        if (now() - session.finishedAt >= FRESH_SESSION_MS) return;
        const planned = scheduleOf(db, userId).flatMap((w, day) => (w === null ? [] : [day]));
        if (planned.length === 0) return;
        const week = weekBounds(session.date).start;
        const weekday = (new Date(`${session.date}T12:00:00Z`).getUTCDay() + 6) % 7;
        if (sessionsIn(userId, week) < planned.length && weekday !== planned[planned.length - 1]) return;
        await review(userId, { week, date: session.date });
      } catch (err) {
        console.error(`weekly review: session check failed (${err instanceof Error ? err.name : 'error'})`);
      }
    },

    /**
     * The scheduler's beat: for each member who asked, the retry that is waiting, then the slot that is due (their fixed
     * day and hour, or Sunday 18:00 when the last session of the week never came). One member after the other. Never rejects.
     */
    async tick(nowMs: number): Promise<void> {
      let members: ReturnType<typeof reviewMembers>;
      try {
        members = reviewMembers(db);
      } catch (err) {
        console.error(`weekly review: tick failed (${err instanceof Error ? err.name : 'error'})`);
        return;
      }
      for (const { userId, settings } of members) {
        try {
          await retry(userId, settings, nowMs);
          const slot = settings.mode === 'fixed' ? settings : FALLBACK;
          const date = dueSlot(nowMs, settings.timeZone, slot.weekday, slot.hour);
          if (date === null) continue;
          await review(userId, settings.mode === 'fixed' ? fixedTarget(date, settings.weekday) : { week: weekBounds(date).start, date });
        } catch (err) {
          console.error(`weekly review: member check failed (${err instanceof Error ? err.name : 'error'})`);
        }
      }
    },
  };
}
export type Reviewer = ReturnType<typeof createReviewer>;
