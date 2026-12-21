/** Analyse the member's performance with their AI service: what is sent, the check of the answer, the stored report and the suggestions. */
import type { Context, Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { CATALOG, type CatalogEntry } from '../catalog/index.ts';
import { getUserSetting } from '../db.ts';
import { available, readProfile, type EquipmentProfile } from '../equipment.ts';
import { isImplement } from '../gear.ts';
import { inTransaction, parseItems, replaceItems, type ItemInput } from '../programme.ts';
import { isValidDate } from '../weekly.ts';
import { AiFailure, aiError, type Ask, type Task } from './ask.ts';
import { cleanText } from './text.ts';
import { exerciseDetail, exerciseRef, historySummary } from './context.ts';

export const FINDING_KINDS = ['progress', 'plateau', 'regression', 'imbalance', 'recovery'] as const;
export const SUGGESTION_KINDS = ['weight', 'sets', 'range', 'swap', 'add', 'remove'] as const;

export type Finding = { kind: (typeof FINDING_KINDS)[number]; text: string };
export type Suggestion = { id: number; reason: string; status: 'pending' | 'applied' | 'ignored'; label: string } & (
  | { kind: 'weight'; workoutId: number; ref: string; weight: number }
  | { kind: 'sets'; workoutId: number; ref: string; sets: number }
  | { kind: 'range'; workoutId: number; ref: string; min: number; max: number }
  | { kind: 'swap'; workoutId: number; ref: string; to: string }
  | { kind: 'add'; workoutId: number; to: string; sets: number; min: number; max: number }
  | { kind: 'remove'; workoutId: number; ref: string }
);
export type Report = { createdAt: number; summary: string; findings: Finding[]; suggestions: Suggestion[] };

/** What the check needs to know of the member's programme (ids and exercise facts come from the database, never from the model). */
export type ProgrammeView = {
  id: number;
  name: string;
  items: { ref: string; name: string; mode: 'reps' | 'time'; weighted: boolean; sets: number; min: number | null; max: number | null; weight: number | null }[];
}[];

const BY_SLUG = new Map<string, CatalogEntry>(CATALOG.map((e) => [e.slug, e]));
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const invalid = (): never => { throw new AiFailure('invalid_answer'); };

const text = cleanText;

const fr = (n: number) => String(n).replace('.', ',');
const topOf = (mode: 'reps' | 'time') => (mode === 'time' ? 3600 : 100);
const validRange = (min: unknown, max: unknown, mode: 'reps' | 'time'): min is number => isInt(min) && isInt(max) && min >= 1 && max >= min && max <= topOf(mode);
const series = (n: number) => `${n} ${n === 1 ? 'série' : 'séries'}`;
const target = (min: number, max: number, mode: 'reps' | 'time') => `${min === max ? min : `${min} à ${max}`} ${mode === 'time' ? 's' : 'reps'}`;

/**
 * Checks what the model answered and returns the report without its date. A suggestion that does not fit the member's
 * programme or equipment is dropped (the rest is kept); a malformed report is an `invalid_answer`.
 */
export function cleanAnalysis(raw: unknown, programme: ProgrammeView, profile: EquipmentProfile | null): Omit<Report, 'createdAt'> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return invalid();
  const r = raw as Record<string, unknown>;
  const summary = text(r.summary, 1, 1200);
  if (!Array.isArray(r.findings) || r.findings.length > 8) return invalid();
  const findings = r.findings.map((f: unknown): Finding => {
    if (typeof f !== 'object' || f === null || Array.isArray(f)) return invalid();
    const o = f as Record<string, unknown>;
    const kind = FINDING_KINDS.find((k) => k === o.kind);
    return kind ? { kind, text: text(o.text, 1, 400) } : invalid();
  });
  if (!Array.isArray(r.suggestions) || r.suggestions.length > 8) return invalid();
  const kept: Suggestion[] = [];
  for (const raw of r.suggestions) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return invalid();
    const o = raw as Record<string, unknown>;
    const kind = SUGGESTION_KINDS.find((k) => k === o.kind);
    if (!kind) return invalid();
    const reason = text(o.reason, 1, 300);
    const workout = programme.find((w) => w.id === o.workoutId);
    if (!workout) continue;
    const base = { id: kept.length + 1, reason, status: 'pending' as const, workoutId: workout.id };
    const place = ` (${workout.name})`;
    const item = typeof o.ref === 'string' ? workout.items.find((i) => i.ref === o.ref) : undefined;
    const inWorkout = (slug: unknown) => typeof slug === 'string' && workout.items.some((i) => i.ref === slug);
    const entry = typeof o.to === 'string' ? BY_SLUG.get(o.to) : undefined;
    const usable = entry && available(entry.equipment, profile) && !inWorkout(entry.slug) ? entry : undefined;
    if (kind === 'add') {
      const { sets, min, max } = o;
      if (!usable || !isInt(sets) || sets < 1 || sets > 20 || !validRange(min, max, usable.mode)) continue;
      kept.push({ ...base, kind, to: usable.slug, sets, min, max: max as number, label: `Ajoute ${usable.name} : ${series(sets)} de ${target(min, max as number, usable.mode)}${place}` });
      continue;
    }
    if (!item) continue;
    const ref = item.ref;
    if (kind === 'weight') {
      const w = o.weight;
      if (!item.weighted || typeof w !== 'number' || !Number.isFinite(w) || w < 0 || w > 500 || !Number.isInteger(w * 4)) continue;
      kept.push({ ...base, kind, ref, weight: w, label: `${item.name} : passe à ${fr(w)} kg${place}` });
    } else if (kind === 'sets') {
      const sets = o.sets;
      if (!isInt(sets) || sets < 1 || sets > 20) continue;
      kept.push({ ...base, kind, ref, sets, label: `${item.name} : passe à ${series(sets)}${place}` });
    } else if (kind === 'range') {
      const { min, max } = o;
      if (!validRange(min, max, item.mode)) continue;
      kept.push({ ...base, kind, ref, min, max: max as number, label: `${item.name} : vise ${target(min, max as number, item.mode)}${place}` });
    } else if (kind === 'swap') {
      if (!usable || usable.mode !== item.mode) continue;
      kept.push({ ...base, kind, ref, to: usable.slug, label: `${item.name} : remplace par ${usable.name}${place}` });
    } else {
      kept.push({ ...base, kind, ref, label: `${item.name} : retire de la séance ${workout.name}` });
    }
  }
  return { summary, findings, suggestions: kept };
}

