import { describe, expect, test } from 'vitest';
import { renphoStateText } from './renpho';
import type { RenphoStatus } from './types';

const now = new Date(2026, 11, 26, 12, 0);
const at = (minutesAgo: number) => now.getTime() - minutesAgo * 60_000;
const status = (patch: Partial<RenphoStatus>): RenphoStatus => ({ available: true, connected: true, lastSyncAt: null, lastError: null, measures: 0, ...patch });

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
