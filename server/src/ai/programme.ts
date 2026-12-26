/** Build a programme with the member's AI service: the form, what is sent, the check of the answer and the two routes. */
import type { Context, Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { CATALOG, type CatalogEntry } from '../catalog/index.ts';
import { disciplineOf, loadOf, MAX_SPRINGS, type Discipline } from '../catalog/types.ts';
import { available, parseProfile, type EquipmentProfile } from '../equipment.ts';
import { appendWorkouts, fillEmptyDays, inTransaction, parseItems, setScheduleDay, type NewWorkout } from '../programme.ts';
import { isValidDate } from '../weekly.ts';
import { AiFailure, aiError, type Ask, type Task } from './ask.ts';
import { cleanText } from './text.ts';
import { historySummary, type HistoryWeek } from './context.ts';

/** What a programme can be built for: the strength catalogue, or Pilates on a reformer. */
export const PROGRAMME_DISCIPLINES = ['strength', 'pilates'] as const;
export type ProgrammeDiscipline = (typeof PROGRAMME_DISCIPLINES)[number];
export const GOALS = ['muscle', 'strength', 'fat_loss', 'fitness'] as const;
export const PILATES_GOALS = ['tone', 'mobility', 'core'] as const;
export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type Goal = (typeof GOALS)[number] | (typeof PILATES_GOALS)[number];
export type Level = (typeof LEVELS)[number];
const GOALS_OF: Record<ProgrammeDiscipline, readonly Goal[]> = { strength: GOALS, pilates: PILATES_GOALS };

export const NO_REFORMER = 'Il te faut un reformer pour un programme Pilates.';

/** An item of a draft; `springs` and `rest` (seconds after each set, 0 = straight on) in a Pilates draft only. */
export type DraftItem = { slug: string; sets: number; min: number; max: number; springs?: number; rest?: number };

export type ProgrammeDraft = {
  explanation: string;
  workouts: { name: string; subtitle: string; warmup: string; items: DraftItem[] }[];
  /** 7 entries, Monday first (the same order as `PUT /api/schedule` and the `schedule.weekday` column): an index into `workouts`, or null for a rest day */
  schedule: (number | null)[];
};

export type ProgrammeForm = {
  discipline: ProgrammeDiscipline;
  goal: Goal;
  level: Level;
  sessionsPerWeek: number;
  minutes: number;
  equipment: EquipmentProfile;
  notes: string;
  remark?: string;
  previous?: ProgrammeDraft;
};

const BY_SLUG = new Map<string, CatalogEntry>(CATALOG.map((e) => [e.slug, e]));
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isRest = (v: unknown): v is number => isInt(v) && (v === 0 || (v >= 10 && v <= 600));
const invalid = (): never => { throw new AiFailure('invalid_answer'); };

const text = cleanText;

/**
 * Checks what the model answered (or what the client sends back) and returns it cleaned: only known fields, texts without control characters.
 * Throws `AiFailure('invalid_answer')` for anything outside the rules: nothing is ever half accepted.
 */
export function cleanProgramme(raw: unknown, profile: EquipmentProfile, sessionsPerWeek: number, discipline: ProgrammeDiscipline = 'strength'): ProgrammeDraft {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return invalid();
  const r = raw as Record<string, unknown>;
  const explanation = text(r.explanation, 1, 1500);
  if (!Array.isArray(r.workouts) || r.workouts.length < 1 || r.workouts.length > 7) return invalid();
  const workouts = r.workouts.map((rw: unknown) => {
    if (typeof rw !== 'object' || rw === null || Array.isArray(rw)) return invalid();
    const w = rw as Record<string, unknown>;
    const name = text(w.name, 1, 60);
    const subtitle = text(w.subtitle, 0, 80);
    const warmup = text(w.warmup, 0, 1000);
    if (!Array.isArray(w.items) || w.items.length < 1 || w.items.length > 15) return invalid();
    const seen = new Set<string>();
    const items = w.items.map((ri: unknown) => {
      if (typeof ri !== 'object' || ri === null || Array.isArray(ri)) return invalid();
      const it = ri as Record<string, unknown>;
      const entry = typeof it.slug === 'string' ? BY_SLUG.get(it.slug) : undefined;
      if (!entry || disciplineOf(entry) !== discipline || !available(entry.equipment, profile) || seen.has(entry.slug)) return invalid();
      seen.add(entry.slug);
      const { sets, min, max } = it;
      if (!isInt(sets) || sets < 1 || sets > 20) return invalid();
      const top = entry.mode === 'time' ? 3600 : 100;
      if (!isInt(min) || !isInt(max) || min < 1 || max < min || max > top) return invalid();
      if (discipline === 'strength') return { slug: entry.slug, sets, min, max };
      const { springs, rest } = it;
      if (!isInt(springs) || springs < 0 || springs > MAX_SPRINGS || !isRest(rest)) return invalid();
      return { slug: entry.slug, sets, min, max, springs, rest };
    });
    return { name, subtitle, warmup, items };
  });
  if (!Array.isArray(r.schedule) || r.schedule.length !== 7) return invalid();
  const schedule = r.schedule.map((d: unknown) => {
    if (d === null) return null;
    return isInt(d) && d >= 0 && d < workouts.length ? d : invalid();
  });
  if (schedule.filter((d) => d !== null).length !== sessionsPerWeek) return invalid();
  for (let i = 0; i < workouts.length; i++) if (!schedule.includes(i)) return invalid();
  return { explanation, workouts, schedule };
}

/** Same check, with the message of a 400 for what the client sent. */
function cleanSent(raw: unknown, profile: EquipmentProfile, discipline: ProgrammeDiscipline): ProgrammeDraft | string {
  const days = typeof raw === 'object' && raw !== null && Array.isArray((raw as { schedule?: unknown }).schedule)
    ? ((raw as { schedule: unknown[] }).schedule.filter((d) => d !== null).length) : 0;
  try {
    return cleanProgramme(raw, profile, days, discipline);
  } catch (e) {
    if (e instanceof AiFailure) return 'Ce programme n’est pas valide pour ton matériel : génère-le à nouveau.';
    throw e;
  }
}

/** The form of a generation, or the French message of a 400. */
export function parseForm(raw: unknown): ProgrammeForm | string {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Demande invalide.';
  const b = raw as Record<string, unknown>;
  // absent = strength: the body of a client from before Pilates
  const discipline = b.discipline === undefined ? 'strength' : PROGRAMME_DISCIPLINES.find((d) => d === b.discipline);
  if (!discipline) return 'Choisis une discipline.';
  const goal = GOALS_OF[discipline].find((g) => g === b.goal);
  if (!goal) return 'Choisis un objectif.';
  const level = LEVELS.find((l) => l === b.level);
  if (!level) return 'Choisis ton niveau.';
  if (!isInt(b.sessionsPerWeek) || b.sessionsPerWeek < 2 || b.sessionsPerWeek > 6) return 'Le nombre de séances par semaine va de 2 à 6.';
  if (!isInt(b.minutes) || b.minutes < 20 || b.minutes > 120) return 'La durée d’une séance va de 20 à 120 minutes.';
  const equipment = parseProfile(b.equipment);
  if (!equipment) return 'Matériel invalide.';
  if (discipline === 'pilates' && !available(['reformer'], equipment)) return NO_REFORMER;
  if (b.notes !== undefined && b.notes !== null && (typeof b.notes !== 'string' || b.notes.trim().length > 500)) return 'Tes remarques font 500 caractères au plus.';
  if (b.remark !== undefined && b.remark !== null && (typeof b.remark !== 'string' || b.remark.trim().length > 300)) return 'Ta remarque fait 300 caractères au plus.';
  const form: ProgrammeForm = { discipline, goal, level, sessionsPerWeek: b.sessionsPerWeek, minutes: b.minutes, equipment, notes: typeof b.notes === 'string' ? b.notes.trim() : '' };
  if (typeof b.remark === 'string' && b.remark.trim()) form.remark = b.remark.trim();
  if (b.previous !== undefined && b.previous !== null) {
    const previous = cleanSent(b.previous, equipment, discipline);
    if (typeof previous === 'string') return previous;
    form.previous = previous;
  }
  return form;
}

const WORKOUT_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    subtitle: { type: 'string' },
    warmup: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { slug: { type: 'string' }, sets: { type: 'integer' }, min: { type: 'integer' }, max: { type: 'integer' } },
        required: ['slug', 'sets', 'min', 'max'],
        additionalProperties: false,
      },
    },
  },
  required: ['name', 'subtitle', 'warmup', 'items'],
  additionalProperties: false,
};
export const PROGRAMME_SCHEMA = {
  type: 'object',
  properties: {
    explanation: { type: 'string' },
    workouts: { type: 'array', items: WORKOUT_SCHEMA },
    schedule: { type: 'array', items: { anyOf: [{ type: 'integer' }, { type: 'null' }] } },
  },
  required: ['explanation', 'workouts', 'schedule'],
  additionalProperties: false,
};