// ---- reading the programme ----

type Row = { wid: number; wname: string; ex_id: number; slug: string | null; ename: string; mode: string; weighted: number; sets: number; target_min: number | null; target_max: number | null; weight: number | null };

/** The member's workouts (or only one) with their items, in the editor's order. */
export function programmeView(db: DatabaseSync, userId: number, workoutId?: number): ProgrammeView {
  const rows = db.prepare(
    `SELECT w.id AS wid, w.name AS wname, e.id AS ex_id, e.slug, e.name AS ename, e.mode, e.weighted, wi.sets, wi.target_min, wi.target_max, wi.weight
     FROM workouts w LEFT JOIN workout_items wi ON wi.workout_id = w.id LEFT JOIN exercises e ON e.id = wi.exercise_id
     WHERE w.user_id = ? ${workoutId === undefined ? '' : 'AND w.id = ?'} ORDER BY w.position, w.id, wi.position`,
  ).all(...(workoutId === undefined ? [userId] : [userId, workoutId])) as unknown as (Omit<Row, 'ex_id'> & { ex_id: number | null })[];
  const out: ProgrammeView = [];
  for (const r of rows) {
    let w = out[out.length - 1];
    if (!w || w.id !== r.wid) out.push((w = { id: r.wid, name: r.wname, items: [] }));
    if (r.ex_id !== null) w.items.push({ ref: exerciseRef({ id: r.ex_id, slug: r.slug }), name: r.ename, mode: r.mode === 'time' ? 'time' : 'reps', weighted: r.weighted === 1, sets: r.sets, min: r.target_min, max: r.target_max, weight: r.weight });
  }
  return out;
}

