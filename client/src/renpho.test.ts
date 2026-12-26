import { afterEach, describe, expect, test, vi } from 'vitest';
import { api } from './api';
import { renphoAutoText, renphoStateText, RENPHO_AUTO_CHOICES } from './renpho';
import type { RenphoStatus } from './types';

const now = new Date(2026, 11, 26, 12, 0);
const at = (minutesAgo: number) => now.getTime() - minutesAgo * 60_000;
const status = (patch: Partial<RenphoStatus>): RenphoStatus => ({ available: true, connected: true, lastSyncAt: null, lastError: null, measures: 0, auto: 'weekly', ...patch });

describe('renphoStateText', () => {
  test('a server without SECRET_KEY says so', () => {
    expect(renphoStateText(status({ available: false, connected: false }), now)).toBe('L’import depuis la balance Renpho n’est pas installé sur ce serveur.');
  });

  test('not linked', () => {
    expect(renphoStateText(status({ connected: false }), now)).toBe('Non reliée');
  });

  test('linked: how long ago, and how many weighings', () => {
    expect(renphoStateText(status({ lastSyncAt: at(120), measures: 41 }), now)).toBe('Reliée · dernière lecture il y a 2 h · 41 pesées');
    expect(renphoStateText(status({ lastSyncAt: at(1), measures: 1 }), now)).toBe('Reliée · dernière lecture il y a 1 min · 1 pesée');
    expect(renphoStateText(status({ lastSyncAt: at(45), measures: 0 }), now)).toBe('Reliée · dernière lecture il y a 45 min · aucune pesée');
    expect(renphoStateText(status({ lastSyncAt: at(0), measures: 3 }), now)).toBe('Reliée · dernière lecture à l’instant · 3 pesées');
    expect(renphoStateText(status({ lastSyncAt: at(3 * 24 * 60), measures: 3 }), now)).toBe('Reliée · dernière lecture il y a 3 j · 3 pesées');
  });

  test('linked, nothing read yet', () => {
    expect(renphoStateText(status({}), now)).toBe('Reliée · pas encore de lecture');
  });

  test('the error wins over everything else', () => {
    expect(renphoStateText(status({ lastSyncAt: at(120), measures: 41, lastError: 'Renpho ne répond pas.' }), now)).toBe('Renpho ne répond pas.');
    expect(renphoStateText(status({ connected: false, lastError: 'Renpho ne répond pas.' }), now)).toBe('Renpho ne répond pas.');
  });
});

describe('renphoAutoText', () => {
  test('nightly or weekly: each automatic read signs the phone app out, at night', () => {
    const text = 'Renpho n’accepte qu’une connexion par compte : chaque lecture automatique te déconnecte de l’app Renpho sur ton téléphone. Elle a lieu la nuit, entre 3 h et 5 h.';
    expect(renphoAutoText('daily')).toBe(text);
    expect(renphoAutoText('weekly')).toBe(text);
  });

  test('never: only Synchroniser, which signs the phone app out too', () => {
    expect(renphoAutoText('manual')).toBe('Aucune lecture automatique. Appuie sur Synchroniser quand tu veux tes mesures : cela te déconnecte de l’app Renpho sur ton téléphone.');
  });

  test('the three choices, in order', () => {
    expect(RENPHO_AUTO_CHOICES).toEqual([
      { value: 'daily', label: 'Chaque nuit' },
      { value: 'weekly', label: 'Chaque semaine' },
      { value: 'manual', label: 'Jamais' },
    ]);
  });
});

describe('api.renphoAuto', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('PUTs the choice and gives back the status', async () => {
    const answer = status({ auto: 'manual' });
    const fetch = vi.fn(async () => new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    expect(await api.renphoAuto('manual')).toEqual(answer);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [path, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe('/api/renpho/auto');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ auto: 'manual' });
  });
});
