import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import type { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { extname, join } from 'node:path';
import { getUserSetting, setUserSetting, type ExerciseRow, type WorkoutItemRow, type WorkoutRow } from './db.ts';
import { levelFor, sessionXp } from './xp.ts';
import { createGarminSync, GarminError, type GarminSync } from './garminSync.ts';
import { isValidDate, weeklySummary } from './weekly.ts';
import { statsSummary } from './stats.ts';
import { LOCAL_USER_ID } from './users.ts';
import { handleMcpRequest } from './mcp.ts';

export interface AppOptions {
  db: DatabaseSync;
  /** folder of uploaded photos/gifs (under DATA_DIR) */
  mediaDir: string;
  staticDir?: string;
  now?: () => number;
  /** upload to Garmin Connect; absent = feature unavailable */
  garmin?: GarminSync;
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

export function createApp({ db, mediaDir, staticDir, now = () => Date.now(), garmin: garminOpt }: AppOptions): Hono {
  const app = new Hono();
  const garmin = garminOpt ?? createGarminSync({ db, bridge: { available: false, open: () => Promise.reject(new Error('Garmin indisponible')) } });
  mkdirSync(mediaDir, { recursive: true });

  // ---- prepared statements ----
  const q = {
    exercises: db.prepare('SELECT * FROM exercises ORDER BY builtin DESC, id'),
    exercise: db.prepare('SELECT * FROM exercises WHERE id = ?'),
    workouts: db.prepare('SELECT * FROM workouts ORDER BY position, id'),
    workout: db.prepare('SELECT * FROM workouts WHERE id = ?'),
    items: db.prepare('SELECT * FROM workout_items WHERE workout_id = ? ORDER BY position, id'),
    schedule: db.prepare('SELECT weekday, workout_id FROM schedule ORDER BY weekday'),
    profile: db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp, COUNT(*) AS n FROM sessions'),
    sessionByDate: db.prepare('SELECT id FROM sessions WHERE local_date = ? AND workout_id = ? ORDER BY finished_at DESC LIMIT 1'),
    recent: db.prepare(`
      SELECT s.id, s.workout_id, s.workout_name, s.local_date, s.started_at, s.finished_at, s.xp,
             (SELECT COUNT(*) FROM session_sets ss WHERE ss.session_id = s.id) AS sets_done
      FROM sessions s ORDER BY s.finished_at DESC LIMIT ?`),
    lastPerf: db.prepare(`
      SELECT ss.exercise_id, ss.session_id, s.local_date, ss.set_index, ss.reps, ss.seconds, ss.weight
      FROM session_sets ss JOIN sessions s ON s.id = ss.session_id
      WHERE ss.exercise_id IS NOT NULL
        AND ss.session_id = (SELECT ss2.session_id FROM session_sets ss2 JOIN sessions s2 ON s2.id = ss2.session_id
                             WHERE ss2.exercise_id = ss.exercise_id ORDER BY s2.finished_at DESC LIMIT 1)
      ORDER BY ss.exercise_id, ss.set_index`),
    session: db.prepare('SELECT * FROM sessions WHERE id = ?'),
    sessionSets: db.prepare('SELECT * FROM session_sets WHERE session_id = ? ORDER BY id'),
  };

  const workoutJson = (w: WorkoutRow) => ({
    id: w.id,
    name: w.name,
    subtitle: w.subtitle,
    warmup: w.warmup,
    items: (q.items.all(w.id) as unknown as WorkoutItemRow[]).map(itemJson),
  });
  const profileJson = () => {
    const p = q.profile.get() as { xp: number; n: number };
    return { totalXp: p.xp, ...levelFor(p.xp), sessions: p.n };
  };
  const scheduleJson = () => {
    const days: (number | null)[] = Array(7).fill(null);
    for (const r of q.schedule.all() as { weekday: number; workout_id: number | null }[]) days[r.weekday] = r.workout_id;
    return days;
  };
  const restSeconds = () => Number(getUserSetting(db, LOCAL_USER_ID, 'restSeconds') ?? 90);

  const localMediaPath = (media: string | null) => (media && media.startsWith('/media/') ? join(mediaDir, media.slice('/media/'.length)) : null);
  const removeLocalMedia = (media: string | null) => {
    const p = localMediaPath(media);
    if (p) try { unlinkSync(p); } catch { /* already gone */ }
  };

  app.get('/api/health', (c) => c.json({ ok: true }));

  // No authentication (meant for a private network): at least refuse the writes
  // triggered from another origin (CSRF).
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

  // ---- full state for the client ----
  app.get('/api/bootstrap', (c) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(c.req.query('date') ?? '') ? (c.req.query('date') as string) : localDate(now());
    const weekday = weekdayOf(date);
    const schedule = scheduleJson();
    const workoutId = schedule[weekday];
    const todaySession = workoutId === null ? undefined : (q.sessionByDate.get(date, workoutId) as { id: number } | undefined);

    const lastPerformance: Record<string, { date: string; sets: { reps: number | null; seconds: number | null; weight: number | null }[] }> = {};
    for (const r of q.lastPerf.all() as { exercise_id: number; local_date: string; reps: number | null; seconds: number | null; weight: number | null }[]) {
      const k = String(r.exercise_id);
      lastPerformance[k] ??= { date: r.local_date, sets: [] };
      lastPerformance[k].sets.push({ reps: r.reps, seconds: r.seconds, weight: r.weight });
    }

    return c.json({
      settings: { restSeconds: restSeconds() },
      exercises: (q.exercises.all() as unknown as ExerciseRow[]).map(exerciseJson),
      workouts: (q.workouts.all() as unknown as WorkoutRow[]).map(workoutJson),
      schedule,
      today: { date, weekday, workoutId, sessionId: todaySession?.id ?? null },
      profile: profileJson(),
      recentSessions: (q.recent.all(60) as Json[]).map(sessionSummary),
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
      .prepare('INSERT INTO exercises (name, muscles, mode, weighted, unilateral, notes, media, anim, builtin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)')
      .run(name, str(b.muscles) ?? '', mode, b.weighted ? 1 : 0, b.unilateral ? 1 : 0, str(b.notes, 2000) ?? '', mediaUrlOf(b.mediaUrl), anim, now());
    return c.json(exerciseJson(q.exercise.get(r.lastInsertRowid) as unknown as ExerciseRow), 201);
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

  app.put('/api/exercises/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const cur = q.exercise.get(id) as unknown as ExerciseRow | undefined;
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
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
    return c.json(exerciseJson(q.exercise.get(id) as unknown as ExerciseRow));
  });

  app.delete('/api/exercises/:id', (c) => {
    const id = Number(c.req.param('id'));
    const cur = q.exercise.get(id) as unknown as ExerciseRow | undefined;
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
    removeLocalMedia(cur.media);
    db.prepare('DELETE FROM exercises WHERE id = ?').run(id);
    return c.json({ ok: true });
  });

  app.post('/api/exercises/:id/media', async (c) => {
    const id = Number(c.req.param('id'));
    const cur = q.exercise.get(id) as unknown as ExerciseRow | undefined;
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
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
    return c.json(exerciseJson(q.exercise.get(id) as unknown as ExerciseRow));
  });

  app.delete('/api/exercises/:id/media', (c) => {
    const id = Number(c.req.param('id'));
    const cur = q.exercise.get(id) as unknown as ExerciseRow | undefined;
    if (!cur) return c.json({ error: 'exercice inconnu' }, 404);
    removeLocalMedia(cur.media);
    db.prepare('UPDATE exercises SET media = NULL WHERE id = ?').run(id);
    return c.json(exerciseJson(q.exercise.get(id) as unknown as ExerciseRow));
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
  type ItemInput = { exerciseId: number; sets: number; targetMin: number | null; targetMax: number | null; weight: number | null };
  function parseItems(v: unknown): ItemInput[] | string {
    if (!Array.isArray(v)) return 'liste d’exercices attendue';
    const out: ItemInput[] = [];
    for (const raw of v) {
      const it = (raw ?? {}) as Json;
      if (!isInt(it.exerciseId) || !q.exercise.get(it.exerciseId)) return 'exercice inconnu';
      if (!isInt(it.sets) || it.sets < 1 || it.sets > 20) return 'nombre de séries entre 1 et 20';
      const tMin = it.targetMin == null ? null : isInt(it.targetMin) && it.targetMin > 0 ? it.targetMin : NaN;
      const tMax = it.targetMax == null ? null : isInt(it.targetMax) && it.targetMax > 0 ? it.targetMax : NaN;
      if (Number.isNaN(tMin) || Number.isNaN(tMax)) return 'objectif invalide';
      if (tMin !== null && tMax !== null && tMin > tMax) return 'objectif min > max';
      const weight = it.weight == null ? null : isNum(it.weight) && it.weight >= 0 ? it.weight : NaN;
      if (Number.isNaN(weight)) return 'charge invalide';
      out.push({ exerciseId: it.exerciseId, sets: it.sets, targetMin: tMin, targetMax: tMax, weight });
    }
    return out;
  }
  function replaceItems(workoutId: number, items: ItemInput[]) {
    db.prepare('DELETE FROM workout_items WHERE workout_id = ?').run(workoutId);
    const ins = db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (?, ?, ?, ?, ?, ?, ?)');
    items.forEach((it, i) => ins.run(workoutId, it.exerciseId, i, it.sets, it.targetMin, it.targetMax, it.weight));
  }

  app.post('/api/workouts', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const name = str(b.name);
    if (!name) return c.json({ error: 'nom requis' }, 400);
    const items = b.items === undefined ? [] : parseItems(b.items);
    if (typeof items === 'string') return c.json({ error: items }, 400);
    const pos = (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM workouts').get() as { p: number }).p;
    const r = db.prepare('INSERT INTO workouts (name, subtitle, warmup, position, created_at) VALUES (?, ?, ?, ?, ?)').run(name, str(b.subtitle) ?? '', str(b.warmup, 1000) ?? '', pos, now());
    const id = Number(r.lastInsertRowid);
    replaceItems(id, items);
    return c.json(workoutJson(q.workout.get(id) as unknown as WorkoutRow), 201);
  });

  app.put('/api/workouts/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const cur = q.workout.get(id) as unknown as WorkoutRow | undefined;
    if (!cur) return c.json({ error: 'séance inconnue' }, 404);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const name = b.name === undefined ? cur.name : str(b.name);
    if (!name) return c.json({ error: 'nom requis' }, 400);
    const items = b.items === undefined ? undefined : parseItems(b.items);
    if (typeof items === 'string') return c.json({ error: items }, 400);
    db
      .prepare('UPDATE workouts SET name = ?, subtitle = ?, warmup = ? WHERE id = ?')
      .run(name, b.subtitle === undefined ? cur.subtitle : str(b.subtitle) ?? '', b.warmup === undefined ? cur.warmup : str(b.warmup, 1000) ?? '', id);
    if (items) replaceItems(id, items);
    return c.json(workoutJson(q.workout.get(id) as unknown as WorkoutRow));
  });

  app.delete('/api/workouts/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (!q.workout.get(id)) return c.json({ error: 'séance inconnue' }, 404);
    db.prepare('DELETE FROM workouts WHERE id = ?').run(id);
    return c.json({ ok: true, schedule: scheduleJson() });
  });

  // ---- schedule & settings ----
  app.put('/api/schedule', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const days = b.days;
    if (!Array.isArray(days) || days.length !== 7) return c.json({ error: '7 jours attendus' }, 400);
    for (const d of days) if (d !== null && (!isInt(d) || !q.workout.get(d))) return c.json({ error: 'séance inconnue' }, 400);
    const up = db.prepare('INSERT INTO schedule (user_id, weekday, workout_id) VALUES (?, ?, ?) ON CONFLICT(user_id, weekday) DO UPDATE SET workout_id = excluded.workout_id');
    (days as (number | null)[]).forEach((d, i) => up.run(LOCAL_USER_ID, i, d));
    return c.json({ schedule: scheduleJson() });
  });

  app.put('/api/settings', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    if (!isInt(b.restSeconds) || b.restSeconds < 10 || b.restSeconds > 600) return c.json({ error: 'repos entre 10 et 600 s' }, 400);
    setUserSetting(db, LOCAL_USER_ID, 'restSeconds', String(b.restSeconds));
    return c.json({ restSeconds: restSeconds() });
  });

  // ---- completed sessions (history) ----
  app.post('/api/sessions', async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as Json;
    if (!isInt(b.workoutId)) return c.json({ error: 'séance requise' }, 400);
    const w = q.workout.get(b.workoutId) as unknown as WorkoutRow | undefined;
    if (!w) return c.json({ error: 'séance inconnue' }, 404);
    const date = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : localDate(now());
    const startedAt = isNum(b.startedAt) ? b.startedAt : now();
    const finishedAt = isNum(b.finishedAt) ? Math.max(b.finishedAt, startedAt) : now();
    if (!Array.isArray(b.sets) || b.sets.length === 0) return c.json({ error: 'aucune série faite' }, 400);
    const sets: { exerciseId: number; name: string; setIndex: number; reps: number | null; seconds: number | null; weight: number | null; doneAt: number | null }[] = [];
    for (const raw of b.sets) {
      const s = (raw ?? {}) as Json;
      const ex = isInt(s.exerciseId) ? (q.exercise.get(s.exerciseId) as unknown as ExerciseRow | undefined) : undefined;
      if (!ex) return c.json({ error: 'exercice inconnu dans les séries' }, 400);
      sets.push({
        exerciseId: ex.id,
        name: ex.name,
        setIndex: isInt(s.setIndex) ? s.setIndex : sets.length,
        reps: isInt(s.reps) && s.reps >= 0 ? s.reps : null,
        seconds: isInt(s.seconds) && s.seconds >= 0 ? s.seconds : null,
        weight: isNum(s.weight) && s.weight >= 0 ? s.weight : null,
        doneAt: isNum(s.doneAt) && s.doneAt > 0 ? Math.round(s.doneAt) : null,
      });
    }
    // a double tap or a retry after a lost answer sends the same session again: it is saved once
    if (isNum(b.startedAt)) {
      const same = db.prepare('SELECT id, xp FROM sessions WHERE workout_id = ? AND started_at = ?').get(w.id, startedAt) as { id: number; xp: number } | undefined;
      if (same) return c.json({ id: same.id, xp: same.xp, profile: profileJson() }, 200);
    }
    const xp = sessionXp({ setsDone: sets.length });
    db.prepare('BEGIN').run();
    let id: number;
    try {
      id = Number(
        db.prepare('INSERT INTO sessions (workout_id, workout_name, local_date, started_at, finished_at, xp) VALUES (?, ?, ?, ?, ?, ?)')
          .run(w.id, w.name, date, startedAt, finishedAt, xp).lastInsertRowid,
      );
      const ins = db.prepare('INSERT INTO session_sets (session_id, exercise_id, exercise_name, set_index, reps, seconds, weight, done_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const s of sets) ins.run(id, s.exerciseId, s.name, s.setIndex, s.reps, s.seconds, s.weight, s.doneAt);
      db.prepare('COMMIT').run();
    } catch (e) {
      db.prepare('ROLLBACK').run();
      throw e;
    }
    // the session goes to Garmin in the background; a failure never affects what was saved
    garmin.start([id]);
    return c.json({ id, xp, profile: profileJson() }, 201);
  });

  app.get('/api/sessions/:id', (c) => {
    const id = Number(c.req.param('id'));
    const s = q.session.get(id) as Json | undefined;
    if (!s) return c.json({ error: 'séance inconnue' }, 404);
    const sets = (q.sessionSets.all(id) as Json[]).map((r) => ({
      exerciseId: r.exercise_id,
      exerciseName: r.exercise_name,
      setIndex: r.set_index,
      reps: r.reps,
      seconds: r.seconds,
      weight: r.weight,
      doneAt: r.done_at,
    }));
    return c.json({ ...sessionSummary({ ...s, sets_done: sets.length }), sets });
  });

  app.delete('/api/sessions/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (db.prepare('DELETE FROM sessions WHERE id = ?').run(id).changes === 0) return c.json({ error: 'séance inconnue' }, 404);
    return c.json({ ok: true, profile: profileJson() });
  });

  // ---- weekly review (Monday to Sunday) compared with the week before ----
  app.get('/api/stats/weekly', (c) => {
    const date = c.req.query('date') ?? localDate(now());
    if (!isValidDate(date)) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    return c.json(weeklySummary(db, LOCAL_USER_ID, date));
  });

  // ---- stats over a period, compared with the period before; without `from`, everything since the first session ----
  app.get('/api/stats', (c) => {
    const date = c.req.query('date') ?? localDate(now());
    const to = c.req.query('to') ?? date;
    const from = c.req.query('from');
    if (!isValidDate(date) || !isValidDate(to) || (from !== undefined && !isValidDate(from))) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    if (from !== undefined && from > to) return c.json({ error: 'la période commence après sa fin' }, 400);
    return c.json(statsSummary(db, LOCAL_USER_ID, { from, to, date }));
  });

  // ---- read-only MCP server (Bearer token MCP_TOKEN, outside the same-origin guard) ----
  app.all('/mcp', (c) => handleMcpRequest(c.req.raw, db, now));

  // ---- Garmin Connect ----
  const garminFailure = (e: unknown) => (e instanceof GarminError ? e.message : 'Garmin injoignable');
  app.get('/api/garmin', (c) => c.json(garmin.status()));

  app.post('/api/garmin/login', async (c) => {
    if (!garmin.status().available) return c.json({ error: 'Garmin n’est pas installé sur ce serveur' }, 409);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const email = str(b.email);
    const password = typeof b.password === 'string' ? b.password : '';
    if (!email || !password) return c.json({ error: 'e-mail et mot de passe requis' }, 400);
    try {
      return c.json(await garmin.login(email, password));
    } catch (e) {
      return c.json({ error: garminFailure(e) }, 502);
    }
  });

  app.post('/api/garmin/mfa', async (c) => {
    if (!garmin.status().needsMfa) return c.json({ error: 'aucune connexion en attente de code' }, 409);
    const b = (await c.req.json().catch(() => ({}))) as Json;
    const code = str(b.code, 20);
    if (!code) return c.json({ error: 'code requis' }, 400);
    try {
      return c.json(await garmin.mfa(code));
    } catch (e) {
      return c.json({ error: garminFailure(e) }, 502);
    }
  });

  app.post('/api/garmin/sync', (c) => {
    if (!garmin.start()) return c.json({ error: 'connecte d’abord ton compte Garmin' }, 409);
    return c.json(garmin.status(), 202);
  });

  app.delete('/api/garmin', async (c) => c.json(await garmin.logout()));

  app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'introuvable' }, 404) : c.text('introuvable', 404)));

  // ---- client (Vite build) ----
  if (staticDir) {
    app.use('/assets/*', serveStatic({ root: staticDir }));
    app.use('/*', serveStatic({ root: staticDir }));
    app.get('/*', serveStatic({ root: staticDir, path: 'index.html' }));
  }

  return app;
}
