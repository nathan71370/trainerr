import { describe, expect, test } from 'vitest';
import { allDoneText, changesLabel, pendingOf, reportTitle, reviewBody, reviewChanged, reviewErrorLine, REVIEW_HOURS, REVIEW_MODES, type ReviewSettings, addressChanged, ADDRESS_NEEDS_KEY, switchProvider, AI_DEFAULT_MODEL, analysisDate, FINDING_TAGS, orderedSuggestions, type Suggestion, applyBody, canPilates, draftProgram, formFromSaved, goalsFor, GOALS, PILATES_GOALS, withDiscipline, formProblem, keyPlaceholder, notesProblem, programmeBody, programmeDefaults, requestBody, weekRows, type AiForm, type AiSettings, type DraftExercise, type ProgrammeDraft } from './ai';

const KEY = 'sk-test-0123456789abcdefghij';
const saved: AiSettings = { provider: 'anthropic', keyLast4: '1234', baseUrl: null, model: null };
const form = (o: Partial<AiForm> = {}): AiForm => ({ provider: 'anthropic', key: '', baseUrl: '', model: '', ...o });

describe('formFromSaved', () => {
  test('empty form without settings, filled from the saved ones otherwise', () => {
    expect(formFromSaved(null)).toEqual(form());
    expect(formFromSaved({ provider: 'openai', keyLast4: 'abcd', baseUrl: 'https://x.example/v1', model: 'm1' })).toEqual(form({ provider: 'openai', baseUrl: 'https://x.example/v1', model: 'm1' }));
  });
});

describe('requestBody', () => {
  test('the key is left out when untouched', () => {
    expect(requestBody(form(), saved)).toEqual({ provider: 'anthropic', model: null, baseUrl: null });
    expect(requestBody(form({ key: '   ' }), saved)).not.toHaveProperty('key');
  });
  test('a typed key is sent trimmed', () => {
    expect(requestBody(form({ key: `  ${KEY} ` }), saved)).toMatchObject({ key: KEY });
  });
  test('Anthropic: model optional, no address', () => {
    expect(requestBody(form({ model: ' claude-x ', baseUrl: 'https://ignored.example' }), saved)).toEqual({ provider: 'anthropic', model: 'claude-x', baseUrl: null });
  });
  test('other service: address and model are sent trimmed', () => {
    expect(requestBody(form({ provider: 'openai', key: KEY, baseUrl: ' https://x.example/v1 ', model: ' m1 ' }), saved)).toEqual({ provider: 'openai', key: KEY, baseUrl: 'https://x.example/v1', model: 'm1' });
  });
});

describe('formProblem', () => {
  test('a key is needed the first time and when the service changes', () => {
    expect(formProblem(form(), null)).toMatch(/clé/);
    expect(formProblem(form({ provider: 'openai', baseUrl: 'https://x.example', model: 'm' }), saved)).toMatch(/clé/);
    expect(formProblem(form(), saved)).toBeNull();
  });
  test('key shape', () => {
    expect(formProblem(form({ key: 'short' }), saved)).toMatch(/20 à 300/);
    expect(formProblem(form({ key: `${KEY} withspace` }), saved)).toMatch(/20 à 300/);
    expect(formProblem(form({ key: KEY }), null)).toBeNull();
  });
  test('other service needs an https address and a model', () => {
    const base = form({ provider: 'openai', key: KEY });
    expect(formProblem(base, null)).toMatch(/adresse/);
    expect(formProblem({ ...base, baseUrl: 'http://x.example' }, null)).toMatch(/https/);
    expect(formProblem({ ...base, baseUrl: 'https://x.example/v1' }, null)).toMatch(/modèle/);
    expect(formProblem({ ...base, baseUrl: 'https://x.example/v1', model: 'm1' }, null)).toBeNull();
  });
});

