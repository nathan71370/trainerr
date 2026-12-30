// The member's AI service settings and the programme builder: pure helpers shared by Settings and the AI screens.
import { available } from './equipment';
import { WEEKDAYS, type EquipmentProfile, type Exercise, type LoadKind, type MemberProgram, type Mode, type WorkoutItem } from './types';

export type AiProvider = 'anthropic' | 'openai';

/** What the server returns (never the key, only its last 4 characters). */
export interface AiSettings {
  provider: AiProvider;
  keyLast4: string;
  baseUrl: string | null;
  model: string | null;
}

/** The form as typed; empty strings for what is not filled in. */
export interface AiForm {
  provider: AiProvider;
  key: string;
  baseUrl: string;
  model: string;
}

/** Body of `PUT /api/ai/settings`: `key` is absent when the member did not type one. */
export interface AiSettingsBody {
  provider: AiProvider;
  key?: string;
  baseUrl: string | null;
  model: string | null;
}

export const AI_DEFAULT_MODEL = 'claude-opus-5-6';

export const formFromSaved = (s: AiSettings | null): AiForm => ({ provider: s?.provider ?? 'anthropic', key: '', baseUrl: s?.baseUrl ?? '', model: s?.model ?? '' });

export function requestBody(f: AiForm, _saved: AiSettings | null): AiSettingsBody {
  const key = f.key.trim();
  const other = f.provider === 'openai';
  return {
    provider: f.provider,
    ...(key ? { key } : {}),
    baseUrl: other ? f.baseUrl.trim() || null : null,
    model: f.model.trim() || null,
  };
}

/** Shown as soon as the address differs from the saved one, and as the refusal when it is sent without the key. */
export const ADDRESS_NEEDS_KEY = 'Tu changes l’adresse du service : colle aussi la clé, pour qu’elle ne parte pas ailleurs sans ton accord.';

/** The saved service is the same but its address was edited: the key has to be pasted again. */
export const addressChanged = (f: AiForm, saved: AiSettings | null): boolean =>
  !!saved && saved.provider === f.provider && f.provider === 'openai' && f.baseUrl.trim() !== (saved.baseUrl ?? '');

/** Switching service: the model and address of the other service make no sense, unless going back to the saved one. */
export const switchProvider = (f: AiForm, provider: AiProvider, saved: AiSettings | null): AiForm => {
  const back = saved && saved.provider === provider ? formFromSaved(saved) : null;
  return { ...f, provider, baseUrl: back?.baseUrl ?? '', model: back?.model ?? '' };
};

const KEY_SHAPE = /^[\x21-\x7e]{20,300}$/;

/** The sentence to show before sending, or null when the form can be sent. The server checks again. */
export function formProblem(f: AiForm, saved: AiSettings | null): string | null {
  const key = f.key.trim();
  const keyNeeded = !saved || saved.provider !== f.provider;
  if (!key && keyNeeded) return 'Colle la clé de ton service d’IA.';
  if (!key && addressChanged(f, saved)) return ADDRESS_NEEDS_KEY;
  if (key && !KEY_SHAPE.test(key)) return 'Colle la clé telle que ton service la donne (20 à 300 caractères, sans espace).';
  if (f.provider === 'openai') {
    const url = f.baseUrl.trim();
    if (!url) return 'Indique l’adresse du service.';
    if (!/^https:\/\/\S+$/.test(url)) return 'L’adresse du service doit commencer par https://.';
    if (!f.model.trim()) return 'Indique le nom du modèle.';
  }
  return null;
}

export const keyPlaceholder = (saved: AiSettings | null, provider: AiProvider): string =>
  saved && saved.provider === provider ? `Clé enregistrée, se termine par ·· ${saved.keyLast4}` : 'Colle ta clé';

// ---------- programme builder ----------

/** What a programme can be built for: the strength catalogue, or Pilates on a reformer (same list as the server). */
export type ProgrammeDiscipline = 'strength' | 'pilates';
export type Goal = 'muscle' | 'strength' | 'fat_loss' | 'fitness' | 'tone' | 'mobility' | 'core';
export type Level = 'beginner' | 'intermediate' | 'advanced';