// ---- the request to the model ----

const SUGGESTION_SCHEMA = {
  type: 'object',
  properties: {
    kind: { type: 'string' },
    workoutId: { type: 'integer' },
    ref: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    to: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    weight: { anyOf: [{ type: 'number' }, { type: 'null' }] },
    sets: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    min: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    max: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    reason: { type: 'string' },
  },
  required: ['kind', 'workoutId', 'ref', 'to', 'weight', 'sets', 'min', 'max', 'reason'],
  additionalProperties: false,
};
export const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    findings: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string' }, text: { type: 'string' } }, required: ['kind', 'text'], additionalProperties: false } },
    suggestions: { type: 'array', items: SUGGESTION_SCHEMA },
  },
  required: ['summary', 'findings', 'suggestions'],
  additionalProperties: false,
};

const SYSTEM = `You are a strength-training coach analysing one person's last 8 weeks of training against their current programme.
Answer only with the JSON object described by the schema.
Write the summary, every finding and every reason in French, in an informal tone ("tu"). Keep them short, concrete and kind.
- "summary": a few sentences (1200 characters at most).
- "findings": 0 to 8, each a kind (progress, plateau, regression, imbalance or recovery) and a text of 400 characters at most. Base them only on the data given.
- "suggestions": 0 to 8 concrete changes to the programme, each with a "reason" (300 characters at most), and only the fields of its kind filled (the others null):
  - "weight": workoutId, ref, weight (kg, a multiple of 0.25, 0 to 500) - only for an exercise marked weighted.
  - "sets": workoutId, ref, sets (1 to 20).
  - "range": workoutId, ref, min and max (repetitions, or seconds for an exercise whose mode is "time"; min at most max).
  - "swap": workoutId, ref (an exercise of that workout), to (a slug from the available list, not already in that workout, same mode as ref).
  - "add": workoutId, to (a slug from the available list, not already in that workout), sets, min, max.
  - "remove": workoutId, ref.
- workoutId is the "id" of a workout of the programme; ref is the "ref" of one of its exercises, exactly as written; "to" is a slug exactly as listed. Never invent any of them.
- Suggest only what the history justifies: a weight that went up with every set done at the top of the range, a plateau, an exercise never done, an imbalance between muscle groups. Suggesting nothing is a valid answer.
- Weights are in kg. Do not make any suggestion that the data above cannot support.`;

const equipmentText = (p: EquipmentProfile | null) => (!p || p.mode === 'gym' ? 'a full gym' : p.items.length ? `at home with: ${p.items.join(', ')} (and bodyweight)` : 'at home, bodyweight only');

export function analysisTask(o: { programme: ProgrammeView; history: ReturnType<typeof historySummary>; detail: ReturnType<typeof exerciseDetail>; profile: EquipmentProfile | null; today: string }): Task {
  const weeks = (o.history ?? []).map((w) => ({ start: w.start, sessions: w.sessions, sets: w.sets, volumeKg: w.volumeKg }));
  const user = [
    `Today: ${o.today}`,
    `Equipment: ${equipmentText(o.profile)}`,
    '',
    'Current programme (workouts with their id, exercises with their ref, sets, repetition range (seconds for mode "time") and weight in kg):',
    JSON.stringify(o.programme.map((w) => ({ id: w.id, name: w.name, exercises: w.items.map((i) => ({ ref: i.ref, name: i.name, mode: i.mode, weighted: i.weighted, sets: i.sets, min: i.min, max: i.max, weight: i.weight })) }))),
    '',
    'Weekly totals of the last 8 weeks, oldest first:',
    JSON.stringify(weeks),
    '',
    'History of the last 8 weeks per exercise, oldest session first (sets: reps or seconds, weight in kg):',
    JSON.stringify(o.detail),
    '',
    'Available exercises for "swap" and "add" (slug | name | group | muscles | mode):',
    ...CATALOG.filter((e) => available(e.equipment, o.profile)).map((e) => `${e.slug} | ${e.name} | ${e.group} | ${e.muscles} | ${e.mode}`),
  ];
  return { system: SYSTEM, user: user.join('\n'), schema: ANALYSIS_SCHEMA };
}

