import { describe, expect, test } from 'vitest';
import { AI_DEFAULT_MODEL, formFromSaved, formProblem, keyPlaceholder, requestBody, type AiForm, type AiSettings } from './ai';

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