export const DISCIPLINE_CHOICES: { id: ProgrammeDiscipline; label: string }[] = [
  { id: 'strength', label: 'Musculation' },
  { id: 'pilates', label: 'Pilates reformer' },
];
export const GOALS: { id: Goal; label: string }[] = [
  { id: 'muscle', label: 'Prendre du muscle' },
  { id: 'strength', label: 'Gagner en force' },
  { id: 'fat_loss', label: 'Perdre du gras' },
  { id: 'fitness', label: 'Rester en forme' },
];
export const PILATES_GOALS: { id: Goal; label: string }[] = [
  { id: 'tone', label: 'Tonus et posture' },
  { id: 'mobility', label: 'Mobilité' },
  { id: 'core', label: 'Gainage' },
];
export const goalsFor = (discipline: ProgrammeDiscipline): { id: Goal; label: string }[] => (discipline === 'pilates' ? PILATES_GOALS : GOALS);
export const LEVELS: { id: Level; label: string }[] = [
  { id: 'beginner', label: 'Débutant' },
  { id: 'intermediate', label: 'Intermédiaire' },
  { id: 'advanced', label: 'Avancé' },
];
export const SESSION_MINUTES = [30, 45, 60, 75, 90];
export const NOTES_MAX = 500;
export const REMARK_MAX = 300;

/** The draft as the server returns and takes it back; `schedule`: 7 entries, Monday first, an index into `workouts` or null. */
export interface ProgrammeDraft {
  explanation: string;
  /** `springs` and `rest` (seconds after each set, 0 = straight on): in a Pilates draft only */
  workouts: { name: string; subtitle: string; warmup: string; items: { slug: string; sets: number; min: number; max: number; springs?: number; rest?: number }[] }[];
  schedule: (number | null)[];
}
/** What the server says about each exercise of the draft. */
export interface DraftExercise {
  slug: string;
  name: string;
  mode: Mode;
  anim: string | null;
  /** absent from a server of before Pilates: read as 'none' */
  load?: LoadKind;
}
export interface ProgrammeProposal {
  draft: ProgrammeDraft;
  exercises: DraftExercise[];
}

export interface ProgrammeForm {
  discipline: ProgrammeDiscipline;
  goal: Goal;
  level: Level;
  sessionsPerWeek: number;
  minutes: number;
  equipment: EquipmentProfile;
  notes: string;
}

/** Equipment is pre-filled from the profile (the full gym when the member never chose); changes stay local to the request. */
export const programmeDefaults = (equipment: EquipmentProfile | null): ProgrammeForm => ({
  discipline: 'strength',
  goal: 'muscle',
  level: 'beginner',
  sessionsPerWeek: 3,
  minutes: 60,
  equipment: equipment ?? { mode: 'gym' },
  notes: '',
});

/** Another discipline: the goal goes back to the first of its list, the rest of the form is kept. */
export const withDiscipline = (f: ProgrammeForm, discipline: ProgrammeDiscipline): ProgrammeForm => ({ ...f, discipline, goal: goalsFor(discipline)[0].id });

/** Pilates is offered only with a reformer in the equipment of the request. */
export const canPilates = (equipment: EquipmentProfile): boolean => available(['reformer'], equipment);

export const notesProblem = (notes: string): string | null => (notes.trim().length > NOTES_MAX ? `Tes limites et envies font ${NOTES_MAX} caractères au plus.` : null);

/** Body of `POST /api/ai/programme`; `previous` and `remark` only when regenerating (an empty remark is left out). */
export type ProgrammeBody = ProgrammeForm & { previous?: ProgrammeDraft; remark?: string };
export function programmeBody(f: ProgrammeForm, again?: { previous: ProgrammeDraft; remark: string }): ProgrammeBody {
  const remark = again?.remark.trim();
  return {
    discipline: f.discipline,
    goal: f.goal,
    level: f.level,
    sessionsPerWeek: f.sessionsPerWeek,
    minutes: f.minutes,
    equipment: f.equipment,
    notes: f.notes.trim(),
    ...(again ? { previous: again.previous } : {}),
    ...(remark ? { remark } : {}),
  };
}