describe('keyPlaceholder', () => {
  test('shows the last 4 when a key is saved for this service', () => {
    expect(keyPlaceholder(saved, 'anthropic')).toBe('Clé enregistrée, se termine par ·· 1234');
    expect(keyPlaceholder(saved, 'openai')).toBe('Colle ta clé');
    expect(keyPlaceholder(null, 'anthropic')).toBe('Colle ta clé');
  });
  test('default model', () => {
    expect(AI_DEFAULT_MODEL).toBe('claude-opus-5-6');
  });
});

const draft: ProgrammeDraft = {
  explanation: 'Deux séances.',
  workouts: [
    { name: 'Haut', subtitle: 'Pousser', warmup: 'Cercles', items: [{ slug: 'push-up', sets: 3, min: 8, max: 12 }, { slug: 'plank', sets: 2, min: 30, max: 45 }] },
    { name: 'Bas', subtitle: '', warmup: '', items: [{ slug: 'squat', sets: 4, min: 6, max: 10 }] },
  ],
  schedule: [0, null, 1, null, 0, null, null],
};
const exercises: DraftExercise[] = [
  { slug: 'push-up', name: 'Pompes', mode: 'reps', anim: 'push-up', load: 'none' },
  { slug: 'plank', name: 'Gainage', mode: 'time', anim: null, load: 'none' },
  { slug: 'squat', name: 'Squat', mode: 'reps', anim: null, load: 'none' },
];

describe('programmeDefaults', () => {
  test('takes the saved equipment, gym when never chosen', () => {
    expect(programmeDefaults({ mode: 'home', items: ['dumbbells'] }).equipment).toEqual({ mode: 'home', items: ['dumbbells'] });
    expect(programmeDefaults(null).equipment).toEqual({ mode: 'gym' });
    expect(programmeDefaults(null)).toMatchObject({ discipline: 'strength', goal: 'muscle', level: 'beginner', sessionsPerWeek: 3, minutes: 60, notes: '' });
  });
});

describe('programmeBody', () => {
  const f = { ...programmeDefaults(null), notes: '  genou fragile  ' };
  test('first request: the form, trimmed notes, no remark nor previous', () => {
    expect(programmeBody(f)).toEqual({ discipline: 'strength', goal: 'muscle', level: 'beginner', sessionsPerWeek: 3, minutes: 60, equipment: { mode: 'gym' }, notes: 'genou fragile' });
  });
  test('regeneration: previous draft and the trimmed remark, an empty remark is left out', () => {
    expect(programmeBody(f, { previous: draft, remark: ' plus court ' })).toMatchObject({ previous: draft, remark: 'plus court' });
    expect(programmeBody(f, { previous: draft, remark: '  ' })).not.toHaveProperty('remark');
  });
  test('carries the discipline', () => {
    const p = withDiscipline({ ...f, equipment: { mode: 'home', items: ['reformer'] } }, 'pilates');
    expect(programmeBody(p)).toMatchObject({ discipline: 'pilates', goal: 'tone', equipment: { mode: 'home', items: ['reformer'] } });
  });
});

describe('the Pilates discipline', () => {
  test('goalsFor: the goals of each discipline', () => {
    expect(goalsFor('strength')).toBe(GOALS);
    expect(goalsFor('pilates')).toBe(PILATES_GOALS);
    expect(PILATES_GOALS).toEqual([
      { id: 'tone', label: 'Tonus et posture' },
      { id: 'mobility', label: 'Mobilité' },
      { id: 'core', label: 'Gainage' },
    ]);
  });
  test('withDiscipline resets the goal to the first of its list, the rest of the form is kept', () => {
    const f = { ...programmeDefaults({ mode: 'gym', extras: ['reformer'] }), goal: 'fat_loss' as const, minutes: 45, notes: 'dos' };
    const p = withDiscipline(f, 'pilates');
    expect(p).toEqual({ ...f, discipline: 'pilates', goal: 'tone' });
    expect(withDiscipline({ ...p, goal: 'core' }, 'strength')).toEqual({ ...f, discipline: 'strength', goal: 'muscle' });
  });
  test('canPilates: only with a reformer', () => {
    expect(canPilates({ mode: 'gym' })).toBe(false);
    expect(canPilates({ mode: 'gym', extras: ['exercise-bike'] })).toBe(false);
    expect(canPilates({ mode: 'gym', extras: ['reformer'] })).toBe(true);
    expect(canPilates({ mode: 'home', items: ['dumbbells'] })).toBe(false);
    expect(canPilates({ mode: 'home', items: ['reformer-box'] })).toBe(false);
    expect(canPilates({ mode: 'home', items: ['reformer'] })).toBe(true);
  });
});