// ---- storage and routes ----

type Stored = Omit<Report, 'createdAt'>;
const readReport = (db: DatabaseSync, userId: number): Report | null => {
  const r = db.prepare('SELECT created_at, body FROM ai_reports WHERE user_id = ?').get(userId) as { created_at: number; body: string } | undefined;
  return r ? { createdAt: r.created_at, ...(JSON.parse(r.body) as Stored) } : null;
};
const writeBody = (db: DatabaseSync, userId: number, r: Stored) => db.prepare('UPDATE ai_reports SET body = ? WHERE user_id = ?').run(JSON.stringify(r), userId);
const localDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Applies a suggestion to the member's programme as it is now through the editor's own checks. false = it no longer fits (nothing written). */
function applySuggestion(db: DatabaseSync, userId: number, s: Suggestion): boolean {
  const workout = programmeView(db, userId, s.workoutId)[0];
  if (!workout) return false;
  const rows = db.prepare('SELECT exercise_id, sets, target_min, target_max, weight, rest_seconds, note, implement FROM workout_items WHERE workout_id = ? ORDER BY position').all(s.workoutId) as {
    exercise_id: number; sets: number; target_min: number | null; target_max: number | null; weight: number | null; rest_seconds: number | null; note: string; implement: string | null;
  }[];
  // the rest, the note and the implement of each exercise go through untouched
  const list: ItemInput[] = rows.map((r) => ({
    exerciseId: r.exercise_id, sets: r.sets, targetMin: r.target_min, targetMax: r.target_max, weight: r.weight,
    restSeconds: r.rest_seconds, note: r.note, implement: isImplement(r.implement) ? r.implement : null,
  }));
  const at = s.kind === 'add' ? -1 : workout.items.findIndex((i) => i.ref === s.ref);
  if (s.kind !== 'add' && (at < 0 || at >= list.length)) return false;
  if (s.kind === 'weight') {
    if (!workout.items[at].weighted) return false;
    list[at].weight = s.weight;
  } else if (s.kind === 'sets') list[at].sets = s.sets;
  else if (s.kind === 'range') {
    list[at].targetMin = s.min;
    list[at].targetMax = s.max;
  } else if (s.kind === 'remove') list.splice(at, 1);
  else {
    const entry = BY_SLUG.get(s.to);
    const row = entry && (db.prepare('SELECT id FROM exercises WHERE slug = ? AND user_id IS NULL').get(s.to) as { id: number } | undefined);
    if (!entry || !row || !available(entry.equipment, readProfile(getUserSetting(db, userId, 'equipment'))) || workout.items.some((i) => i.ref === s.to)) return false;
    if (s.kind === 'swap') {
      if (entry.mode !== workout.items[at].mode) return false;
      // another exercise: its rest stays, the note and the implement were about the one it replaces
      list[at] = { ...list[at], exerciseId: row.id, weight: null, note: '', implement: null };
    } else list.push({ exerciseId: row.id, sets: s.sets, targetMin: s.min, targetMax: s.max, weight: null, restSeconds: null, note: '', implement: null });
  }
  const checked = parseItems(db, list, userId);
  if (typeof checked === 'string') return false;
  replaceItems(db, s.workoutId, checked);
  return true;
}