/** Body of `POST /api/ai/programme/apply`: the equipment and the discipline are the ones the draft was built for. */
export interface ApplyBody {
  draft: ProgrammeDraft;
  mode: 'replace' | 'add';
  equipment: EquipmentProfile;
  discipline: ProgrammeDiscipline;
}
export const applyBody = (draft: ProgrammeDraft, mode: 'replace' | 'add', equipment: EquipmentProfile, discipline: ProgrammeDiscipline): ApplyBody => ({ draft, mode, equipment, discipline });

/** The draft in the shape `ProgramView` draws (ids are only local to the preview). */
export function draftProgram(draft: ProgrammeDraft, described: DraftExercise[]): MemberProgram {
  const bySlug = new Map(described.map((e, i) => [e.slug, { id: i + 1, e }]));
  // only strength and Pilates are built by the AI: an exercise on springs is a Pilates one
  const exercises: Exercise[] = described.map((e, i) => ({
    id: i + 1, name: e.name, muscles: '', mode: e.mode, weighted: false, unilateral: false, notes: '', media: null, anim: e.anim,
    builtin: true, slug: e.slug, group: null, equipment: [], discipline: e.load === 'springs' ? 'pilates' : 'strength', load: e.load ?? 'none', defaultSprings: null,
  }));
  const workouts = draft.workouts.map((w, wi) => ({
    id: wi + 1,
    name: w.name,
    subtitle: w.subtitle,
    warmup: w.warmup,
    items: w.items.flatMap((it, position) => {
      const known = bySlug.get(it.slug);
      if (!known) return [];
      const item: WorkoutItem = { id: wi * 100 + position + 1, exerciseId: known.id, position, sets: it.sets, targetMin: it.min, targetMax: it.max, weight: null };
      if (it.springs !== undefined) item.springs = it.springs;
      if (it.rest !== undefined) item.restSeconds = it.rest;
      return [item];
    }),
  }));
  return { workouts, exercises, schedule: draft.schedule.map((d) => (d === null ? null : d + 1)) };
}

/** The week of a draft, Monday first: the name of the workout of each day, null on a rest day. */
export const weekRows = (draft: ProgrammeDraft): { day: string; name: string | null }[] =>
  WEEKDAYS.map((day, i) => ({ day, name: draft.schedule[i] === null || draft.schedule[i] === undefined ? null : draft.workouts[draft.schedule[i]!]?.name ?? null }));

// ---------- performance analysis ----------

export type FindingKind = 'progress' | 'plateau' | 'regression' | 'imbalance' | 'recovery';
export interface Finding {
  kind: FindingKind;
  text: string;
}
/** What the server returns for each suggestion: `label` and `reason` are the sentences to show, the rest is for the server. */
export interface Suggestion {
  id: number;
  kind: 'weight' | 'sets' | 'range' | 'rest' | 'note' | 'swap' | 'add' | 'remove' | 'schedule';
  /** the workout changed; for `schedule`, the workout put on the day (null = rest) */
  workoutId: number | null;
  reason: string;
  label: string;
  status: 'pending' | 'applied' | 'ignored';
  [more: string]: unknown;
}
export interface Report {
  createdAt: number;
  /** `auto`: the weekly review that came by itself; `week`: the Monday of the week it looked at */
  trigger: 'manual' | 'auto';
  week: string | null;
  summary: string;
  findings: Finding[];
  suggestions: Suggestion[];
}

/** The plain-text tag of each kind of finding (nothing is coloured). */
export const FINDING_TAGS: Record<FindingKind, string> = {
  progress: 'Progression',
  plateau: 'Plateau',
  regression: 'Recul',
  imbalance: 'Déséquilibre',
  recovery: 'Récupération',
};

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « Analyse du 14 décembre » from the report's date (ms), with the year only when it is not the current one. */
export function analysisDate(createdAt: number, now: Date = new Date()): string {
  const d = new Date(createdAt);
  const day = d.getDate() === 1 ? '1er' : String(d.getDate());
  const year = d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `Analyse du ${day} ${MONTH_NAMES[d.getMonth()]}${year}`;
}

const STATUS_ORDER: Record<Suggestion['status'], number> = { pending: 0, applied: 1, ignored: 2 };
/** Pending first, applied next, ignored at the end; the server's order inside each group. */
export const orderedSuggestions = (list: Suggestion[]): Suggestion[] =>
  list.map((s, i) => ({ s, i })).sort((a, b) => STATUS_ORDER[a.s.status] - STATUS_ORDER[b.s.status] || a.i - b.i).map((x) => x.s);

