/**
 * The weekly review that comes by itself: what the member chose (when, their time zone, their notes for the coach),
 * what is remembered of the last automatic run, and the clock of a time zone.
 */
import type { Context, Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { getUserSetting, setUserSetting } from '../db.ts';
import { isValidDate } from '../weekly.ts';
import { AiFailure, aiMessage, type AiCode } from './ask.ts';
import { cleanText } from './text.ts';

export const REVIEW_MODES = ['off', 'after_last', 'fixed'] as const;
export type ReviewMode = (typeof REVIEW_MODES)[number];
/** `weekday`: Monday = 0; `weekday` and `hour` only count in `fixed` mode; `timeZone`: an IANA zone, sent by the browser. */
export type ReviewSettings = { mode: ReviewMode; weekday: number; hour: number; timeZone: string; notes: string };
/** Why the last automatic review was not made; `week`: the Monday of the reviewed week. */
export type ReviewError = { code: AiCode; at: number; week: string };

export const DEFAULT_REVIEW: ReviewSettings = { mode: 'off', weekday: 6, hour: 9, timeZone: 'UTC', notes: '' };
export const NOTES_MAX = 500;

const SETTINGS_KEY = 'aiReview';
/** the Monday of the last week an automatic review was started for */
const LAST_WEEK_KEY = 'aiReview:lastWeek';
const LAST_ERROR_KEY = 'aiReview:lastError';
/** the Monday of a week whose first call failed for a passing reason: one more try at the next tick */
const RETRY_KEY = 'aiReview:retry';

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** A zone name `Intl.DateTimeFormat` accepts. */
export function isTimeZone(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: v });
    return true;
  } catch {
    return false;
  }
}

/** The settings as the client sends them, or a sentence in French when something is wrong. */
export function parseReviewSettings(v: unknown): ReviewSettings | string {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return 'Demande invalide.';
  const o = v as Record<string, unknown>;
  const mode = REVIEW_MODES.find((m) => m === o.mode);
  if (!mode) return 'Moment inconnu : off, after_last ou fixed.';
  const weekday = o.weekday ?? DEFAULT_REVIEW.weekday;
  const hour = o.hour ?? DEFAULT_REVIEW.hour;
  if (!isInt(weekday) || weekday < 0 || weekday > 6) return 'Jour invalide (0 pour lundi à 6 pour dimanche).';
  if (!isInt(hour) || hour < 0 || hour > 23) return 'Heure invalide (0 à 23).';
  if (!isTimeZone(o.timeZone)) return 'Fuseau horaire inconnu.';
  let notes: string;
  try {
    notes = cleanText(o.notes ?? '', 0, NOTES_MAX);
  } catch (err) {
    if (err instanceof AiFailure) return `Ce que le coach doit savoir : ${NOTES_MAX} caractères au plus.`;
    throw err;
  }
  return { mode, weekday, hour, timeZone: o.timeZone, notes };
}

export function readReviewSettings(db: DatabaseSync, userId: number): ReviewSettings {
  const raw = getUserSetting(db, userId, SETTINGS_KEY);
  if (raw === undefined) return { ...DEFAULT_REVIEW };
  try {
    const parsed = parseReviewSettings(JSON.parse(raw));
    return typeof parsed === 'string' ? { ...DEFAULT_REVIEW } : parsed;
  } catch {
    return { ...DEFAULT_REVIEW };
  }
}

/** The members who asked for an automatic review. */
export function reviewMembers(db: DatabaseSync): { userId: number; settings: ReviewSettings }[] {
  const rows = db.prepare('SELECT user_id FROM user_settings WHERE key = ? ORDER BY user_id').all(SETTINGS_KEY) as { user_id: number }[];
  return rows.map((r) => ({ userId: r.user_id, settings: readReviewSettings(db, r.user_id) })).filter((m) => m.settings.mode !== 'off');
}

// ---- what is remembered of the automatic runs ----

const unset = (db: DatabaseSync, userId: number, key: string) => db.prepare('DELETE FROM user_settings WHERE user_id = ? AND key = ?').run(userId, key);
const dateOf = (v: string | undefined): string | null => (isValidDate(v) ? v : null);

export const lastReviewedWeek = (db: DatabaseSync, userId: number): string | null => dateOf(getUserSetting(db, userId, LAST_WEEK_KEY));
export const markReviewedWeek = (db: DatabaseSync, userId: number, week: string): void => setUserSetting(db, userId, LAST_WEEK_KEY, week);

export const retryWeek = (db: DatabaseSync, userId: number): string | null => dateOf(getUserSetting(db, userId, RETRY_KEY));
export const setRetryWeek = (db: DatabaseSync, userId: number, week: string | null): void => {
  if (week === null) unset(db, userId, RETRY_KEY);
  else setUserSetting(db, userId, RETRY_KEY, week);
};

export function readReviewError(db: DatabaseSync, userId: number): ReviewError | null {
  const raw = getUserSetting(db, userId, LAST_ERROR_KEY);
  if (raw === undefined) return null;
  try {
    const e = JSON.parse(raw) as Partial<ReviewError> | null;
    return e && typeof e.code === 'string' && typeof e.at === 'number' && isValidDate(e.week) ? { code: e.code as AiCode, at: e.at, week: e.week } : null;
  } catch {
    return null;
  }
}
export const setReviewError = (db: DatabaseSync, userId: number, error: ReviewError | null): void => {
  if (error === null) unset(db, userId, LAST_ERROR_KEY);
  else setUserSetting(db, userId, LAST_ERROR_KEY, JSON.stringify(error));
};

// ---- the clock of a time zone ----

/** The date (YYYY-MM-DD), the weekday (Monday = 0) and the minutes since midnight at `ms` in that zone (UTC when the zone is unknown). */
export function localClock(ms: number, timeZone: string): { date: string; weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: isTimeZone(timeZone) ? timeZone : 'UTC', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  return { date, weekday: (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

// ---- routes ----

/** `GET|PUT /api/ai/review`: the member's choice and why the last automatic review failed, if it did. Mount after `aiSettingsRoutes`. */
export function aiReviewRoutes(app: Hono, o: { db: DatabaseSync; me: (c: Context) => number }): void {
  const { db, me } = o;
  const view = (userId: number) => {
    const e = readReviewError(db, userId);
    return { settings: readReviewSettings(db, userId), lastError: e ? { ...e, message: aiMessage(e.code) } : null };
  };

  app.get('/api/ai/review', (c) => c.json(view(me(c))));

  app.put('/api/ai/review', async (c) => {
    const parsed = parseReviewSettings(await c.req.json().catch(() => null));
    if (typeof parsed === 'string') return c.json({ error: parsed }, 400);
    setUserSetting(db, me(c), SETTINGS_KEY, JSON.stringify(parsed));
    return c.json(view(me(c)));
  });
}
