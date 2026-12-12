import { describe, expect, test } from 'vitest';
import { garminSummary } from './garmin';
import type { GarminStatus } from './types';

const status = (over: Partial<GarminStatus>): GarminStatus => ({ available: true, connected: true, name: 'Alex', needsMfa: false, total: 16, sent: 0, pending: 16, running: false, progress: null, error: null, ...over });

describe('Garmin summary', () => {
  test('nothing sent: the button offers the whole history', () => {
    expect(garminSummary(status({}))).toEqual({ line: 'Aucune de tes 16 séances n’est encore dans Garmin.', action: 'Envoyer tout l’historique (16 séances)' });
    expect(garminSummary(status({ total: 1, pending: 1 }))).toEqual({ line: 'Ta séance n’est pas encore dans Garmin.', action: 'Envoyer la séance' });
  });

  test('partial upload: the button only offers what is missing', () => {
    expect(garminSummary(status({ sent: 12, pending: 4 }))).toEqual({ line: '12 séances sur 16 sont dans Garmin.', action: 'Envoyer les 4 séances restantes' });
    expect(garminSummary(status({ sent: 15, pending: 1 }))).toEqual({ line: '15 séances sur 16 sont dans Garmin.', action: 'Envoyer la séance restante' });
  });

  test('everything is sent: no more button, the import cannot be replayed', () => {
    expect(garminSummary(status({ sent: 16, pending: 0 }))).toEqual({ line: 'Tes 16 séances sont dans Garmin. Les prochaines partent toutes seules.', action: null });
    expect(garminSummary(status({ total: 0, sent: 0, pending: 0 }))).toEqual({ line: 'Aucune séance pour l’instant. Les prochaines partiront toutes seules.', action: null });
  });

  test('during the upload: the progress, without a button', () => {
    expect(garminSummary(status({ running: true, progress: { done: 7, total: 16 } }))).toEqual({ line: 'Envoi en cours : 7 sur 16.', action: null });
    expect(garminSummary(status({ running: true, progress: null }))).toEqual({ line: 'Envoi en cours.', action: null });
  });
});
