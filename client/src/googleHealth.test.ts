import { describe, expect, test } from 'vitest';
import { googleHealthLine, googleHealthReturn, importWhen } from './googleHealth';

const now = new Date(2026, 11, 21, 18, 30);

describe('Google Health', () => {
  test('when the last import was', () => {
    expect(importWhen(new Date(2026, 11, 21, 14, 5).getTime(), now)).toBe('aujourd’hui à 14 h 05');
    expect(importWhen(new Date(2026, 11, 20, 9, 0).getTime(), now)).toBe('hier à 9 h 00');
    expect(importWhen(new Date(2026, 11, 3, 9, 0).getTime(), now)).toBe('le 3 décembre');
    expect(importWhen(new Date(2026, 11, 1, 9, 0).getTime(), now)).toBe('le 1er décembre');
    expect(importWhen(new Date(2025, 10, 30, 9, 0).getTime(), now)).toBe('le 30 novembre 2025');
    expect(importWhen(new Date(2026, 0, 1, 0, 30).getTime(), new Date(2026, 0, 1, 8, 0))).toBe('aujourd’hui à 0 h 30');
    expect(importWhen(new Date(2025, 11, 31, 23, 0).getTime(), new Date(2026, 0, 1, 8, 0))).toBe('hier à 23 h 00');
  });

  test('the status sentence of a connected account', () => {
    const at = new Date(2026, 11, 21, 14, 5).getTime();
    expect(googleHealthLine({ lastSyncAt: at, imported: 12 }, now)).toBe('Dernier import aujourd’hui à 14 h 05, 12 pesées importées.');
    expect(googleHealthLine({ lastSyncAt: at, imported: 1 }, now)).toBe('Dernier import aujourd’hui à 14 h 05, 1 pesée importée.');
    expect(googleHealthLine({ lastSyncAt: at, imported: 0 }, now)).toBe('Dernier import aujourd’hui à 14 h 05, aucune pesée importée pour l’instant.');
    expect(googleHealthLine({ lastSyncAt: null, imported: 0 }, now)).toBe('Pas encore d’import, aucune pesée importée pour l’instant.');
  });

  test('back from Google: a sentence per outcome, nothing for another address', () => {
    expect(googleHealthReturn('?settings=google-health&gh=connected')).toEqual({ text: 'Google Health est connecté.', error: false });
    expect(googleHealthReturn('?settings=google-health&gh=denied')?.error).toBe(true);
    expect(googleHealthReturn('?settings=google-health&gh=state')?.text).toMatch(/expiré/);
    expect(googleHealthReturn('?settings=google-health&gh=failed')?.text).toMatch(/Réessaie/);
    expect(googleHealthReturn('?settings=google-health')?.error).toBe(true);
    expect(googleHealthReturn('?gh=connected')).toBeNull();
    expect(googleHealthReturn('?session=3')).toBeNull();
    expect(googleHealthReturn('')).toBeNull();
  });
});