/** `POST/GET /api/ai/analysis` and `POST /api/ai/analysis/suggestions/:id`. Mount after `aiSettingsRoutes`. */
export function aiAnalysisRoutes(app: Hono, o: { db: DatabaseSync; ask: Ask; me: (c: Context) => number; now: () => number }): void {
  const { db, ask, me, now } = o;

  app.get('/api/ai/analysis', (c) => c.json({ report: readReport(db, me(c)) }));

  app.post('/api/ai/analysis', async (c) => {
    const date = c.req.query('date') ?? localDate(now());
    if (!isValidDate(date)) return c.json({ error: 'date invalide (YYYY-MM-DD)' }, 400);
    const uid = me(c);
    const programme = programmeView(db, uid);
    const history = historySummary(db, uid, date);
    if (!history || programme.length === 0) {
      return c.json({ error: 'no_history', message: 'Il me faut un programme et au moins une séance faite ces 8 dernières semaines pour analyser tes performances.' }, 409);
    }
    const profile = readProfile(getUserSetting(db, uid, 'equipment'));
    try {
      const raw = await ask(uid, analysisTask({ programme, history, detail: exerciseDetail(db, uid, date), profile, today: date }));
      // the programme may have changed during the call: check against what it is now
      const cleaned = cleanAnalysis(raw, programmeView(db, uid), profile);
      const createdAt = now();
      db.prepare('INSERT INTO ai_reports (user_id, created_at, body) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET created_at = excluded.created_at, body = excluded.body').run(uid, createdAt, JSON.stringify(cleaned));
      return c.json({ createdAt, ...cleaned } satisfies Report);
    } catch (err) {
      return aiError(c, err);
    }
  });

  app.post('/api/ai/analysis/suggestions/:id', async (c) => {
    const uid = me(c);
    const idText = c.req.param('id');
    const id = /^[1-9]\d{0,8}$/.test(idText) ? Number(idText) : 0;
    if (!id) return c.json({ error: 'Cette suggestion n’existe pas.' }, 404);
    const b = (await c.req.json().catch(() => null)) as { action?: unknown; createdAt?: unknown } | null;
    const action = b?.action;
    if (action !== 'apply' && action !== 'ignore') return c.json({ error: 'Action invalide (apply ou ignore).' }, 400);
    // read after the body: nothing awaits between this read and the transaction below
    const report = readReport(db, uid);
    // the number alone names a different change in a newer report: the card must say which report it shows
    // (a report that is gone, after a programme replacement, is outdated too)
    if (!report || b?.createdAt !== report.createdAt) {
      return c.json({ error: 'outdated', message: 'Une analyse plus récente a remplacé celle que tu regardes. Je recharge le rapport.' }, 409);
    }
    const found = report.suggestions.find((s) => s.id === id);
    if (!found) return c.json({ error: 'Cette suggestion n’existe pas.' }, 404);
    const outcome = inTransaction(db, (): 'done' | 'not_pending' | 'outdated' => {
      // read again inside the transaction: the status is decided on what is stored now
      const fresh = readReport(db, uid)?.suggestions.find((s) => s.id === id);
      if (!fresh || fresh.status !== 'pending') return 'not_pending';
      if (action === 'apply' && !applySuggestion(db, uid, fresh)) return 'outdated';
      const cur = readReport(db, uid)!;
      const { createdAt: _c, ...body } = cur;
      writeBody(db, uid, { ...body, suggestions: body.suggestions.map((s) => (s.id === id ? { ...s, status: action === 'apply' ? 'applied' : 'ignored' } : s)) });
      return 'done';
    });
    if (outcome === 'not_pending') return c.json({ error: 'not_pending', message: 'Tu as déjà traité cette suggestion.' }, 409);
    if (outcome === 'outdated') return c.json({ error: 'outdated', message: 'Ton programme a changé depuis l’analyse : cette suggestion ne s’applique plus. Tu peux l’ignorer ou relancer une analyse.' }, 409);
    return c.json({ report: readReport(db, uid) });
  });
}