/** The same answer, each item with its springs and its rest: the Pilates draft. */
export const PILATES_PROGRAMME_SCHEMA = {
  ...PROGRAMME_SCHEMA,
  properties: {
    ...PROGRAMME_SCHEMA.properties,
    workouts: {
      type: 'array',
      items: {
        ...WORKOUT_SCHEMA,
        properties: {
          ...WORKOUT_SCHEMA.properties,
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: { slug: { type: 'string' }, sets: { type: 'integer' }, min: { type: 'integer' }, max: { type: 'integer' }, springs: { type: 'integer' }, rest: { type: 'integer' } },
              required: ['slug', 'sets', 'min', 'max', 'springs', 'rest'],
              additionalProperties: false,
            },
          },
        },
      },
    },
  },
};

const SYSTEM = `You are a strength-training coach building a weekly programme for one person.
Answer only with the JSON object described by the schema.
Write every name, subtitle, warm-up and the explanation in French, in an informal tone ("tu"). Keep them short and concrete.
Rules:
- Choose exercises only among the listed slugs, exactly as written. Never invent a slug. Use each slug at most once per workout.
- Give no weights: only sets, and a repetition range (min, max). For an exercise whose mode is "time", min and max are seconds.
- Respect the form: exactly the requested number of sessions per week, sessions that fit the available time, the level, the goal and the person's notes.
- "schedule" has 7 entries, Monday first: for each day, the index of a workout in "workouts", or null for a rest day. It has exactly as many non-null days as sessions per week, and every workout appears at least once. Spread the sessions so muscle groups can rest.
- Between 1 and 7 workouts, 1 to 15 exercises each, 1 to 20 sets.
- "warmup" is a short warm-up routine for that workout. "subtitle" is a few words (80 characters at most). "explanation" says in a few sentences why the programme is built this way (1500 characters at most).
- Use the training history when there is one to set the volume, but never copy weights.`;

