import { timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { addDays, isValidDate, weeklySummary } from './weekly.ts';
import { LOCAL_USER_ID } from './users.ts';
import { userForMcpToken } from './mcpTokens.ts';
import { autoImplementOf, isImplement } from './gear.ts';
import { latestBodyWeights } from './bodyWeight.ts';
import { bodySummary, type Metric } from './body.ts';
import { lastMeasureDate } from './bodyMeasures.ts';

/**
 * Trainerr's MCP server, read-only: an assistant reads the weekly review,
 * the completed sessions, the program and the member's own body weight and body composition trends from it. No tool writes to the database.
 *
 * No session: each HTTP request gets a fresh server and transport
 * (the "stateless" mode of the Streamable HTTP transport).
 */

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

type Result = { content: { type: 'text'; text: string }[]; isError?: boolean };

class ToolError extends Error {}

/** Runs a read and turns its result (or its error) into a tool reply. */
function run(fn: () => unknown): Result {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(fn()) }] };
  } catch (e) {
    if (e instanceof ToolError) return { content: [{ type: 'text', text: e.message }], isError: true };
    throw e;
  }
}

/** Today's date in Paris (the server runs in UTC). */
export function parisDate(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

type Row = Record<string, unknown>;

// a set on a reformer reads its springs, never kilograms; discipline: of its exercise (one deleted since reads as strength)
const setJson = (r: Row) => ({ exerciseId: r.exercise_id, exerciseName: r.exercise_name, setIndex: r.set_index, reps: r.reps, seconds: r.seconds, weightKg: r.weight, springs: r.springs, discipline: r.discipline });
/** What an exercise is loaded with: kg, springs (a reformer) or none; a member's own exercise has no load_kind stored. */
const loadOf = (r: Row) => (r.load_kind as string | null) ?? (r.weighted === 1 ? 'kg' : 'none');
const sessionJson = (r: Row) => ({
  id: r.id,
  workoutName: r.workout_name,
  date: r.local_date,
  durationSeconds: Math.max(0, Math.round(((r.finished_at as number) - (r.started_at as number)) / 1000)),
  xp: r.xp,
});

function recentSessions(db: DatabaseSync, userId: number, limit: number) {
  const sets = db.prepare(
    `SELECT ss.exercise_id, ss.exercise_name, ss.set_index, ss.reps, ss.seconds, ss.weight, ss.springs, COALESCE(e.discipline, 'strength') AS discipline
     FROM session_sets ss LEFT JOIN exercises e ON e.id = ss.exercise_id WHERE ss.session_id = ? ORDER BY ss.id`,
  );
  return (db.prepare('SELECT id, workout_name, local_date, started_at, finished_at, xp FROM sessions WHERE user_id = ? ORDER BY finished_at DESC LIMIT ?').all(userId, limit) as Row[]).map((s) => ({
    ...sessionJson(s),
    sets: (sets.all(s.id as number) as Row[]).map(setJson),
  }));
}

function program(db: DatabaseSync, userId: number) {
  // only the exercises the member uses (workouts, history) and their own: the catalogue is searched by name in get_exercise_history
  const exercises = (
    db
      .prepare(
        `SELECT id, name, muscles, mode, weighted, unilateral, discipline, load_kind FROM exercises
         WHERE user_id = ?1
            OR (user_id IS NULL AND (id IN (SELECT i.exercise_id FROM workout_items i JOIN workouts w ON w.id = i.workout_id WHERE w.user_id = ?1)
                                  OR id IN (SELECT ss.exercise_id FROM session_sets ss JOIN sessions s ON s.id = ss.session_id WHERE s.user_id = ?1)))
         ORDER BY id`,
      )
      .all(userId) as Row[]
  ).map((e) => ({
    id: e.id,
    name: e.name,
    muscles: e.muscles,
    mode: e.mode,
    weighted: e.weighted === 1,
    unilateral: e.unilateral === 1,
    // strength, pilates (a reformer) or cardio; load: kg, springs or none
    discipline: e.discipline,
    load: loadOf(e),
  }));
  const rest = db.prepare("SELECT value FROM user_settings WHERE user_id = ? AND key = 'restSeconds'").get(userId) as { value: string } | undefined;
  const generalRest = Number(rest?.value ?? 90);
  const items = db.prepare(
    `SELECT i.exercise_id, e.name, e.mode, e.equipment, i.sets, i.target_min, i.target_max, i.weight, i.springs, i.rest_seconds, i.note, i.implement, i.superset
     FROM workout_items i JOIN exercises e ON e.id = i.exercise_id WHERE i.workout_id = ? ORDER BY i.position, i.id`,
  );
  const workouts = (db.prepare('SELECT id, name, subtitle, warmup FROM workouts WHERE user_id = ? ORDER BY position, id').all(userId) as Row[]).map((w) => ({
    id: w.id,
    name: w.name,
    subtitle: w.subtitle,
    warmup: w.warmup,
    items: (items.all(w.id as number) as Row[]).map((i) => ({
      exerciseId: i.exercise_id,
      exerciseName: i.name,
      mode: i.mode,
      sets: i.sets,
      // null/null = "to the max"; in seconds for timed exercises
      targetMin: i.target_min,
      targetMax: i.target_max,
      weightKg: i.weight,
      // on a reformer: the springs planned (0 to 5, fewer is often harder), never kilograms; null on any other exercise
      springs: i.springs,
      // the rest after each set of this exercise; restIsGeneral: nothing set on the exercise, the general rest applies
      restSeconds: (i.rest_seconds as number | null) ?? generalRest,
      restIsGeneral: i.rest_seconds === null,
      note: i.note,
      // what it is loaded on: barbell, ez-bar, dumbbells (a pair, weightKg is one dumbbell's), dumbbell (a single one) or none
      implement: isImplement(i.implement) ? i.implement : autoImplementOf(i.equipment as string | null),
      // superset: done back to back with the next exercise of the list, the rest only comes after the pair
      supersetWithNext: i.superset === 1,
    })),
  }));
  const byDay = new Map((db.prepare('SELECT weekday, workout_id FROM schedule WHERE user_id = ?').all(userId) as { weekday: number; workout_id: number | null }[]).map((r) => [r.weekday, r.workout_id]));
  const schedule = WEEKDAYS.map((day, i) => {
    const id = byDay.get(i) ?? null;
    return { day, workoutId: id, workoutName: workouts.find((w) => w.id === id)?.name ?? null };
  });
  return { restSeconds: generalRest, schedule, workouts, exercises };
}

/** At most 10 exercises, so a short word never dumps the whole catalogue. */
function listed(list: { id: number; name: string }[]): string {
  const shown = list.slice(0, 10).map((e) => `${e.name} (id ${e.id})`).join(', ');
  return list.length > 10 ? `${shown} et ${list.length - 10} autres` : shown;
}

/** The ids of the exercises the member has in a workout or in a session. */
function usedExercises(db: DatabaseSync, userId: number): Set<number> {
  const rows = db
    .prepare(
      `SELECT i.exercise_id AS id FROM workout_items i JOIN workouts w ON w.id = i.workout_id WHERE w.user_id = ?1
       UNION SELECT ss.exercise_id FROM session_sets ss JOIN sessions s ON s.id = ss.session_id WHERE s.user_id = ?1`,
    )
    .all(userId) as { id: number }[];
  return new Set(rows.map((r) => r.id));
}

function exerciseHistory(db: DatabaseSync, userId: number, input: { exerciseId?: number; exerciseName?: string; limit: number }) {
  const all = db.prepare('SELECT id, name, mode, weighted, discipline, load_kind FROM exercises WHERE user_id IS NULL OR user_id = ? ORDER BY id').all(userId) as { id: number; name: string; mode: string; weighted: number; discipline: string; load_kind: string | null }[];
  let ex: (typeof all)[number] | undefined;
  if (input.exerciseId !== undefined) {
    ex = all.find((e) => e.id === input.exerciseId);
  } else if (input.exerciseName?.trim()) {
    const want = input.exerciseName.trim().toLowerCase();
    const exact = all.filter((e) => e.name.toLowerCase() === want);
    let matches = exact.length ? exact : all.filter((e) => e.name.toLowerCase().includes(want));
    // a word shared by several exercises (the Pilates entries say "pieds", "genoux"…): the ones the member trains first
    if (matches.length > 1) {
      const used = usedExercises(db, userId);
      const mine = matches.filter((e) => used.has(e.id));
      if (mine.length > 0) matches = mine;
    }
    if (matches.length > 1) throw new ToolError(`Plusieurs exercices correspondent : ${listed(matches)}.`);
    ex = matches[0];
  } else {
    throw new ToolError('Indiquer exerciseId ou exerciseName.');
  }
  if (!ex) {
    const want = input.exerciseName?.trim().toLowerCase();
    const close = want ? all.filter((e) => e.name.toLowerCase().includes(want)) : [];
    throw new ToolError(close.length ? `Exercice inconnu. Les plus proches : ${listed(close)}.` : 'Aucun exercice de ce nom ni approchant. Chercher avec un mot plus court, ou donner exerciseId (voir get_program).');
  }
  const sets = db.prepare('SELECT set_index, reps, seconds, weight, springs FROM session_sets WHERE session_id = ? AND exercise_id = ? ORDER BY id');
  const sessions = db
    .prepare(
      `SELECT s.id, s.workout_name, s.local_date FROM sessions s
       WHERE s.user_id = ? AND EXISTS (SELECT 1 FROM session_sets ss WHERE ss.session_id = s.id AND ss.exercise_id = ?)
       ORDER BY s.finished_at DESC LIMIT ?`,
    )
    .all(userId, ex.id, input.limit) as Row[];
  return {
    exercise: { id: ex.id, name: ex.name, mode: ex.mode, weighted: ex.weighted === 1, discipline: ex.discipline, load: loadOf(ex) },
    sessions: sessions.map((s) => ({
      sessionId: s.id,
      workoutName: s.workout_name,
      date: s.local_date,
      sets: (sets.all(s.id as number, ex.id) as Row[]).map((r) => ({ setIndex: r.set_index, reps: r.reps, seconds: r.seconds, weightKg: r.weight, springs: r.springs })),
    })),
  };
}

export function createMcpServer(db: DatabaseSync, userId: number, now: () => number = () => Date.now()): McpServer {
  const server = new McpServer({ name: 'trainerr', version: '1.0.0' });
  const readOnly = { readOnlyHint: true };

  server.registerTool('get_weekly_summary', {
    title: 'Bilan de la semaine',
    description:
      'Bilan de musculation d’une semaine (lundi à dimanche) comparée à la précédente : séances faites et prévues, XP, totaux (séries, répétitions, secondes de gainage, volume en kg = charge × reps), puis par exercice la meilleure série, les écarts (abs et pct) et une `tendance` (progression, stable, recul, nouveau, absent), et les records battus. Sans date : la semaine en cours.',
    inputSchema: { date: z.string().optional().describe('N’importe quel jour de la semaine voulue, AAAA-MM-JJ. Défaut : aujourd’hui (heure de Paris).') },
    annotations: readOnly,
  }, ({ date }) => run(() => {
    if (date !== undefined && !isValidDate(date)) throw new ToolError('Date invalide : AAAA-MM-JJ attendu.');
    return weeklySummary(db, userId, date ?? parisDate(now()));
  }));

  server.registerTool('get_recent_sessions', {
    title: 'Dernières séances',
    description: 'Les dernières séances faites, de la plus récente à la plus ancienne, avec chaque série (exercice, répétitions ou secondes, charge en kg ou nombre de ressorts — weightKg ou springs —, discipline : strength, pilates ou cardio). Des ressorts ne sont jamais des kilos : en Pilates, moins de ressorts est souvent plus dur.',
    inputSchema: { limit: z.number().int().min(1).max(50).optional().describe('Nombre de séances (défaut 5, max 50)') },
    annotations: readOnly,
  }, ({ limit }) => run(() => recentSessions(db, userId, limit ?? 5)));

  server.registerTool('get_program', {
    title: 'Programme d’entraînement',
    description: 'Le programme : planning de la semaine (quelle séance quel jour, null = repos), séances avec leurs exercices (séries, fourchette visée, charge en kg ou nombre de ressorts — weightKg ou springs —, repos après chaque série — restIsGeneral quand c’est le repos général —, consigne libre, matériel chargé : barbell, ez-bar, dumbbells, dumbbell ou none), liste des exercices (avec leur discipline : strength, pilates ou cardio, et leur load : kg, springs ou none) et temps de repos général.',
    annotations: readOnly,
  }, () => run(() => program(db, userId)));

  server.registerTool('get_exercise_history', {
    title: 'Historique d’un exercice',
    description: 'Les séries d’un exercice (répétitions ou secondes, charge en kg ou nombre de ressorts — weightKg ou springs), séance par séance, de la plus récente à la plus ancienne. Désigner l’exercice par son id ou par son nom (entier ou partiel, sans tenir compte de la casse) ; un nom partiel commun à plusieurs exercices désigne en priorité ceux que le membre a dans ses séances ou dans son historique.',
    inputSchema: {
      exerciseId: z.number().int().optional().describe('Id de l’exercice (voir get_program)'),
      exerciseName: z.string().optional().describe('Nom de l’exercice, entier ou partiel (ex. « tractions »)'),
      limit: z.number().int().min(1).max(100).optional().describe('Nombre de séances (défaut 10, max 100)'),
    },
    annotations: readOnly,
  }, ({ exerciseId, exerciseName, limit }) => run(() => exerciseHistory(db, userId, { exerciseId, exerciseName, limit: limit ?? 10 })));

  server.registerTool('get_body_weight', {
    title: 'Poids du corps',
    description: 'Les dernières pesées du membre, de la plus récente à la plus ancienne : date, poids en kg et origine (manual = saisie à la main, sinon le nom de l’import). Une valeur par jour au plus.',
    inputSchema: { limit: z.number().int().min(1).max(365).optional().describe('Nombre de pesées (défaut 10, max 365)') },
    annotations: readOnly,
  }, ({ limit }) => run(() => ({ entries: latestBodyWeights(db, userId, limit ?? 10).map((w) => ({ date: w.date, weightKg: w.kg, source: w.source })) })));

  server.registerTool('get_body_composition', {
    title: 'Composition corporelle',
    description: 'Les tendances de la composition corporelle du membre (balance connectée) sur les derniers jours : poids, masse grasse en %, masse musculaire en kg et muscle par zone (bras, tronc, jambes, avec gauche et droite), chacune avec sa dernière valeur et son évolution sur la période. Ce sont des tendances sur 7 jours d’estimations par impédancemétrie : à lire sur plusieurs semaines, jamais une valeur isolée. `change` vaut null sous 14 jours de recul. lastMeasureDate : date de la dernière pesée de la balance (null sans mesure).',
    inputSchema: { days: z.number().int().min(1).max(365).optional().describe('Période en jours se terminant aujourd’hui (défaut 90, max 365)') },
    annotations: readOnly,
  }, ({ days }) => run(() => {
    const today = parisDate(now());
    const b = bodySummary(db, userId, { from: addDays(today, 1 - (days ?? 90)), to: today });
    const unit: Partial<Record<Metric, string>> = { weight: 'kg', fat: '%', muscle: 'kg' };
    return {
      lastMeasureDate: lastMeasureDate(db, userId),
      metrics: (['weight', 'fat', 'muscle'] as const).flatMap((metric) => {
        const m = b.metrics[metric];
        return m.latest === null ? [] : [{ metric, unit: unit[metric], latest: m.latest, change: m.change }];
      }),
      zones: b.zones.flatMap((z) => (z.latestKg === null ? [] : [{ zone: z.zone, latestKg: z.latestKg, change: z.change, left: z.left, right: z.right }])),
    };
  }));

  return server;
}

/** The MCP_TOKEN variable (it reads member 1), or null if absent. */
function expectedToken(): string | null {
  const t = process.env.MCP_TOKEN?.trim();
  return t ? t : null;
}

function bearerOf(header: string | null): string | null {
  const m = header?.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** HTTP entry point: resolves the member from the bearer, then hands the request to the MCP transport. */
export async function handleMcpRequest(req: Request, db: DatabaseSync, now?: () => number): Promise<Response> {
  const expected = expectedToken();
  if (!expected && !db.prepare('SELECT 1 FROM mcp_tokens LIMIT 1').get()) {
    return Response.json({ error: 'MCP désactivé : définir MCP_TOKEN.' }, { status: 503 });
  }
  const given = bearerOf(req.headers.get('authorization'));
  let userId: number | undefined;
  if (given && expected && sameToken(given, expected)) userId = LOCAL_USER_ID;
  else if (given) userId = userForMcpToken(db, given, (now ?? Date.now)());
  if (userId === undefined) {
    return Response.json({ error: 'Jeton MCP manquant ou invalide.' }, { status: 401, headers: { 'www-authenticate': 'Bearer realm="trainerr"' } });
  }
  const server = createMcpServer(db, userId, now);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    return await transport.handleRequest(req);
  } finally {
    // The replies are already built (JSON, no stream): release everything right away.
    void server.close().catch(() => {});
  }
}
