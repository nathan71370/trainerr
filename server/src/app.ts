import { Hono, type Context } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import type { DatabaseSync } from 'node:sqlite';
import { copyFileSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { extname, join } from 'node:path';
import { getUserSetting, setUserSetting, type ExerciseRow, type WorkoutItemRow, type WorkoutRow } from './db.ts';
import { CATALOG } from './catalog/index.ts';
import { parseProfile, readProfile } from './equipment.ts';
import { isImplement, parseGear, readGear } from './gear.ts';
import { createGoogleHealth, googleHealthRoutes, type GoogleHealthConfig } from './googleHealth.ts';
import { createRenpho, renphoRoutes, type RenphoConfig } from './renpho.ts';
import { cleanBodyKg, deleteBodyWeight, latestBodyWeights, listBodyWeights, MANUAL, recordBodyWeight } from './bodyWeight.ts';
import { levelFor, sessionXp } from './xp.ts';
import { createGarminSync, GarminError, type GarminFor } from './garminSync.ts';
import { isValidDate, weeklySummary } from './weekly.ts';
import { appendWorkouts, fillEmptyDays, inTransaction, insertWorkout, isSprings, MAX_SECONDS, nextWorkoutPosition, parseItems, replaceItems, scheduleOf, setScheduleDay, SPRINGS_ERROR } from './programme.ts';
import { statsSummary } from './stats.ts';
import { bodySummary } from './body.ts';
import { cleanName, getUser, LOCAL_USER_ID, memberFor, renameUser } from './users.ts';
import { noAuth, type AuthLayer } from './auth.ts';
import { handleMcpRequest } from './mcp.ts';
import { aiSettingsRoutes } from './ai/settings.ts';
import { rateLimit } from './ai/rateLimit.ts';
import { createAsk } from './ai/ask.ts';
import { aiProgrammeRoutes } from './ai/programme.ts';
import { aiAnalysisRoutes, reportCard } from './ai/analysis.ts';
import { aiReviewRoutes } from './ai/reviewSettings.ts';
import { createReviewer, type Reviewer } from './ai/review.ts';
import type { AiOptions } from './ai/types.ts';
import { createMcpToken, deleteMcpToken, listMcpTokens } from './mcpTokens.ts';
import { sessionRecords } from './records.ts';
import { feedPage } from './feed.ts';
import { handleFeedRequest } from './feedDoor.ts';
import { memberCards } from './members.ts';
import { likeSession, unlikeSession, likers, likeCount, hasLiked } from './likes.ts';
import {
  deleteSubscription, FUTURE_SLACK_MS, notifySessionFinished, notifySessionLiked, notifyTest, parsePrefs, parseSubscription, readPrefs, savePrefs, saveSubscription,
  type PushSender,
} from './push.ts';

export interface AppOptions {
  db: DatabaseSync;
  /** folder of uploaded photos/gifs (under DATA_DIR) */
  mediaDir: string;
  staticDir?: string;
  now?: () => number;
  /** upload to Garmin Connect; absent = feature unavailable */
  garmin?: GarminFor;
  /** who is making the request; default: nobody signs in, everything is the local member's */
  auth?: AuthLayer;
  /** where the home button of the header leads (a start page listing the apps); absent or null = no button */
  homeHref?: string | null;
  /** Web Push sender; absent = no notifications (always absent without sign-in) */
  push?: PushSender;
  /** AI coach: the key box and the guarded fetch; absent or null = feature unavailable (no SECRET_KEY) */
  ai?: AiOptions | null;
  /** tests: receives each notification job started after a response, to wait for it */
  onNotify?: (job: Promise<unknown>) => void;
  /** body weight read from Google Health; absent or null = the server is not set up for it */
  googleHealth?: GoogleHealthConfig | null;
  /** body composition read from the Renpho cloud; absent or null = the server is not set up for it (no SECRET_KEY) */
  renpho?: RenphoConfig | null;
  /**
   * receives, once, the background beat (the automatic weekly reviews, the Google Health and Renpho imports) when there is anything
   * to run: the caller decides when it beats (a timer in `index.ts`, by hand in tests)
   */
  onTick?: (tick: (nowMs: number) => Promise<void>) => void;
}

const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
const MEDIA_TYPES: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
};
const EXT_TYPES: Record<string, string> = Object.fromEntries(Object.entries(MEDIA_TYPES).map(([t, e]) => [e, t]));

type Json = Record<string, unknown>;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max = 200): string | undefined => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);

const CATALOG_BY_SLUG = new Map(CATALOG.map((e) => [e.slug, e]));

function exerciseJson(r: ExerciseRow) {
  return {
    id: r.id,
    name: r.name,
    muscles: r.muscles,
    mode: r.mode,
    weighted: r.weighted === 1,
    unilateral: r.unilateral === 1,
    notes: r.notes,
    media: r.media,
    anim: r.anim,
    builtin: r.builtin === 1,
    // catalogue fields; a member's own exercise has none
    slug: r.slug,
    group: r.muscle_group,
    equipment: r.equipment ? (JSON.parse(r.equipment) as string[]) : [],
    discipline: r.discipline,
    load: r.load_kind ?? (r.weighted === 1 ? 'kg' : 'none'),
    // no column: read from the code catalogue
    defaultSprings: (r.slug === null ? undefined : CATALOG_BY_SLUG.get(r.slug)?.defaultSprings) ?? null,
  };
}

const ANIM_SLUG = /^[a-z0-9-]{1,40}$/;
/** null = no animation; undefined = invalid value */
function animOf(v: unknown): string | null | undefined {
  if (v === null || v === '') return null;
  return typeof v === 'string' && ANIM_SLUG.test(v) ? v : undefined;
}

function itemJson(r: WorkoutItemRow) {
  return {
    id: r.id,
    exerciseId: r.exercise_id,
    position: r.position,
    sets: r.sets,
    targetMin: r.target_min,
    targetMax: r.target_max,
    weight: r.weight,
    restSeconds: r.rest_seconds,
    note: r.note,
    implement: r.implement,
    superset: r.superset === 1,
    springs: r.springs,
  };
}

/** Monday = 0 … Sunday = 6, from a local YYYY-MM-DD date. */
export function weekdayOf(date: string): number {
  const d = new Date(`${date}T12:00:00Z`);
  return (d.getUTCDay() + 6) % 7;
}

function localDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function createApp({ db, mediaDir, staticDir, now = () => Date.now(), garmin: garminOpt, auth = noAuth, homeHref = null, push, ai = null, googleHealth = null, renpho = null, onNotify, onTick }: AppOptions): Hono {
  const app = new Hono();
  const unavailable = new Map<number, ReturnType<typeof createGarminSync>>();
  const garmin: GarminFor =
    garminOpt ??
    ((userId) => {
      let sync = unavailable.get(userId);
      if (!sync) {
        sync = createGarminSync({ db, userId, bridge: { available: false, open: () => Promise.reject(new Error('Garmin indisponible')) } });
        unavailable.set(userId, sync);
      }
      return sync;
    });
  mkdirSync(mediaDir, { recursive: true });

  // ---- prepared statements ----
  const q = {
    // a member sees the built-in exercises (user_id NULL) and their own
    exercises: db.prepare('SELECT * FROM exercises WHERE user_id IS NULL OR user_id = ? ORDER BY builtin DESC, id'),
    exercise: db.prepare('SELECT * FROM exercises WHERE id = ? AND (user_id IS NULL OR user_id = ?)'),
    workouts: db.prepare('SELECT * FROM workouts WHERE user_id = ? ORDER BY position, id'),
    workout: db.prepare('SELECT * FROM workouts WHERE id = ? AND user_id = ?'),
    items: db.prepare('SELECT * FROM workout_items WHERE workout_id = ? ORDER BY position, id'),
    schedule: db.prepare('SELECT weekday, workout_id FROM schedule WHERE user_id = ? ORDER BY weekday'),
    profile: db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp, COUNT(*) AS n FROM sessions WHERE user_id = ?'),
    sessionByDate: db.prepare('SELECT id FROM sessions WHERE user_id = ? AND local_date = ? AND workout_id = ? ORDER BY finished_at DESC LIMIT 1'),
    recent: db.prepare(`
      SELECT s.id, s.workout_id, s.workout_name, s.local_date, s.started_at, s.finished_at, s.xp, s.records, s.user_id, u.name AS member_name,
             (SELECT COUNT(*) FROM session_sets ss WHERE ss.session_id = s.id) AS sets_done
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.user_id = ? ORDER BY s.finished_at DESC LIMIT ?`),
    lastPerf: db.prepare(`
      SELECT ss.exercise_id, ss.session_id, s.local_date, ss.set_index, ss.reps, ss.seconds, ss.weight, ss.springs
      FROM session_sets ss JOIN sessions s ON s.id = ss.session_id
      WHERE ss.exercise_id IS NOT NULL AND s.user_id = ?
        AND ss.session_id = (SELECT ss2.session_id FROM session_sets ss2 JOIN sessions s2 ON s2.id = ss2.session_id
                             WHERE ss2.exercise_id = ss.exercise_id AND s2.user_id = s.user_id ORDER BY s2.finished_at DESC LIMIT 1)
      ORDER BY ss.exercise_id, ss.set_index`),
    /** any member's session: the feed reads them */
    session: db.prepare('SELECT s.*, u.name AS member_name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?'),
    // the discipline of each set's exercise; an exercise deleted since reads as strength
    sessionSets: db.prepare("SELECT ss.*, COALESCE(e.discipline, 'strength') AS discipline FROM session_sets ss LEFT JOIN exercises e ON e.id = ss.exercise_id WHERE ss.session_id = ? ORDER BY ss.id"),
  };

  const workoutJson = (w: WorkoutRow) => ({
    id: w.id,
    name: w.name,
    subtitle: w.subtitle,
    warmup: w.warmup,
    items: (q.items.all(w.id) as unknown as WorkoutItemRow[]).map(itemJson),
  });
  const profileJson = (userId: number) => {
    const p = q.profile.get(userId) as { xp: number; n: number };
    return { totalXp: p.xp, ...levelFor(p.xp), sessions: p.n };
  };
  const scheduleJson = (userId: number) => scheduleOf(db, userId);
  const restSeconds = (userId: number) => Number(getUserSetting(db, userId, 'restSeconds') ?? 90);
  const equipmentOf = (userId: number) => readProfile(getUserSetting(db, userId, 'equipment'));
  const gearOf = (userId: number) => readGear(getUserSetting(db, userId, 'gear'));
  const settingsJson = (userId: number) => ({ restSeconds: restSeconds(userId), equipment: equipmentOf(userId), gear: gearOf(userId), notifications: readPrefs(db, userId) });
  /** the member's latest body weight; private: only ever read for `me(c)` */
  const bodyWeightJson = (userId: number) => {
    const w = latestBodyWeights(db, userId, 1)[0];
    return w ? { date: w.date, kg: w.kg } : null;
  };
  const exerciseOf = (id: unknown, userId: number) => (isInt(id) ? (q.exercise.get(id, userId) as unknown as ExerciseRow | undefined) : undefined);
  const workoutOf = (id: unknown, userId: number) => (isInt(id) ? (q.workout.get(id, userId) as unknown as WorkoutRow | undefined) : undefined);
  const programJson = (userId: number) => ({
    workouts: (q.workouts.all(userId) as unknown as WorkoutRow[]).map(workoutJson),
    schedule: scheduleJson(userId),
    exercises: (q.exercises.all(userId) as unknown as ExerciseRow[]).map(exerciseJson),
  });
  const meJson = (userId: number) => {
    const u = getUser(db, userId);
    return { id: userId, name: u?.name ?? cleanName(''), isAdmin: u?.is_admin === 1 };
  };
  /** member id of the request, set by the middleware on /api/* */
  const MEMBER = 'trainerrMember';
  const me = (c: Context): number => c.get(MEMBER as never) as number;
  /** social features (feed, likes, member pages, push) need sign-in: alone there is nobody to follow */
  const social = () => auth.mode !== 'none';
  /** the push sender when notifications are on */
  const pusher = (): PushSender | undefined => (social() ? push : undefined);
  /** set further down with the AI routes; null without the AI coach */
  let reviewer: Reviewer | null = null;
  /** starts a notification job on the next turn of the event loop, after the response; jobs never reject (they catch and log themselves) */
  const background = (start: () => Promise<unknown>) => {
    const job = new Promise((resolve) => setImmediate(() => resolve(start())));
    onNotify?.(job);
  };

  const localMediaPath = (media: string | null) => (media && media.startsWith('/media/') ? join(mediaDir, media.slice('/media/'.length)) : null);
  const removeLocalMedia = (media: string | null) => {
    const p = localMediaPath(media);
    if (p) try { unlinkSync(p); } catch { /* already gone */ }
  };

  app.get('/api/health', (c) => c.json({ ok: true }));

  // The feed for another app: its own Bearer token (FEED_TOKEN) instead of a session, so it is declared before the
  // member guard below, and listed in the public paths of the sign-in layer. See feedDoor.ts.
  app.get('/api/v1/feed', (c) => handleFeedRequest(c.req.raw, db, social()));

  // AUTH_MODE=oidc: sign-in routes, then a session is required (except on the public paths)
  if (auth.middleware) app.use('*', auth.middleware);

  // Refuse the writes triggered from another origin (CSRF), with or without sign-in.
  app.use('/api/*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const site = c.req.header('sec-fetch-site');
      if (site) {
        // recent browsers: the header is authoritative (and survives proxies that rewrite Host)
        if (site !== 'same-origin' && site !== 'none') return c.json({ error: 'origine refusée' }, 403);
      } else {
        const origin = c.req.header('origin');
        const host = c.req.header('host');
        if (origin && host) {
          let oh: string | null = null;
          try { oh = new URL(origin).host; } catch { oh = null; }
          if (oh !== host) return c.json({ error: 'origine refusée' }, 403);
        }
      }
    }
    await next();
  });

  // Every API route works for one member: the local member without sign-in, else the signed-in person.
  app.use('/api/*', async (c, next) => {
    let member = LOCAL_USER_ID;
    if (auth.mode !== 'none') {
      const who = auth.identify(c);
      if (!who) return c.json({ error: 'signed_out', loginUrl: '/auth/login' }, 401);
      member = memberFor(db, who, now());
    }
    c.set(MEMBER as never, member as never);
    await next();
  });

  // ---- full state for the client ----
  app.get('/api/bootstrap', (c) => {
    const uid = me(c);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(c.req.query('date') ?? '') ? (c.req.query('date') as string) : localDate(now());
    const weekday = weekdayOf(date);
    const schedule = scheduleJson(uid);
    const workoutId = schedule[weekday];
    const todaySession = workoutId === null ? undefined : (q.sessionByDate.get(uid, date, workoutId) as { id: number } | undefined);

    type PerfSet = { reps: number | null; seconds: number | null; weight: number | null; springs: number | null };
    const lastPerformance: Record<string, { date: string; sets: PerfSet[] }> = {};
    for (const r of q.lastPerf.all(uid) as unknown as ({ exercise_id: number; local_date: string } & PerfSet)[]) {
      const k = String(r.exercise_id);
      lastPerformance[k] ??= { date: r.local_date, sets: [] };
      lastPerformance[k].sets.push({ reps: r.reps, seconds: r.seconds, weight: r.weight, springs: r.springs });
    }

    return c.json({
      authMode: auth.mode,
      accountHref: auth.accountHref?.() ?? null,
      homeHref,
      me: meJson(uid),
      settings: settingsJson(uid),
      bodyWeight: bodyWeightJson(uid),
      push: pusher() ? { publicKey: pusher()!.publicKey } : null,
      ai: ai ? { configured: !!db.prepare('SELECT 1 FROM ai_settings WHERE user_id = ?').get(uid) } : null,
      // the stored analysis in three facts, for the card of an automatic weekly review on the home screen
      aiReview: ai ? reportCard(db, uid) : null,
      // body weight from Google Health: null when the server is not set up for it
      googleHealth: googleHealth ? { connected: !!db.prepare('SELECT 1 FROM google_health WHERE user_id = ? AND token_cipher IS NOT NULL').get(uid) } : null,
      // body composition from the Renpho cloud: null when the server is not set up for it
      renpho: renpho ? { connected: !!db.prepare('SELECT 1 FROM renpho WHERE user_id = ? AND login_cipher IS NOT NULL').get(uid) } : null,
      exercises: (q.exercises.all(uid) as unknown as ExerciseRow[]).map(exerciseJson),
      workouts: (q.workouts.all(uid) as unknown as WorkoutRow[]).map(workoutJson),
      schedule,
      today: { date, weekday, workoutId, sessionId: todaySession?.id ?? null },
      profile: profileJson(uid),
      recentSessions: (q.recent.all(uid, 60) as Json[]).map(sessionSummary),
      lastPerformance,
    });
  });

  function sessionSummary(r: Json) {
    return {
      id: r.id,
      workoutId: r.workout_id,
      workoutName: r.workout_name,
      date: r.local_date,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      durationSeconds: Math.max(0, Math.round(((r.finished_at as number) - (r.started_at as number)) / 1000)),
      xp: r.xp,
      setsDone: r.sets_done,
      records: r.records,
      member: { id: r.user_id, name: r.member_name },
    };
  }

  // ---- exercises ----
  app.post('/api/exercises', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const name = str(b.name);
    if (!name) return c.json({ error: 'nom requis' }, 400);
    const mode = b.mode === 'time' ? 'time' : 'reps';
    const anim = b.anim === undefined ? null : animOf(b.anim);
    if (anim === undefined) return c.json({ error: 'animation inconnue' }, 400);
    const r = db
      .prepare('INSERT INTO exercises (name, muscles, mode, weighted, unilateral, notes, media, anim, builtin, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)')
      .run(name, str(b.muscles) ?? '', mode, b.weighted ? 1 : 0, b.unilateral ? 1 : 0, str(b.notes, 2000) ?? '', mediaUrlOf(b.mediaUrl), anim, now(), me(c));
    return c.json(exerciseJson(exerciseOf(Number(r.lastInsertRowid), me(c))!), 201);
  });

  function mediaUrlOf(v: unknown): string | null {
    const s = str(v, 2000);
    if (!s) return null;
    try {
      const u = new URL(s);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    } catch {
      return null;
    }
  }

  // the catalogue (built-in exercises) is shared by every member: nobody edits or deletes it
  const catalogueLocked = (c: Context) => c.json({ error: 'exercice du catalogue : non modifiable' }, 403);

  app.put('/api/exercises/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const cur = exerciseOf(id, me(c));
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
    if (cur.builtin) return catalogueLocked(c);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const name = b.name === undefined ? cur.name : str(b.name);
    if (!name) return c.json({ error: 'nom requis' }, 400);
    let media = cur.media;
    if (b.mediaUrl !== undefined) {
      const url = mediaUrlOf(b.mediaUrl);
      if (b.mediaUrl && !url) return c.json({ error: 'URL invalide' }, 400);
      if (url !== media) removeLocalMedia(cur.media);
      media = url;
    }
    const anim = b.anim === undefined ? cur.anim : animOf(b.anim);
    if (anim === undefined) return c.json({ error: 'animation inconnue' }, 400);
    db.prepare('UPDATE exercises SET name = ?, muscles = ?, mode = ?, weighted = ?, unilateral = ?, notes = ?, media = ?, anim = ? WHERE id = ?').run(
      name,
      b.muscles === undefined ? cur.muscles : str(b.muscles) ?? '',
      b.mode === undefined ? cur.mode : b.mode === 'time' ? 'time' : 'reps',
      b.weighted === undefined ? cur.weighted : b.weighted ? 1 : 0,
      b.unilateral === undefined ? cur.unilateral : b.unilateral ? 1 : 0,
      b.notes === undefined ? cur.notes : str(b.notes, 2000) ?? '',
      media,
      anim,
      id,
    );
    return c.json(exerciseJson(exerciseOf(id, me(c))!));
  });

  app.delete('/api/exercises/:id', (c) => {
    const id = Number(c.req.param('id'));
    const cur = exerciseOf(id, me(c));
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
    if (cur.builtin) return catalogueLocked(c);
    removeLocalMedia(cur.media);
    db.prepare('DELETE FROM exercises WHERE id = ?').run(id);
    return c.json({ ok: true });
  });

  app.post('/api/exercises/:id/media', async (c) => {
    const id = Number(c.req.param('id'));
    const cur = exerciseOf(id, me(c));
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
    if (cur.builtin) return catalogueLocked(c);
    const body = await c.req.parseBody().catch(() => ({}));
    const file = (body as Record<string, unknown>).file;
    if (!(file instanceof File)) return c.json({ error: 'fichier manquant' }, 400);
    const ext = MEDIA_TYPES[file.type];
    if (!ext) return c.json({ error: 'format accepté : PNG, JPEG, GIF ou WebP' }, 415);
    if (file.size > MAX_MEDIA_BYTES) return c.json({ error: 'fichier trop lourd (8 Mo max)' }, 413);
    const name = `${id}-${randomBytes(6).toString('hex')}${ext}`;
    writeFileSync(join(mediaDir, name), Buffer.from(await file.arrayBuffer()));
    removeLocalMedia(cur.media);
    db.prepare('UPDATE exercises SET media = ? WHERE id = ?').run(`/media/${name}`, id);
    return c.json(exerciseJson(exerciseOf(id, me(c))!));
  });

  app.delete('/api/exercises/:id/media', (c) => {
    const id = Number(c.req.param('id'));
    const cur = exerciseOf(id, me(c));
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
    if (cur.builtin) return catalogueLocked(c);
    removeLocalMedia(cur.media);
    db.prepare('UPDATE exercises SET media = NULL WHERE id = ?').run(id);
    return c.json(exerciseJson(exerciseOf(id, me(c))!));
  });

  app.get('/media/:name', (c) => {
    const name = c.req.param('name');
    if (!/^[\w-]+\.(png|jpg|gif|webp)$/.test(name)) return c.notFound();
    const path = join(mediaDir, name);
    try {
      const size = statSync(path).size;
      const body = readFileSync(path);
      return new Response(body, {
        headers: {
          'content-type': EXT_TYPES[extname(name)] ?? 'application/octet-stream',
          'content-length': String(size),
          'cache-control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      return c.notFound();
    }
  });

  // ---- workouts (templates) ----
  app.post('/api/workouts', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const name = str(b.name);
    if (!name) return c.json({ error: 'nom requis' }, 400);
    const uid = me(c);
    const items = b.items === undefined ? [] : parseItems(db, b.items, uid);
    if (typeof items === 'string') return c.json({ error: items }, 400);
    const pos = nextWorkoutPosition(db, uid);
    const id = insertWorkout(db, { name, subtitle: str(b.subtitle) ?? '', warmup: str(b.warmup, 1000) ?? '', position: pos, createdAt: now(), userId: uid });
    replaceItems(db, id, items);
    return c.json(workoutJson(workoutOf(id, uid)!), 201);
  });

  app.put('/api/workouts/:id', async (c) => {
    const uid = me(c);
    const id = Number(c.req.param('id'));
    const cur = workoutOf(id, uid);
    if (!cur) return c.json({ error: 'séance inconnue' }, 404);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const name = b.name === undefined ? cur.name : str(b.name);
    if (!name) return c.json({ error: 'nom requis' }, 400);
    const items = b.items === undefined ? undefined : parseItems(db, b.items, uid);
    if (typeof items === 'string') return c.json({ error: items }, 400);
    db
      .prepare('UPDATE workouts SET name = ?, subtitle = ?, warmup = ? WHERE id = ? AND user_id = ?')
      .run(name, b.subtitle === undefined ? cur.subtitle : str(b.subtitle) ?? '', b.warmup === undefined ? cur.warmup : str(b.warmup, 1000) ?? '', id, uid);
    if (items) replaceItems(db, id, items);
    return c.json(workoutJson(workoutOf(id, uid)!));
  });

  app.delete('/api/workouts/:id', (c) => {
    const uid = me(c);
    const id = Number(c.req.param('id'));
    if (!workoutOf(id, uid)) return c.json({ error: 'séance inconnue' }, 404);
    db.prepare('DELETE FROM workouts WHERE id = ? AND user_id = ?').run(id, uid);
    return c.json({ ok: true, schedule: scheduleJson(uid) });
  });

  // ---- schedule & settings ----
  app.put('/api/schedule', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const days = b.days;
    if (!Array.isArray(days) || days.length !== 7) return c.json({ error: '7 jours attendus' }, 400);
    const uid = me(c);
    for (const d of days) if (d !== null && !workoutOf(d, uid)) return c.json({ error: 'séance inconnue' }, 400);
    (days as (number | null)[]).forEach((d, i) => setScheduleDay(db, uid, i, d));
    return c.json({ schedule: scheduleJson(uid) });
  });

  app.put('/api/settings', async (c) => {
    const raw = await c.req.json().catch(() => null);
    const b = (raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Json;
    const hasRest = b.restSeconds !== undefined;
    const hasEquipment = b.equipment !== undefined;
    const hasNotifications = b.notifications !== undefined;
    const hasGear = b.gear !== undefined;
    if (!hasRest && !hasEquipment && !hasNotifications && !hasGear) return c.json({ error: 'réglage manquant' }, 400);
    if (hasRest && (!isInt(b.restSeconds) || b.restSeconds < 10 || b.restSeconds > 600)) return c.json({ error: 'repos entre 10 et 600 s' }, 400);
    const profile = hasEquipment ? parseProfile(b.equipment) : undefined;
    if (hasEquipment && !profile) return c.json({ error: 'matériel invalide' }, 400);
    const prefs = hasNotifications ? parsePrefs(b.notifications) : undefined;
    if (hasNotifications && !prefs) return c.json({ error: 'notifications invalides' }, 400);
    const gear = hasGear ? parseGear(b.gear) : undefined;
    if (hasGear && !gear) return c.json({ error: 'barres ou disques invalides' }, 400);
    if (hasRest) setUserSetting(db, me(c), 'restSeconds', String(b.restSeconds));
    if (profile) setUserSetting(db, me(c), 'equipment', JSON.stringify(profile));
    if (prefs) savePrefs(db, me(c), prefs);
    if (gear) setUserSetting(db, me(c), 'gear', JSON.stringify(gear));
    return c.json(settingsJson(me(c)));
  });

  // ---- body weight: one value a day, private (the caller's own only, never on a member page or in the feed) ----
  app.get('/api/body-weights', (c) => {
    const from = c.req.query('from');
    const to = c.req.query('to');
    if ((from !== undefined && !isValidDate(from)) || (to !== undefined && !isValidDate(to))) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    if (from !== undefined && to !== undefined && from > to) return c.json({ error: 'la période commence après sa fin' }, 400);
    return c.json(listBodyWeights(db, me(c), { from, to }));
  });
  app.put('/api/body-weights/:date', async (c) => {
    const date = c.req.param('date');
    if (!isValidDate(date)) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const kg = cleanBodyKg(b?.kg);
    if (kg === undefined) return c.json({ error: 'poids entre 20 et 400 kg' }, 400);
    recordBodyWeight(db, me(c), date, kg, MANUAL, now());
    return c.json({ date, kg, source: MANUAL });
  });
  app.delete('/api/body-weights/:date', (c) => {
    const date = c.req.param('date');
    if (!isValidDate(date) || !deleteBodyWeight(db, me(c), date)) return c.json({ error: 'pesée inconnue' }, 404);
    return c.json({ ok: true, bodyWeight: bodyWeightJson(me(c)) });
  });

  // ---- body trends and zones against weekly sets: the caller's own only ----
  app.get('/api/body', (c) => {
    const from = c.req.query('from');
    const to = c.req.query('to') ?? localDate(now());
    if ((from !== undefined && !isValidDate(from)) || !isValidDate(to)) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    if (from !== undefined && from > to) return c.json({ error: 'la période commence après sa fin' }, 400);
    return c.json(bodySummary(db, me(c), { from, to }));
  });

  // ---- completed sessions (history) ----
  app.post('/api/sessions', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const uid = me(c);
    if (!isInt(b.workoutId)) return c.json({ error: 'séance requise' }, 400);
    const w = workoutOf(b.workoutId, uid);
    if (!w) return c.json({ error: 'séance inconnue' }, 404);
    const date = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : localDate(now());
    // a wrong device clock cannot date a session after now + 5 min (it would stay on top of everyone's feed)
    const latest = now() + FUTURE_SLACK_MS;
    // a start beyond the bound is kept as sent so a resend always matches (the stored start may then be after the stored end; readers clamp durations at 0)
    const startedAt = isNum(b.startedAt) ? b.startedAt : now();
    const sentEnd = Math.max(isNum(b.finishedAt) ? b.finishedAt : now(), startedAt);
    const finishedAt = Math.min(sentEnd, latest);
    if (!Array.isArray(b.sets) || b.sets.length === 0) return c.json({ error: 'aucune série faite' }, 400);
    const sets: { exerciseId: number; name: string; setIndex: number; reps: number | null; seconds: number | null; weight: number | null; springs: number | null; doneAt: number | null }[] = [];
    for (const raw of b.sets) {
      const s = (raw ?? {}) as Json;
      const ex = exerciseOf(s.exerciseId, uid);
      if (!ex) return c.json({ error: 'exercice inconnu dans les séries' }, 400);
      // a set on springs never carries kilograms, any other set never carries springs; an older client may send neither
      const onSprings = ex.load_kind === 'springs';
      sets.push({
        exerciseId: ex.id,
        name: ex.name,
        setIndex: isInt(s.setIndex) ? s.setIndex : sets.length,
        reps: isInt(s.reps) && s.reps >= 0 ? s.reps : null,
        // a finished session is never refused: a longer set (a clock gone wrong) is kept at the bound the correction accepts
        seconds: isInt(s.seconds) && s.seconds >= 0 ? Math.min(s.seconds, MAX_SECONDS) : null,
        weight: !onSprings && isNum(s.weight) && s.weight >= 0 ? s.weight : null,
        springs: onSprings && isSprings(s.springs) ? s.springs : null,
        doneAt: isNum(s.doneAt) && s.doneAt > 0 ? Math.round(s.doneAt) : null,
      });
    }
    // a double tap or a retry after a lost answer sends the same session again: it is saved once
    if (isNum(b.startedAt)) {
      const same = db.prepare('SELECT id, xp FROM sessions WHERE user_id = ? AND workout_id = ? AND started_at = ?').get(uid, w.id, startedAt) as { id: number; xp: number } | undefined;
      if (same) return c.json({ id: same.id, xp: same.xp, profile: profileJson(uid) }, 200);
    }
    const xp = sessionXp({ setsDone: sets.length });
    db.prepare('BEGIN').run();
    let id: number;
    try {
      id = Number(
        db.prepare('INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(w.id, w.name, date, startedAt, finishedAt, xp, uid).lastInsertRowid,
      );
      const ins = db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight, springs, done_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const s of sets) ins.run(id, s.exerciseId, s.name, s.setIndex, s.reps, s.seconds, s.weight, s.springs, s.doneAt);
      // counted once, here: a replay (200 above) never recomputes them
      db.prepare('UPDATE sessions SET records = ? WHERE id = ?').run(sessionRecords(db, id), id);
      db.prepare('COMMIT').run();
    } catch (e) {
      db.prepare('ROLLBACK').run();
      throw e;
    }
    // the session goes to Garmin in the background; a failure never affects what was saved
    garmin(uid).start([id]);
    // only here, never on the replay above; an old session saved late is filtered by notifySessionFinished (12 h)
    // a session sent as ending in the future (clamped above) notifies nobody
    const sender = pusher();
    if (sender && sentEnd <= latest) {
      const at = now();
      background(() => notifySessionFinished(db, sender, id, at));
    }
    // weekly review "after the last session of the week": in the background too, and never on the replay above
    if (reviewer && sentEnd <= latest) {
      const r = reviewer;
      background(() => r.sessionSaved(uid, { date, finishedAt }));
    }
    return c.json({ id, xp, profile: profileJson(uid) }, 201);
  });

  app.get('/api/sessions/:id', (c) => {
    const id = Number(c.req.param('id'));
    const s = q.session.get(id) as Json | undefined;
    if (!s) return c.json({ error: 'séance inconnue' }, 404);
    const sets = (q.sessionSets.all(id) as Json[]).map((r) => ({
      id: r.id,
      exerciseId: r.exercise_id,
      exerciseName: r.exercise_name,
      setIndex: r.set_index,
      reps: r.reps,
      seconds: r.seconds,
      weight: r.weight,
      springs: r.springs,
      discipline: r.discipline,
      doneAt: r.done_at,
    }));
    return c.json({ ...sessionSummary({ ...s, sets_done: sets.length }), likes: likeCount(db, id), liked: hasLiked(db, id, me(c)), sets });
  });

  // corrects the values of a finished session (a wrong weight, a miscounted rep): same sets, same exercises, same order
  app.put('/api/sessions/:id/sets', async (c) => {
    const uid = me(c);
    const id = Number(c.req.param('id'));
    const owned = db.prepare('SELECT id, finished_at FROM sessions WHERE id = ? AND user_id = ?').get(id, uid) as { id: number; finished_at: number } | undefined;
    if (!owned) return c.json({ error: 'séance inconnue' }, 404);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    if (!Array.isArray(b.sets) || b.sets.length === 0 || b.sets.length > 500) return c.json({ error: 'séries requises' }, 400);
    type StoredSet = { id: number; reps: number | null; seconds: number | null; weight: number | null; springs: number | null; load_kind: string | null };
    // the load kind of the exercise decides whether a set takes springs (an exercise deleted since: none)
    const current = new Map((db.prepare('SELECT ss.*, e.load_kind FROM session_sets ss LEFT JOIN exercises e ON e.id = ss.exercise_id WHERE ss.session_id = ?').all(id) as unknown as StoredSet[]).map((r) => [r.id, r]));
    const changes: { id: number; reps: number | null; seconds: number | null; weight: number | null; springs: number | null }[] = [];
    const seen = new Set<number>();
    for (const raw of b.sets) {
      const s = (raw ?? {}) as Json;
      const cur = isInt(s.id) ? current.get(s.id) : undefined;
      if (!cur || seen.has(cur.id)) return c.json({ error: 'série inconnue' }, 400);
      seen.add(cur.id);
      // a timed set stays timed, a counted set stays counted
      const timed = cur.seconds !== null;
      const value = timed ? s.seconds : s.reps;
      if (!isInt(value) || value < 0 || value > (timed ? MAX_SECONDS : 1000)) return c.json({ error: timed ? 'durée invalide' : 'répétitions invalides' }, 400);
      if (s.weight !== null && s.weight !== undefined && (!isNum(s.weight) || s.weight < 0 || s.weight > 1000)) return c.json({ error: 'charge invalide' }, 400);
      const onSprings = cur.load_kind === 'springs';
      // springs: only on a set of a springs exercise (ignored elsewhere); absent = unchanged
      if (onSprings && s.springs != null && !isSprings(s.springs)) return c.json({ error: SPRINGS_ERROR }, 400);
      const springs = onSprings && isSprings(s.springs) ? s.springs : onSprings && s.springs === null ? null : cur.springs;
      const weight = onSprings ? null : s.weight === undefined ? cur.weight : s.weight === null || s.weight === 0 ? null : Math.round(s.weight * 100) / 100;
      changes.push({ id: cur.id, reps: timed ? cur.reps : value, seconds: timed ? value : cur.seconds, weight, springs });
    }
    db.prepare('BEGIN').run();
    try {
      const up = db.prepare('UPDATE session_sets SET reps = ?, seconds = ?, weight = ?, springs = ? WHERE id = ? AND session_id = ?');
      for (const ch of changes) up.run(ch.reps, ch.seconds, ch.weight, ch.springs, ch.id, id);
      // a corrected set can make or unmake a record here and in every session finished after this one
      const later = db.prepare('SELECT id FROM sessions WHERE user_id = ? AND (finished_at > ? OR (finished_at = ? AND id >= ?))').all(uid, owned.finished_at, owned.finished_at, id) as { id: number }[];
      const rec = db.prepare('UPDATE sessions SET records = ? WHERE id = ?');
      for (const l of later) rec.run(sessionRecords(db, l.id), l.id);
      // the sets already sent to Garmin are sent again
      db.prepare('UPDATE sessions SET garmin_sets_ok = 0 WHERE id = ? AND garmin_activity_id IS NOT NULL').run(id);
      db.prepare('COMMIT').run();
    } catch (e) {
      db.prepare('ROLLBACK').run();
      throw e;
    }
    garmin(uid).start([id]);
    return c.json({ ok: true });
  });

  app.delete('/api/sessions/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(id, me(c)).changes === 0) return c.json({ error: 'séance inconnue' }, 404);
    return c.json({ ok: true, profile: profileJson(me(c)) });
  });

  // ---- activity feed: every member's finished sessions (needs sign-in: alone there is nobody to follow) ----
  app.get('/api/feed', (c) => {
    if (!social()) return c.json({ error: 'indisponible' }, 404);
    const limit = c.req.query('limit');
    try {
      return c.json(feedPage(db, me(c), { before: c.req.query('before'), limit: limit === undefined ? undefined : Number(limit) }));
    } catch (e) {
      if (e instanceof RangeError) return c.json({ error: 'curseur invalide' }, 400);
      throw e;
    }
  });

  // ---- likes: any member's session, never one's own ----
  /** session id from the path: a plain positive integer, else undefined (404) */
  const sessionParam = (c: Context): number | undefined => {
    const raw = c.req.param('id') ?? '';
    return /^[1-9]\d{0,15}$/.test(raw) ? Number(raw) : undefined;
  };
  app.put('/api/sessions/:id/like', (c) => {
    if (!social()) return c.json({ error: 'indisponible' }, 404);
    const id = sessionParam(c);
    if (id === undefined) return c.json({ error: 'séance inconnue' }, 404);
    const s = q.session.get(id) as Json | undefined;
    if (!s) return c.json({ error: 'séance inconnue' }, 404);
    if (s.user_id === me(c)) return c.json({ error: 'pas sur ta propre séance' }, 400);
    const r = likeSession(db, id, me(c), now());
    // the first like ever of this member on this session, never after an unlike
    const sender = pusher();
    if (r.first && sender) {
      const liker = me(c);
      const at = now();
      background(() => notifySessionLiked(db, sender, id, liker, at));
    }
    return c.json({ ...r, liked: true });
  });
  app.delete('/api/sessions/:id/like', (c) => {
    if (!social()) return c.json({ error: 'indisponible' }, 404);
    const id = sessionParam(c);
    if (id === undefined) return c.json({ error: 'séance inconnue' }, 404);
    if (!q.session.get(id)) return c.json({ error: 'séance inconnue' }, 404);
    return c.json({ ...unlikeSession(db, id, me(c)), liked: false });
  });
  app.get('/api/sessions/:id/likes', (c) => {
    if (!social()) return c.json({ error: 'indisponible' }, 404);
    const id = sessionParam(c);
    if (id === undefined) return c.json({ error: 'séance inconnue' }, 404);
    if (!q.session.get(id)) return c.json({ error: 'séance inconnue' }, 404);
    return c.json(likers(db, id));
  });

  // ---- AI coach: the member's own key, then the generations that use it ----
  aiSettingsRoutes(app, { db, box: ai?.box ?? null, me, now });
  // one `ask` per app instance (its own hourly windows); without a box every /api/ai/* answers 404 before reaching these routes
  const ask = ai ? createAsk({ ai, db, now }) : null;
  if (ask) {
    aiProgrammeRoutes(app, { db, ask, me, now });
    aiAnalysisRoutes(app, { db, ask, me, now });
    aiReviewRoutes(app, { db, me });
    // the weekly review that comes by itself: same `ask` (the member's key, the hourly limit)
    reviewer = createReviewer({ db, ask, now, push: pusher });
  }

  // ---- Google Health: the member's body weight, imported by itself ----
  const health = googleHealth ? createGoogleHealth({ db, config: googleHealth, now }) : null;
  googleHealthRoutes(app, { service: health, me });

  // ---- Renpho: the member's body composition, imported by itself ----
  const scale = renpho ? createRenpho({ db, config: renpho, now }) : null;
  renphoRoutes(app, { service: scale, me });

  // ---- the background beat: each job looks at what is due and never rejects; they do not wait for each other ----
  const beats = [reviewer?.tick, health?.tick, scale?.tick].filter((b) => b !== undefined);
  if (beats.length) onTick?.(async (nowMs) => { await Promise.all(beats.map((beat) => beat(nowMs))); });

  // ---- Web Push: the caller's own devices only; endpoints and keys are never returned ----
  // 5 test notifications a minute per member
  const pushTestAllowed = rateLimit(now, 5, 60_000);
  const noPush = (c: Context) => c.json({ error: 'indisponible' }, 404);
  app.post('/api/push/subscriptions', async (c) => {
    if (!pusher()) return noPush(c);
    const t = parseSubscription(await c.req.json().catch(() => null), pusher()!.extraHosts);
    if (!t) return c.json({ error: 'abonnement invalide' }, 400);
    saveSubscription(db, me(c), t, now());
    return c.body(null, 204);
  });
  app.delete('/api/push/subscriptions', async (c) => {
    if (!pusher()) return noPush(c);
    const b = (await c.req.json().catch(() => null)) as Json | null;
    const endpoint = typeof b?.endpoint === 'string' ? b.endpoint : '';
    if (!endpoint) return c.json({ error: 'abonnement invalide' }, 400);
    deleteSubscription(db, me(c), endpoint);
    return c.body(null, 204);
  });
  app.post('/api/push/test', async (c) => {
    const sender = pusher();
    if (!sender) return noPush(c);
    if (!pushTestAllowed(me(c))) return c.json({ error: 'Trop d’essais : réessaie dans une minute.' }, 429);
    return c.json({ sent: await notifyTest(db, sender, me(c), now()) });
  });

  // ---- weekly review (Monday to Sunday) compared with the week before ----
  app.get('/api/stats/weekly', (c) => {
    const date = c.req.query('date') ?? localDate(now());
    if (!isValidDate(date)) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    return c.json(weeklySummary(db, me(c), date));
  });

  // ---- stats over a period, compared with the period before; without `from`, everything since the first session ----
  /** `date`, `to`, `from` of a stats request, or the 400 answer when they are wrong */
  const statsQuery = (c: Context) => {
    const date = c.req.query('date') ?? localDate(now());
    const to = c.req.query('to') ?? date;
    const from = c.req.query('from');
    if (!isValidDate(date) || !isValidDate(to) || (from !== undefined && !isValidDate(from))) return { error: c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400) };
    if (from !== undefined && from > to) return { error: c.json({ error: 'la période commence après sa fin' }, 400) };
    return { opts: { from, to, date } };
  };
  app.get('/api/stats', (c) => {
    const r = statsQuery(c);
    // one's own stats also carry the real load of the bodyweight exercises (body weight + added load)
    return r.error ?? c.json(statsSummary(db, me(c), { ...r.opts, own: true }));
  });

  // ---- the member and the others ----
  app.put('/api/me', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    renameUser(db, me(c), typeof b.name === 'string' ? b.name : '');
    return c.json(meJson(me(c)));
  });

  app.get('/api/members', (c) => {
    const date = c.req.query('date') ?? localDate(now());
    if (!isValidDate(date)) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    // without sign-in there is nobody to share with: the local member only
    return c.json(memberCards(db, date, auth.mode === 'none' ? LOCAL_USER_ID : undefined));
  });

  /** id of another member from the path, or undefined when nobody has it */
  const memberParam = (c: Context): number | undefined => {
    const id = Number(c.req.param('id'));
    return isInt(id) && getUser(db, id) ? id : undefined;
  };

  // member page: card, profile and the 20 newest sessions (same shape as the feed's items, liked is the viewer's)
  app.get('/api/members/:id', (c) => {
    if (!social()) return c.json({ error: 'indisponible' }, 404);
    const id = memberParam(c);
    if (id === undefined) return c.json({ error: 'membre inconnu' }, 404);
    const date = c.req.query('date') ?? localDate(now());
    if (!isValidDate(date)) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    const member = memberCards(db, date, id)[0];
    return c.json({ member, profile: profileJson(id), recentSessions: feedPage(db, me(c), { memberId: id, limit: 20 }).items });
  });

  app.get('/api/members/:id/stats', (c) => {
    if (!social()) return c.json({ error: 'indisponible' }, 404);
    const id = memberParam(c);
    if (id === undefined) return c.json({ error: 'membre inconnu' }, 404);
    const r = statsQuery(c);
    return r.error ?? c.json(statsSummary(db, id, r.opts));
  });

  // read-only: workouts, schedule and the exercises they can use
  app.get('/api/members/:id/program', (c) => {
    const id = memberParam(c);
    if (id === undefined) return c.json({ error: 'membre inconnu' }, 404);
    return c.json(programJson(id));
  });

  // Copies another member's workouts and schedule into the caller's: workouts after the existing ones,
  // only the empty days of the schedule, custom exercises as the caller's own (one of the same name is reused), no weights;
  // each exercise keeps its rest time, its note, what it is loaded on and its springs.
  app.post('/api/members/:id/program/copy', (c) => {
    const uid = me(c);
    const from = memberParam(c);
    if (from === undefined) return c.json({ error: 'membre inconnu' }, 404);
    if (from === uid) return c.json({ error: 'c’est déjà ton programme' }, 400);
    const exerciseIds = new Map<number, number>();
    const ownExercise = (exerciseId: number): number => {
      const known = exerciseIds.get(exerciseId);
      if (known !== undefined) return known;
      const ex = db.prepare('SELECT * FROM exercises WHERE id = ?').get(exerciseId) as unknown as ExerciseRow;
      let id = ex.id;
      if (ex.user_id !== null && ex.user_id !== uid) {
        const same = db.prepare('SELECT id FROM exercises WHERE user_id = ? AND name = ? ORDER BY id LIMIT 1').get(uid, ex.name) as { id: number } | undefined;
        id = same?.id ?? copyExercise(ex, uid);
      }
      exerciseIds.set(exerciseId, id);
      return id;
    };
    const workoutIds = new Map<number, number>();
    inTransaction(db, () => {
      const source = q.workouts.all(from) as unknown as WorkoutRow[];
      const ids = appendWorkouts(db, uid, now(), source.map((w) => ({
        name: w.name, subtitle: w.subtitle, warmup: w.warmup,
        items: (q.items.all(w.id) as unknown as WorkoutItemRow[]).map((it) => ({
          exerciseId: ownExercise(it.exercise_id), sets: it.sets, targetMin: it.target_min, targetMax: it.target_max,
          restSeconds: it.rest_seconds, note: it.note, implement: isImplement(it.implement) ? it.implement : null, superset: it.superset === 1,
          springs: it.springs,
        })),
      })));
      source.forEach((w, i) => workoutIds.set(w.id, ids[i]));
      fillEmptyDays(db, uid, scheduleJson(from).map((d) => (d === null ? null : workoutIds.get(d) ?? null)));
    });
    return c.json(programJson(uid));
  });

  /** A custom exercise of someone else becomes the member's own; an uploaded photo is duplicated, so each one can change theirs. */
  function copyExercise(ex: ExerciseRow, userId: number): number {
    const id = Number(
      db
        .prepare('INSERT INTO exercises (name, muscles, mode, weighted, unilateral, notes, media, anim, builtin, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?)')
        .run(ex.name, ex.muscles, ex.mode, ex.weighted, ex.unilateral, ex.notes, ex.anim, now(), userId).lastInsertRowid,
    );
    let media = ex.media;
    const src = localMediaPath(ex.media);
    if (src) {
      const name = `${id}-${randomBytes(6).toString('hex')}${extname(src)}`;
      try {
        copyFileSync(src, join(mediaDir, name));
        media = `/media/${name}`;
      } catch {
        media = null; // the file is gone: no photo rather than a broken one
      }
    }
    db.prepare('UPDATE exercises SET media = ? WHERE id = ?').run(media, id);
    return id;
  }

  // ---- read-only MCP server (Bearer token MCP_TOKEN, outside the same-origin guard) ----
  app.all('/mcp', (c) => handleMcpRequest(c.req.raw, db, now));

  // ---- personal MCP tokens (the secret is shown once, on creation) ----
  app.get('/api/mcp-tokens', (c) => c.json(listMcpTokens(db, me(c))));

  app.post('/api/mcp-tokens', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const uid = me(c);
    if (listMcpTokens(db, uid).length >= 10) return c.json({ error: '10 jetons MCP au maximum' }, 400);
    const { id, token } = createMcpToken(db, uid, str(b.label, 40) || 'MCP', now());
    return c.json({ id, token }, 201);
  });

  app.delete('/api/mcp-tokens/:id', (c) => {
    if (!deleteMcpToken(db, me(c), Number(c.req.param('id')))) return c.json({ error: 'jeton inconnu' }, 404);
    return c.json({ ok: true });
  });

  // ---- Garmin Connect ----
  const garminFailure = (e: unknown) => (e instanceof GarminError ? e.message : 'Garmin injoignable');
  app.get('/api/garmin', (c) => c.json(garmin(me(c)).status()));

  app.post('/api/garmin/login', async (c) => {
    if (!garmin(me(c)).status().available) return c.json({ error: 'Garmin n’est pas installé sur ce serveur' }, 409);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const email = str(b.email);
    const password = typeof b.password === 'string' ? b.password : '';
    if (!email || !password) return c.json({ error: 'e-mail et mot de passe requis' }, 400);
    try {
      return c.json(await garmin(me(c)).login(email, password));
    } catch (e) {
      return c.json({ error: garminFailure(e) }, 502);
    }
  });

  app.post('/api/garmin/mfa', async (c) => {
    if (!garmin(me(c)).status().needsMfa) return c.json({ error: 'aucune connexion en attente de code' }, 409);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const code = str(b.code, 20);
    if (!code) return c.json({ error: 'code requis' }, 400);
    try {
      return c.json(await garmin(me(c)).mfa(code));
    } catch (e) {
      return c.json({ error: garminFailure(e) }, 502);
    }
  });

  app.post('/api/garmin/sync', (c) => {
    if (!garmin(me(c)).start()) return c.json({ error: 'connecte d’abord ton compte Garmin' }, 409);
    return c.json(garmin(me(c)).status(), 202);
  });

  app.delete('/api/garmin', async (c) => c.json(await garmin(me(c)).logout()));

  app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'introuvable' }, 404) : c.text('introuvable', 404)));

  // ---- client (Vite build) ----
  if (staticDir) {
    app.use('/assets/*', serveStatic({ root: staticDir }));
    app.use('/*', serveStatic({ root: staticDir }));
    app.get('/*', serveStatic({ root: staticDir, path: 'index.html' }));
  }

  return app;
}
