import { describe, expect, test } from 'vitest';
import { addressChanged, ADDRESS_NEEDS_KEY, switchProvider, AI_DEFAULT_MODEL, analysisDate, FINDING_TAGS, orderedSuggestions, type Suggestion, applyBody, draftProgram, formFromSaved, formProblem, keyPlaceholder, notesProblem, programmeBody, programmeDefaults, requestBody, weekRows, type AiForm, type AiSettings, type DraftExercise, type ProgrammeDraft } from './ai';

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
    expect(AI_DEFAULT_MODEL).toBe('claude-opus-5-5');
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
  { slug: 'push-up', name: 'Pompes', mode: 'reps', anim: 'push-up' },
  { slug: 'plank', name: 'Gainage', mode: 'time', anim: null },
  { slug: 'squat', name: 'Squat', mode: 'reps', anim: null },
];

describe('programmeDefaults', () => {
  test('takes the saved equipment, gym when never chosen', () => {
    expect(programmeDefaults({ mode: 'home', items: ['dumbbells'] }).equipment).toEqual({ mode: 'home', items: ['dumbbells'] });
    expect(programmeDefaults(null).equipment).toEqual({ mode: 'gym' });
    expect(programmeDefaults(null)).toMatchObject({ goal: 'muscle', level: 'beginner', sessionsPerWeek: 3, minutes: 60, notes: '' });
  });
});

describe('programmeBody', () => {
  const f = { ...programmeDefaults(null), notes: '  genou fragile  ' };
  test('first request: the form, trimmed notes, no remark nor previous', () => {
    expect(programmeBody(f)).toEqual({ goal: 'muscle', level: 'beginner', sessionsPerWeek: 3, minutes: 60, equipment: { mode: 'gym' }, notes: 'genou fragile' });
  });
  test('regeneration: previous draft and the trimmed remark, an empty remark is left out', () => {
    expect(programmeBody(f, { previous: draft, remark: ' plus court ' })).toMatchObject({ previous: draft, remark: 'plus court' });
    expect(programmeBody(f, { previous: draft, remark: '  ' })).not.toHaveProperty('remark');
  });
});

describe('applyBody', () => {
  test('draft, mode and the equipment it was built for', () => {
    expect(applyBody(draft, 'add', { mode: 'gym' })).toEqual({ draft, mode: 'add', equipment: { mode: 'gym' } });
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