describe('applyBody', () => {
  test('draft, mode, the equipment and the discipline it was built for', () => {
    expect(applyBody(draft, 'add', { mode: 'gym' }, 'strength')).toEqual({ draft, mode: 'add', equipment: { mode: 'gym' }, discipline: 'strength' });
    expect(applyBody(draft, 'replace', { mode: 'home', items: ['reformer'] }, 'pilates')).toMatchObject({ discipline: 'pilates' });
  });
});

describe('draftProgram', () => {
  test('maps the draft to the shape of a member programme, with the names of the server', () => {
    const p = draftProgram(draft, exercises);
    expect(p.workouts.map((w) => w.name)).toEqual(['Haut', 'Bas']);
    expect(p.workouts[0].items.map((i) => i.exerciseId)).toEqual([p.exercises[0].id, p.exercises[1].id]);
    expect(p.exercises.map((e) => e.name)).toEqual(['Pompes', 'Gainage', 'Squat']);
    expect(p.exercises[1].mode).toBe('time');
    expect(p.workouts[0].items[1]).toMatchObject({ sets: 2, targetMin: 30, targetMax: 45, weight: null });
    expect(p.schedule).toEqual([p.workouts[0].id, null, p.workouts[1].id, null, p.workouts[0].id, null, null]);
  });
  test('keeps springs and rest of a Pilates draft; a strength draft keeps the general rest', () => {
    const pilates: ProgrammeDraft = {
      explanation: 'Un cours.',
      workouts: [{ name: 'Cours', subtitle: '', warmup: '', items: [{ slug: 'reformer-footwork-heels', sets: 1, min: 8, max: 10, springs: 3, rest: 0 }, { slug: 'reformer-mermaid', sets: 2, min: 6, max: 8, springs: 1, rest: 30 }] }],
      schedule: [0, null, null, null, null, null, null],
    };
    const p = draftProgram(pilates, [
      { slug: 'reformer-footwork-heels', name: 'Footwork talons', mode: 'reps', anim: 'reformer-footwork-heels', load: 'springs' },
      { slug: 'reformer-mermaid', name: 'Sirène', mode: 'reps', anim: 'reformer-mermaid', load: 'springs' },
    ]);
    expect(p.workouts[0].items.map((i) => [i.springs, i.restSeconds])).toEqual([[3, 0], [1, 30]]);
    expect(p.exercises[0]).toMatchObject({ load: 'springs', discipline: 'pilates' });
    const s = draftProgram(draft, exercises);
    expect(s.exercises[0]).toMatchObject({ load: 'none', discipline: 'strength' });
    expect(s.workouts[0].items[0]).not.toHaveProperty('springs');
    expect(s.workouts[0].items[0]).not.toHaveProperty('restSeconds');
  });
  test('an exercise the server did not describe is left out', () => {
    expect(draftProgram(draft, exercises.slice(0, 2)).workouts[1].items).toEqual([]);
  });
});

describe('weekRows', () => {
  test('one row per day, Monday first, with the workout name or null for rest', () => {
    const rows = weekRows(draft);
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({ day: 'Lundi', name: 'Haut' });
    expect(rows[1]).toEqual({ day: 'Mardi', name: null });
    expect(rows[2].name).toBe('Bas');
  });
});

describe('notesProblem', () => {
  test('500 characters at most', () => {
    expect(notesProblem('a'.repeat(500))).toBeNull();
    expect(notesProblem('a'.repeat(501))).toMatch(/500/);
  });
});

