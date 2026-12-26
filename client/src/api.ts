import { currentPage, loginHref, SignedOutError } from './account';
import type { AiSettings, AiSettingsBody, ApplyBody, Report, ProgrammeBody, ProgrammeProposal, ReviewSettings, ReviewState } from './ai';
import type { BodySummary, BodyWeight, Bootstrap, EquipmentProfile, Gear, NotificationPrefs, Exercise, FeedPage, GarminStatus, GoogleHealthStatus, McpToken, Me, Member, MemberDetail, MemberProgram, Profile, RenphoAuto, RenphoStatus, SessionDetail, StatsSummary, WeeklySummary, Workout, WorkoutItem } from './types';

export class ApiError extends Error {
  /** `code`: the machine code of an AI error (`no_key`, `limit`…); the message is the sentence to show */
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/**
 * `ownSignOut`: the caller handles an expired sign-in itself (bootstrap, finishing a run).
 * Any other call goes straight to the sign-in page, which brings back to the current page.
 */
async function call<T>(path: string, init: RequestInit = {}, { ownSignOut = false } = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init.body instanceof FormData ? init.headers : { 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string; loginUrl?: string };
  if (res.status === 401 && body.error === 'signed_out') {
    const err = new SignedOutError(body.loginUrl ?? '/auth/login');
    if (!ownSignOut) location.assign(loginHref(err.loginUrl, currentPage()));
    throw err;
  }
  if (!res.ok) throw new ApiError(res.status, body.message ?? body.error ?? `erreur ${res.status}`, body.message ? body.error : undefined);
  return body as T;
}

const json = (v: unknown) => JSON.stringify(v);

/** Local YYYY-MM-DD date (the server runs in UTC, the day is the one of the device). */
export function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export type ItemInput = Pick<WorkoutItem, 'exerciseId' | 'sets' | 'targetMin' | 'targetMax' | 'weight' | 'restSeconds' | 'note' | 'implement' | 'superset' | 'springs'>;
export type ExerciseInput = Partial<Pick<Exercise, 'name' | 'muscles' | 'mode' | 'weighted' | 'unilateral' | 'notes'>> & { mediaUrl?: string | null; anim?: string | null };

export const api = {
  bootstrap: () => call<Bootstrap>(`/api/bootstrap?date=${localDate()}`, {}, { ownSignOut: true }),

  createExercise: (e: ExerciseInput) => call<Exercise>('/api/exercises', { method: 'POST', body: json(e) }),
  updateExercise: (id: number, e: ExerciseInput) => call<Exercise>(`/api/exercises/${id}`, { method: 'PUT', body: json(e) }),
  deleteExercise: (id: number) => call<{ ok: true }>(`/api/exercises/${id}`, { method: 'DELETE' }),
  uploadMedia: (id: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return call<Exercise>(`/api/exercises/${id}/media`, { method: 'POST', body: form });
  },
  removeMedia: (id: number) => call<Exercise>(`/api/exercises/${id}/media`, { method: 'DELETE' }),

  createWorkout: (w: { name: string; subtitle?: string; warmup?: string; items: ItemInput[] }) => call<Workout>('/api/workouts', { method: 'POST', body: json(w) }),
  updateWorkout: (id: number, w: { name?: string; subtitle?: string; warmup?: string; items?: ItemInput[] }) => call<Workout>(`/api/workouts/${id}`, { method: 'PUT', body: json(w) }),
  deleteWorkout: (id: number) => call<{ ok: true; schedule: (number | null)[] }>(`/api/workouts/${id}`, { method: 'DELETE' }),

  setSchedule: (days: (number | null)[]) => call<{ schedule: (number | null)[] }>('/api/schedule', { method: 'PUT', body: json({ days }) }),
  setSettings: (s: { restSeconds?: number; equipment?: EquipmentProfile; gear?: Gear; notifications?: NotificationPrefs }) =>
    call<Bootstrap['settings']>('/api/settings', { method: 'PUT', body: json(s) }),

  /** One's own body weights, oldest first; without `from`: all of them. */
  bodyWeights: (from?: string | null, to?: string) => {
    const q = [from ? `from=${from}` : '', to ? `to=${to}` : ''].filter(Boolean).join('&');
    return call<BodyWeight[]>(`/api/body-weights${q ? `?${q}` : ''}`);
  },
  setBodyWeight: (date: string, kg: number) => call<BodyWeight>(`/api/body-weights/${date}`, { method: 'PUT', body: json({ kg }) }),
  deleteBodyWeight: (date: string) => call<{ ok: true }>(`/api/body-weights/${date}`, { method: 'DELETE' }),
  /** One's own body trends and zones over a period; without `from`: since the first weigh-in. */
  body: (from: string | null, to: string) => call<BodySummary>(`/api/body?${from ? `from=${from}&` : ''}to=${to}`),

  finishSession: (s: { workoutId: number; date: string; startedAt: number; finishedAt: number; sets: { exerciseId: number; setIndex: number; reps: number | null; seconds: number | null; weight: number | null; doneAt?: number }[] }) =>
    call<{ id: number; xp: number; profile: Profile }>('/api/sessions', { method: 'POST', body: json(s) }, { ownSignOut: true }),
  session: (id: number) => call<SessionDetail>(`/api/sessions/${id}`),
  /** corrects the values of a finished session's sets */
  updateSessionSets: (id: number, sets: { id: number; reps?: number; seconds?: number; weight: number | null }[]) =>
    call<{ ok: true }>(`/api/sessions/${id}/sets`, { method: 'PUT', body: JSON.stringify({ sets }) }),
  deleteSession: (id: number) => call<{ ok: true; profile: Profile }>(`/api/sessions/${id}`, { method: 'DELETE' }),

  /** Everyone's finished sessions, newest first; `before`: the `next` of the page before (opaque). */
  feed: (before?: string | null) => call<FeedPage>(`/api/feed${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  like: (id: number) => call<{ likes: number; liked: true; first: boolean }>(`/api/sessions/${id}/like`, { method: 'PUT' }),
  unlike: (id: number) => call<{ likes: number; liked: false }>(`/api/sessions/${id}/like`, { method: 'DELETE' }),
  likers: (id: number) => call<{ id: number; name: string }[]>(`/api/sessions/${id}/likes`),

  /** Without `from`: everything since the first session. */
  stats: (from: string | null, to: string) => call<StatsSummary>(`/api/stats?${from ? `from=${from}&` : ''}to=${to}&date=${localDate()}`),
  weekly: (date: string) => call<WeeklySummary>(`/api/stats/weekly?date=${date}`),

  setName: (name: string) => call<Me>('/api/me', { method: 'PUT', body: json({ name }) }),
  members: () => call<Member[]>(`/api/members?date=${localDate()}`),
  member: (id: number) => call<MemberDetail>(`/api/members/${id}?date=${localDate()}`),
  /** Same as `stats`, for any member (signed-in mode only). */
  memberStats: (id: number, from: string | null, to: string) => call<StatsSummary>(`/api/members/${id}/stats?${from ? `from=${from}&` : ''}to=${to}&date=${localDate()}`),
  memberProgram: (id: number) => call<MemberProgram>(`/api/members/${id}/program`),
  copyProgram: (id: number) => call<MemberProgram>(`/api/members/${id}/program/copy`, { method: 'POST' }),

  aiSettings: () => call<{ settings: AiSettings | null }>('/api/ai/settings').then((r) => r.settings),
  saveAiSettings: (b: AiSettingsBody) => call<AiSettings>('/api/ai/settings', { method: 'PUT', body: json(b) }),
  deleteAiSettings: () => call<unknown>('/api/ai/settings', { method: 'DELETE' }),
  /** A draft from the member's AI service: nothing is saved (up to a minute). */
  aiProgramme: (b: ProgrammeBody) => call<ProgrammeProposal>(`/api/ai/programme?date=${localDate()}`, { method: 'POST', body: json(b) }),
  /** Writes the draft into the programme: `replace` or `add` next to the existing workouts. */
  applyAiProgramme: (b: ApplyBody) => call<{ workouts: number[] }>('/api/ai/programme/apply', { method: 'POST', body: json(b) }),

  /** The stored analysis of the last 8 weeks, or null when none was made yet. */
  aiReport: () => call<{ report: Report | null }>('/api/ai/analysis'),
  /** A new analysis (up to a minute): replaces the stored one. */
  aiAnalyse: () => call<Report>(`/api/ai/analysis?date=${localDate()}`, { method: 'POST' }),
  /** Applies or ignores one suggestion: the report as it is now. */
  /** `createdAt`: the date of the report the card belongs to; the server refuses it when a newer report is stored. */
  aiSuggestion: (id: number, action: 'apply' | 'ignore', createdAt: number) => call<{ report: Report }>(`/api/ai/analysis/suggestions/${id}`, { method: 'POST', body: json({ action, createdAt }) }),
  /** Applies or ignores every pending suggestion of that report; `outdated`: the ones that no longer fit the programme (still pending). */
  aiSuggestionsAll: (action: 'apply' | 'ignore', createdAt: number) => call<{ report: Report; outdated: number[] }>('/api/ai/analysis/suggestions', { method: 'POST', body: json({ action, createdAt }) }),
  /** The weekly review that comes by itself: when, the notes for the coach, and why the last one failed if it did. */
  aiReview: () => call<ReviewState>('/api/ai/review'),
  saveAiReview: (b: ReviewSettings) => call<ReviewState>('/api/ai/review', { method: 'PUT', body: json(b) }),

  mcpTokens: () => call<McpToken[]>('/api/mcp-tokens'),
  createMcpToken: (label: string) => call<{ id: number; token: string }>('/api/mcp-tokens', { method: 'POST', body: json({ label }) }),
  deleteMcpToken: (id: number) => call<{ ok: true }>(`/api/mcp-tokens/${id}`, { method: 'DELETE' }),

  /** This device's Web Push subscription, for the member signed in (idempotent: sent again freely). */
  pushSubscribe: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) => call<unknown>('/api/push/subscriptions', { method: 'POST', body: json(sub) }),
  pushUnsubscribe: (endpoint: string) => call<unknown>('/api/push/subscriptions', { method: 'DELETE', body: json({ endpoint }) }),
  pushTest: () => call<{ sent: number }>('/api/push/test', { method: 'POST' }),

  garmin: () => call<GarminStatus>('/api/garmin'),
  garminLogin: (email: string, password: string) => call<GarminStatus>('/api/garmin/login', { method: 'POST', body: json({ email, password }) }),
  garminMfa: (code: string) => call<GarminStatus>('/api/garmin/mfa', { method: 'POST', body: json({ code }) }),
  garminSync: () => call<GarminStatus>('/api/garmin/sync', { method: 'POST' }),
  garminLogout: () => call<GarminStatus>('/api/garmin', { method: 'DELETE' }),
  googleHealth: () => call<GoogleHealthStatus>('/api/google-health'),
  googleHealthSync: () => call<GoogleHealthStatus>('/api/google-health/sync', { method: 'POST' }),
  googleHealthLeave: () => call<GoogleHealthStatus>('/api/google-health', { method: 'DELETE' }),
  renpho: () => call<RenphoStatus>('/api/renpho'),
  renphoConnect: (email: string, password: string) => call<RenphoStatus>('/api/renpho/connect', { method: 'POST', body: json({ email, password }) }),
  renphoSync: () => call<RenphoStatus>('/api/renpho/sync', { method: 'POST' }),
  renphoAuto: (auto: RenphoAuto) => call<RenphoStatus>('/api/renpho/auto', { method: 'PUT', body: json({ auto }) }),
  /** `withData`: the measurements imported from Renpho go too */
  renphoLeave: (withData: boolean) => call<RenphoStatus>(`/api/renpho${withData ? '?data=1' : ''}`, { method: 'DELETE' }),
};