const PILATES_SYSTEM = `You are a Pilates teacher building a weekly reformer programme for one person.
Answer only with the JSON object described by the schema.
Write every name, subtitle, warm-up and the explanation in French, in an informal tone ("tu"). Keep them short and concrete.
Rules:
- Choose exercises only among the listed slugs, exactly as written. Never invent a slug. Use each slug at most once per workout.
- Build each workout as one flowing class: footwork first to warm up, then the work lying down, the arms and the trunk, the work on the box when the person has one, the planks and standing work, and a stretch to finish (mermaid, elephant, down stretch).
- One or two sets of 6 to 10 slow, controlled repetitions (min, max). For an exercise whose mode is "time", min and max are seconds.
- "springs" is the number of identical springs for that exercise, an integer from 0 to 5. Start from the usual number given with each exercise. Fewer springs is often harder, not easier: never add springs to make an exercise progress.
- "rest" is the rest after each set of that exercise, in seconds: 0 between most exercises so the class flows, 10 to 600 only where a real pause helps.
- Never work to failure, never plan a progression by load. Progress comes from control, range and precision.
- Respect the form: exactly the requested number of sessions per week, sessions that fit the available time, the level, the goal and the person's notes.
- "schedule" has 7 entries, Monday first: for each day, the index of a workout in "workouts", or null for a rest day. It has exactly as many non-null days as sessions per week, and every workout appears at least once.
- Between 1 and 7 workouts, 1 to 15 exercises each, 1 to 20 sets.
- "warmup" is a short warm-up for that workout (breathing, pelvic tilts, a roll down). "subtitle" is a few words (80 characters at most). "explanation" says in a few sentences why the programme is built this way (1500 characters at most).`;

const GOAL_TEXT: Record<Goal, string> = {
  muscle: 'build muscle', strength: 'get stronger', fat_loss: 'lose fat', fitness: 'general fitness',
  tone: 'tone and posture', mobility: 'mobility', core: 'core strength',
};

/** The gym, with the machines it may lack named when the member ticked them. */
const gymText = (extras: string[] = []) => (extras.length ? `a full gym, plus: ${extras.join(', ')}` : 'a full gym');
const equipmentText = (p: EquipmentProfile) => (p.mode === 'gym' ? gymText(p.extras) : p.items.length ? `at home with: ${p.items.join(', ')} (and bodyweight)` : 'at home, bodyweight only');

/** The catalogue entries of one discipline this equipment allows, as the model sees them. */
export const allowedCatalogue = (profile: EquipmentProfile, discipline: Discipline = 'strength'): CatalogEntry[] =>
  CATALOG.filter((e) => disciplineOf(e) === discipline && available(e.equipment, profile));