describe('analysisDate', () => {
  const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
  test('day and month in French, no year in the current year', () => {
    expect(analysisDate(at(2026, 12, 14), new Date(2026, 11, 20))).toBe('Analyse du 14 décembre');
  });
  test('the year when it differs; « 1er » on the first', () => {
    expect(analysisDate(at(2025, 3, 2), new Date(2026, 11, 20))).toBe('Analyse du 2 mars 2025');
    expect(analysisDate(at(2026, 2, 1), new Date(2026, 11, 20))).toBe('Analyse du 1er février');
  });
});

describe('FINDING_TAGS', () => {
  test('a plain label for each kind', () => {
    expect(FINDING_TAGS).toEqual({ progress: 'Progression', plateau: 'Plateau', regression: 'Recul', imbalance: 'Déséquilibre', recovery: 'Récupération' });
  });
});

describe('orderedSuggestions', () => {
  const s = (id: number, status: Suggestion['status']): Suggestion => ({ id, status, kind: 'remove', workoutId: 1, ref: 'x', reason: 'r', label: 'l' });
  test('pending first, applied next, ignored at the end; original order kept inside each group', () => {
    const list = [s(1, 'ignored'), s(2, 'pending'), s(3, 'applied'), s(4, 'pending'), s(5, 'ignored')];
    expect(orderedSuggestions(list).map((x) => x.id)).toEqual([2, 4, 3, 1, 5]);
    expect(list.map((x) => x.id)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('the address of the service', () => {
  const other: AiSettings = { provider: 'openai', keyLast4: '1234', baseUrl: 'https://x.example/v1', model: 'm1' };
  test('editing the saved address needs the key pasted again, with the explanation before sending', () => {
    const edited = form({ provider: 'openai', baseUrl: 'https://elsewhere.example/v1', model: 'm1' });
    expect(addressChanged(edited, other)).toBe(true);
    expect(formProblem(edited, other)).toBe(ADDRESS_NEEDS_KEY);
    expect(formProblem({ ...edited, key: KEY }, other)).toBeNull();
    const same = form({ provider: 'openai', baseUrl: ' https://x.example/v1 ', model: 'm2' });
    expect(addressChanged(same, other)).toBe(false);
    expect(formProblem(same, other)).toBeNull();
  });
  test('anthropic has no address to change', () => {
    expect(addressChanged(form(), saved)).toBe(false);
    expect(requestBody(form({ baseUrl: 'https://x.example/v1' }), saved).baseUrl).toBeNull();
  });
  test('switching service clears the model and the address, going back to the saved one restores them', () => {
    const typed = form({ provider: 'openai', baseUrl: 'https://typed.example/v1', model: 'typed', key: KEY });
    const toAnthropic = switchProvider(typed, 'anthropic', other);
    expect(toAnthropic).toEqual(form({ key: KEY }));
    expect(switchProvider(toAnthropic, 'openai', other)).toEqual(form({ provider: 'openai', key: KEY, baseUrl: 'https://x.example/v1', model: 'm1' }));
    expect(switchProvider(typed, 'anthropic', null)).toEqual(form({ key: KEY }));
    expect(switchProvider(form({ model: 'claude-x' }), 'openai', saved)).toEqual(form({ provider: 'openai' }));
    expect(switchProvider(form({ model: 'claude-x' }), 'anthropic', { ...saved, model: 'claude-y' }).model).toBe('claude-y');
  });
});

describe('the weekly review that comes by itself', () => {
  const now = new Date(2026, 11, 20);
  const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
  test('the title says the report came by itself and for which week; a manual one keeps its date', () => {
    expect(reportTitle({ createdAt: at(2026, 12, 20), trigger: 'auto', week: '2026-12-14' }, now)).toBe('Bilan automatique de la semaine du 14 décembre');
    expect(reportTitle({ createdAt: at(2026, 6, 7), trigger: 'auto', week: '2026-06-01' }, now)).toBe('Bilan automatique de la semaine du 1er juin');
    expect(reportTitle({ createdAt: at(2026, 1, 3), trigger: 'auto', week: '2025-12-29' }, now)).toBe('Bilan automatique de la semaine du 29 décembre 2025');
    expect(reportTitle({ createdAt: at(2026, 12, 14), trigger: 'manual', week: null }, now)).toBe('Analyse du 14 décembre');
    expect(reportTitle({ createdAt: at(2026, 12, 14), trigger: 'auto', week: null }, now)).toBe('Analyse du 14 décembre');
  });
  test('the pending suggestions and their count in words', () => {
    const s = (id: number, status: Suggestion['status']): Suggestion => ({ id, status, kind: 'schedule', workoutId: null, day: 5, reason: 'r', label: 'Samedi : repos' });
    expect(pendingOf({ suggestions: [s(1, 'applied'), s(2, 'pending'), s(3, 'ignored'), s(4, 'pending')] }).map((x) => x.id)).toEqual([2, 4]);
    expect(changesLabel(1)).toBe('1 changement proposé');
    expect(changesLabel(3)).toBe('3 changements proposés');
  });
  test('what is said after « Tout appliquer » and « Tout ignorer »', () => {
    expect(allDoneText('apply', 3, 0)).toEqual({ text: '3 suggestions appliquées.', error: false });
    expect(allDoneText('apply', 1, 0)).toEqual({ text: '1 suggestion appliquée.', error: false });
    expect(allDoneText('apply', 3, 1)).toEqual({ text: '2 suggestions appliquées. 1 ne correspond plus à ton programme : ignore-la ou relance une analyse.', error: true });
    expect(allDoneText('apply', 2, 2)).toEqual({ text: 'Rien n’a été appliqué. 2 ne correspondent plus à ton programme : ignore-les ou relance une analyse.', error: true });
    expect(allDoneText('ignore', 2, 0)).toEqual({ text: '2 suggestions ignorées.', error: false });
    expect(allDoneText('ignore', 1, 0)).toEqual({ text: '1 suggestion ignorée.', error: false });
  });
  const saved: ReviewSettings = { mode: 'fixed', weekday: 6, hour: 9, timeZone: 'Europe/Paris', notes: 'Épaule fragile' };
  test('the body carries the zone of the device that saves, and trimmed notes', () => {
    expect(reviewBody({ ...saved, notes: '  Épaule fragile \n' }, 'America/New_York')).toEqual({ ...saved, timeZone: 'America/New_York' });
  });
  test('only what the member changed counts as a change', () => {
    expect(reviewChanged(saved, saved)).toBe(false);
    expect(reviewChanged({ ...saved, timeZone: 'UTC', notes: ' Épaule fragile ' }, saved)).toBe(false);
    expect(reviewChanged({ ...saved, hour: 10 }, saved)).toBe(true);
    expect(reviewChanged({ ...saved, weekday: 0 }, saved)).toBe(true);
    expect(reviewChanged({ ...saved, mode: 'after_last' }, saved)).toBe(true);
    expect(reviewChanged({ ...saved, notes: '' }, saved)).toBe(true);
    // the day and hour of another mode are not shown: they do not count
    expect(reviewChanged({ ...saved, mode: 'off', hour: 3 }, { ...saved, mode: 'off' })).toBe(false);
  });
  test('three moments, 24 hours, and the line of a failed review', () => {
    expect(REVIEW_MODES.map((m) => m.id)).toEqual(['off', 'after_last', 'fixed']);
    expect(REVIEW_MODES.map((m) => m.label).slice(1)).toEqual(['Après la dernière séance', 'Un jour fixe']);
    expect([REVIEW_HOURS.length, REVIEW_HOURS[0], REVIEW_HOURS[23]]).toEqual([24, { value: '0', label: '0 h' }, { value: '23', label: '23 h' }]);
    expect(reviewErrorLine({ at: at(2026, 12, 20), message: 'Ton service d’IA refuse cette clé.' })).toBe('Le bilan du 20 décembre n’a pas pu être fait : Ton service d’IA refuse cette clé.');
  });
});