/** Error codes that mean the key has to be pasted again in the settings. */
export const KEY_CODES = ['no_key', 'unreadable_key', 'bad_key'];

// ---------- the weekly review that comes by itself ----------

/** « Bilan automatique de la semaine du 14 décembre » for a review that came by itself, « Analyse du … » otherwise. */
export function reportTitle(r: Pick<Report, 'createdAt' | 'trigger' | 'week'>, now: Date = new Date()): string {
  const m = r.trigger === 'auto' && r.week ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(r.week) : null;
  if (!m) return analysisDate(r.createdAt, now);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return `Bilan automatique de la semaine du ${day === 1 ? '1er' : day} ${MONTH_NAMES[month - 1]}${year === now.getFullYear() ? '' : ` ${year}`}`;
}

export const pendingOf = (r: Pick<Report, 'suggestions'>): Suggestion[] => r.suggestions.filter((s) => s.status === 'pending');

/** « 3 changements proposés » */
export const changesLabel = (n: number): string => `${n} ${n === 1 ? 'changement proposé' : 'changements proposés'}`;

/** What to say after « Tout appliquer » or « Tout ignorer »: `count` suggestions were pending, `outdated` of them no longer fit. */
export function allDoneText(action: 'apply' | 'ignore', count: number, outdated: number): { text: string; error: boolean } {
  const s = (n: number) => (n === 1 ? '' : 's');
  if (action === 'ignore') return { text: `${count} suggestion${s(count)} ignorée${s(count)}.`, error: false };
  const done = count - outdated;
  const left = outdated === 0 ? '' : ` ${outdated} ne ${outdated === 1 ? 'correspond' : 'correspondent'} plus à ton programme : ignore-${outdated === 1 ? 'la' : 'les'} ou relance une analyse.`;
  if (done === 0) return { text: `Rien n’a été appliqué.${left}`, error: true };
  return { text: `${done} suggestion${s(done)} appliquée${s(done)}.${left}`, error: outdated > 0 };
}

export type ReviewMode = 'off' | 'after_last' | 'fixed';
/** `weekday`: Monday = 0; `timeZone`: the IANA zone of the device that saved the setting. */
export interface ReviewSettings {
  mode: ReviewMode;
  weekday: number;
  hour: number;
  timeZone: string;
  notes: string;
}
/** `GET|PUT /api/ai/review`; `lastError`: why the last automatic review was not made (`message` is the sentence to show). */
export interface ReviewState {
  settings: ReviewSettings;
  lastError: { code: string; message: string; at: number; week: string } | null;
}

export const REVIEW_MODES: { id: ReviewMode; label: string; hint: string }[] = [
  { id: 'off', label: 'Jamais', hint: 'Tu lances l’analyse toi-même, depuis les Stats.' },
  { id: 'after_last', label: 'Après la dernière séance', hint: 'Dès que tu termines la dernière séance prévue de ta semaine. Si tu la sautes, le bilan arrive dimanche à 18 h.' },
  { id: 'fixed', label: 'Un jour fixe', hint: 'Du lundi au mercredi, le bilan porte sur la semaine qui vient de finir.' },
];
export const REVIEW_HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${h} h` }));
export const REVIEW_NOTES_MAX = 500;

/** The zone of this device, as the server wants it (the fixed hour is the member's, not the server's). */
export const deviceTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

/** Body of `PUT /api/ai/review`: the form as typed, with the zone of the device that saves it. */
export const reviewBody = (form: ReviewSettings, timeZone: string): ReviewSettings => ({ ...form, notes: form.notes.trim(), timeZone });

/** The form differs from what is saved (the zone alone is not a change the member made). */
export const reviewChanged = (form: ReviewSettings, saved: ReviewSettings): boolean =>
  form.mode !== saved.mode || form.notes.trim() !== saved.notes || (form.mode === 'fixed' && (form.weekday !== saved.weekday || form.hour !== saved.hour));

/** « Le bilan du 20 décembre n’a pas pu être fait : … » */
export function reviewErrorLine(e: { at: number; message: string }): string {
  const d = new Date(e.at);
  return `Le bilan du ${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTH_NAMES[d.getMonth()]} n’a pas pu être fait : ${e.message}`;
}