export function programmeTask(form: ProgrammeForm, history: HistoryWeek[] | null): Task {
  const pilates = form.discipline === 'pilates';
  const catalogue = pilates
    ? ['Available exercises (slug | name | group | muscles | mode | usual springs):', ...allowedCatalogue(form.equipment, 'pilates').map((e) => `${e.slug} | ${e.name} | ${e.group} | ${e.muscles} | ${e.mode} | ${e.defaultSprings ?? 0}`)]
    : ['Available exercises (slug | name | group | muscles | mode):', ...allowedCatalogue(form.equipment).map((e) => `${e.slug} | ${e.name} | ${e.group} | ${e.muscles} | ${e.mode}`)];
  const lines = [
    'Form:',
    `- goal: ${GOAL_TEXT[form.goal]}`,
    `- level: ${form.level}`,
    `- sessions per week: ${form.sessionsPerWeek}`,
    `- minutes per session: ${form.minutes}`,
    `- equipment: ${equipmentText(form.equipment)}`,
    `- notes from the person: ${form.notes || '(none)'}`,
    '',
    'Training history, oldest week first (null when none; refs starting with own- are personal exercises you cannot use):',
    JSON.stringify(history),
    '',
    ...catalogue,
  ];
  if (form.previous) {
    lines.push('', 'Previous proposal, which the person wants changed:', JSON.stringify(form.previous));
    if (form.remark) lines.push(`Their remark: ${form.remark}`);
  } else if (form.remark) lines.push('', `Their remark: ${form.remark}`);
  return pilates ? { system: PILATES_SYSTEM, user: lines.join('\n'), schema: PILATES_PROGRAMME_SCHEMA } : { system: SYSTEM, user: lines.join('\n'), schema: PROGRAMME_SCHEMA };
}

const localDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** `POST /api/ai/programme` (draft, nothing saved) and `POST /api/ai/programme/apply` (the only write). Mount after `aiSettingsRoutes`. */
export function aiProgrammeRoutes(app: Hono, o: { db: DatabaseSync; ask: Ask; me: (c: Context) => number; now: () => number }): void {
  const { db, ask, me, now } = o;
  const bad = (c: Context, message: string) => c.json({ error: message }, 400);

  app.post('/api/ai/programme', async (c) => {
    const form = parseForm(await c.req.json().catch(() => null));
    if (typeof form === 'string') return bad(c, form);
    const date = c.req.query('date') ?? localDate(now());
    if (!isValidDate(date)) return bad(c, 'date invalide (YYYY-MM-DD)');
    const uid = me(c);
    try {
      const raw = await ask(uid, programmeTask(form, historySummary(db, uid, date)));
      const draft = cleanProgramme(raw, form.equipment, form.sessionsPerWeek, form.discipline);
      const slugs = [...new Set(draft.workouts.flatMap((w) => w.items.map((i) => i.slug)))];
      const exercises = slugs.map((s) => {
        const e = BY_SLUG.get(s)!;
        return { slug: e.slug, name: e.name, mode: e.mode, anim: e.anim, load: loadOf(e) };
      });
      return c.json({ draft, exercises });
    } catch (err) {
      return aiError(c, err);
    }
  });

  app.post('/api/ai/programme/apply', async (c) => {
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (typeof b !== 'object' || b === null || Array.isArray(b)) return bad(c, 'Demande invalide.');
    if (b.mode !== 'replace' && b.mode !== 'add') return bad(c, 'Choisis : remplacer ou ajouter.');
    const profile = parseProfile(b.equipment);
    if (!profile) return bad(c, 'Matériel invalide.');
    const discipline = b.discipline === undefined ? 'strength' : PROGRAMME_DISCIPLINES.find((d) => d === b.discipline);
    if (!discipline) return bad(c, 'Choisis une discipline.');
    const draft = cleanSent(b.draft, profile, discipline);
    if (typeof draft === 'string') return bad(c, draft);
    const uid = me(c);
    // everything is checked before the first write, with the editor's own check of the items
    const ids = new Map((db.prepare('SELECT slug, id FROM exercises WHERE slug IS NOT NULL AND user_id IS NULL').all() as { slug: string; id: number }[]).map((r) => [r.slug, r.id]));
    const workouts: NewWorkout[] = [];
    for (const w of draft.workouts) {
      // a Pilates draft brings its springs and its rest (0 = straight on); a strength draft keeps the general rest
      const items = parseItems(db, w.items.map((i) => ({ exerciseId: ids.get(i.slug), sets: i.sets, targetMin: i.min, targetMax: i.max, weight: null, restSeconds: i.rest ?? null, springs: i.springs ?? null })), uid);
      if (typeof items === 'string') return bad(c, items);
      workouts.push({ name: w.name, subtitle: w.subtitle, warmup: w.warmup, items });
    }
    const created = inTransaction(db, () => {
      if (b.mode === 'replace') {
        db.prepare('DELETE FROM workouts WHERE user_id = ?').run(uid); // items go with them; sessions keep workout_name; schedule days become NULL
        // The stored analysis speaks of workout ids that the new workouts take again (ids restart after the delete): drop it.
        db.prepare('DELETE FROM ai_reports WHERE user_id = ?').run(uid);
      }
      const created = appendWorkouts(db, uid, now(), workouts);
      const days = draft.schedule.map((d) => (d === null ? null : created[d]));
      if (b.mode === 'replace') days.forEach((d, day) => setScheduleDay(db, uid, day, d));
      else fillEmptyDays(db, uid, days);
      return created;
    });
    return c.json({ workouts: created }, 201);
  });
}
